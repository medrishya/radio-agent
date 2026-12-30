from dataclasses import dataclass, field
import html
import json
import logging
import re
from typing import Any
from urllib.parse import urljoin, urlparse

from app.agent.clients import (
    get_llm,
    get_tavily_extract,
    get_tavily_search,
)
from app.agent.schemas import (
    EmailCandidateEvidence,
    RadioStation,
    StationCandidate,
    StationCandidates,
)

logger = logging.getLogger(__name__)

VERIFIED_EMAIL_STATUSES = {
    "verified_same_domain",
    "verified_external_evidence",
}

EMAIL_REGEX = re.compile(
    r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b",
    re.IGNORECASE,
)

BLOCKED_PREFIXES = (
    "noreply@",
    "no-reply@",
    "donotreply@",
    "mailer-daemon@",
    "abuse@",
    "postmaster@",
    "webmaster@",
    "privacy@",
    "dmca@",
)

BLOCKED_DOMAINS = {
    "example.com",
    "domain.com",
    "email.com",
    "sentry.io",
    "wixpress.com",
    "googleusercontent.com",
    "schema.org",
}

DIRECTORY_DOMAINS = {
    "wikipedia.org",
    "radio-locator.com",
    "tunein.com",
    "streema.com",
    "onlineradiobox.com",
}

ROLE_PRIORITY = (
    ("submissions@", 50),
    ("music@", 45),
    ("programming@", 45),
    ("studio@", 40),
    ("dj@", 35),
    ("booking@", 35),
    ("press@", 30),
    ("info@", 25),
    ("contact@", 25),
    ("hello@", 20),
    ("station@", 20),
)

CONTACT_PATHS = (
    "contact",
    "contact-us",
    "about",
    "submissions",
    "music-submissions",
    "advertise",
)


@dataclass
class KnownStationState:
    website: str | None = None
    contact_page_url: str | None = None
    email: str | None = None
    email_source_url: str | None = None
    email_verification: str | None = None
    genres: list[str] = field(default_factory=list)
    country: str | None = None
    city: str | None = None
    description: str | None = None
    checked_urls: set[str] = field(default_factory=set)

    @property
    def has_verified_email(self) -> bool:
        return bool(
            self.email and self.email_verification in VERIFIED_EMAIL_STATUSES
        )

    @property
    def has_core_profile(self) -> bool:
        return bool(
            self.website
            and self.country
            and self.city
            and self.genres
            and self.description
        )


def normalize_result(result: Any) -> str:
    """Convert LangChain tool output into readable text."""
    if isinstance(result, str):
        return result
    return json.dumps(result, ensure_ascii=False, default=str)


def normalize_url(url: str | None) -> str | None:
    """Normalize URLs for deduplication and skip checks."""
    if not url:
        return None
    cleaned = url.strip()
    if not cleaned:
        return None
    if "://" not in cleaned:
        cleaned = f"https://{cleaned}"
    parsed = urlparse(cleaned)
    if not parsed.netloc:
        return None
    host = parsed.netloc.lower().removeprefix("www.")
    path = parsed.path.rstrip("/")
    return f"{parsed.scheme.lower()}://{host}{path}"


def _coerce_items(result: Any) -> list[dict[str, Any]]:
    if isinstance(result, str):
        try:
            result = json.loads(result)
        except json.JSONDecodeError:
            return []

    if isinstance(result, dict):
        items = result.get("results", [])
        return [x for x in items if isinstance(x, dict)] if isinstance(items, list) else []

    if isinstance(result, list):
        return [x for x in result if isinstance(x, dict)]

    return []


def extract_search_results(result: Any) -> list[dict[str, Any]]:
    """Extract search result objects from Tavily output."""
    return _coerce_items(result)


def root_domain(url_or_email: str | None) -> str | None:
    """Extract normalized root domain from a URL or email address."""
    if not url_or_email:
        return None

    if "@" in url_or_email:
        host = url_or_email.split("@", 1)[-1]
    else:
        parsed = urlparse(
            url_or_email if "://" in url_or_email else f"https://{url_or_email}"
        )
        host = parsed.netloc

    host = host.lower().split(":", 1)[0].removeprefix("www.")
    parts = [p for p in host.split(".") if p]
    if len(parts) < 2:
        return None

    if (
        len(parts) >= 3
        and parts[-2] in {"co", "com", "org", "net", "gov", "ac"}
        and len(parts[-1]) == 2
    ):
        return ".".join(parts[-3:])

    return ".".join(parts[-2:])


def deobfuscate_emails(text: str) -> str:
    """Normalize common email obfuscations prior to regex matching."""
    text = html.unescape(text)
    text = re.sub(r"\s*[\[\(]?\s*(?:at|AT)\s*[\]\)]?\s*", "@", text)
    text = re.sub(r"\s*[\[\(]?\s*(?:dot|DOT)\s*[\]\)]?\s*", ".", text)
    return text


def build_contact_urls(website: str | None) -> list[str]:
    """Generate common contact/submission URLs for a station's domain."""
    if not website:
        return []

    parsed = urlparse(website if "://" in website else f"https://{website}")
    if not parsed.netloc:
        return []

    base = f"{parsed.scheme or 'https'}://{parsed.netloc}/"
    return [urljoin(base, path) for path in CONTACT_PATHS]


def collect_blobs_by_url(
    search_items: list[dict[str, Any]],
    extract_result: Any,
) -> dict[str, str]:
    """Merge snippets and extracted page text keyed by source URL."""
    blobs: dict[str, str] = {}

    for item in search_items:
        url = item.get("url")
        if not url:
            continue
        text = item.get("raw_content") or item.get("content") or ""
        if text:
            blobs[url] = f"{blobs.get(url, '')}\n{text}".strip()

    for item in _coerce_items(extract_result):
        url = item.get("url") or item.get("source_url")
        text = item.get("raw_content") or item.get("content") or item.get("text") or ""
        if url and text:
            blobs[url] = f"{blobs.get(url, '')}\n{text}".strip()

    return blobs


def collect_email_candidates(
    blobs_by_url: dict[str, str],
    station_website: str | None,
) -> list[EmailCandidateEvidence]:
    """Extract, filter, and rank grounded email candidates from retrieved text."""
    station_root = root_domain(station_website)
    found: dict[tuple[str, str], EmailCandidateEvidence] = {}

    for url, raw_text in blobs_by_url.items():
        if not raw_text:
            continue

        cleaned = deobfuscate_emails(raw_text)
        for match in EMAIL_REGEX.finditer(cleaned):
            email = match.group(0).lower().strip(".")
            email_root = root_domain(email)

            if not email_root or email_root in BLOCKED_DOMAINS:
                continue
            if email.startswith(BLOCKED_PREFIXES):
                continue
            if email.endswith((".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif")):
                continue

            same_domain = bool(station_root and email_root == station_root)
            role_score = next(
                (score for prefix, score in ROLE_PRIORITY if email.startswith(prefix)),
                10,
            )
            if same_domain:
                role_score += 30

            start = max(0, match.start() - 80)
            end = min(len(cleaned), match.end() + 80)
            snippet = " ".join(cleaned[start:end].split())

            key = (email, url)
            if key not in found:
                found[key] = EmailCandidateEvidence(
                    email=email,
                    source_url=url,
                    snippet=snippet,
                    same_domain=same_domain,
                    role_score=role_score,
                )

    return sorted(
        found.values(),
        key=lambda c: (c.same_domain, c.role_score),
        reverse=True,
    )[:10]


class RadioResearchAgent:
    def __init__(self):
        self.llm = get_llm()
        self.search_tool = get_tavily_search()
        self.extract_tool = get_tavily_extract()

        self.discovery_llm = self.llm.with_structured_output(StationCandidates)
        self.research_llm = self.llm.with_structured_output(RadioStation)

    def discover_stations(
        self,
        query: str,
        max_stations: int = 20,
        known_websites: set[str] | None = None,
        known_names: set[str] | None = None,
    ) -> list[StationCandidate]:
        logger.info(
            "Starting station discovery: %s | target=%d",
            query,
            max_stations,
        )

        if max_stations <= 0:
            return []

        # Normalize known station identities.
        seen_sites = {
            root_domain(u)
            for u in (known_websites or set())
            if root_domain(u)
        }

        seen_names = {
            n.strip().lower()
            for n in (known_names or set())
            if n.strip()
        }

        stations: list[StationCandidate] = []

        max_attempts = 5

        for attempt in range(1, max_attempts + 1):
            remaining = max_stations - len(stations)

            if remaining <= 0:
                break

            logger.info(
                "Discovery attempt %d/%d | remaining=%d",
                attempt,
                max_attempts,
                remaining,
            )

            # Include previously found candidates in exclusions.
            excluded_names = list(seen_names)
            excluded_domains = list(seen_sites)

            exclusion_text = ""

            if excluded_names:
                exclusion_text += (
                    "\nDo NOT return these existing station names:\n"
                    + ", ".join(excluded_names[:100])
                )

            if excluded_domains:
                exclusion_text += (
                    "\nDo NOT return stations from these existing domains:\n"
                    + ", ".join(excluded_domains[:100])
                )

            search_query = (
                f"Find {remaining} NEW and DISTINCT radio stations matching "
                f"this requirement: {query}. "
                "Prioritize genuine stations with official websites. "
                "Return station names and official website URLs. "
                "Do not return stations already listed in the exclusions. "
                "Search for additional stations rather than repeating "
                "previous results. "
                f"Discovery attempt {attempt}. "
                f"{exclusion_text}"
            )

            search_result = self.search_tool.invoke(
                {"query": search_query}
            )

            search_text = normalize_result(search_result)

            structured_result = self.discovery_llm.invoke(
                [
                    (
                        "system",
                        """
                        You are a radio industry research specialist.

                        Identify genuine radio stations from the supplied
                        search results.

                        Rules:
                        - Only include stations supported by evidence.
                        - Never invent station names or websites.
                        - Prefer official station websites.
                        - Exclude unrelated businesses, directories and blogs.
                        - Avoid duplicate stations.
                        - Match the user's requested country, genre and criteria.
                        - Exclude stations explicitly listed as already known.
                        - Return NEW stations only.
                        - If a detail is uncertain, leave it unknown.
                        """,
                    ),
                    (
                        "human",
                        f"""
                        Research request:
                        {query}

                        Maximum NEW stations to return:
                        {remaining}

                        Search attempt:
                        {attempt}

                        Search results:
                        {search_text}

                        Exclusions:
                        {exclusion_text}
                        """,
                    ),
                ]
            )

            added_this_attempt = 0

            for station in structured_result.stations:
                normalized_name = station.name.strip().lower()

                normalized_domain = root_domain(station.website)

                # Exclude previously researched or discovered stations.
                if normalized_name in seen_names:
                    continue

                if normalized_domain and normalized_domain in seen_sites:
                    continue

                # Reject candidates without meaningful names.
                if not normalized_name:
                    continue

                seen_names.add(normalized_name)

                if normalized_domain:
                    seen_sites.add(normalized_domain)

                stations.append(station)
                added_this_attempt += 1

                logger.info(
                    "New station discovered: %s | %s",
                    station.name,
                    station.website,
                )

                if len(stations) >= max_stations:
                    break

            logger.info(
                "Attempt %d completed | new=%d | total=%d/%d",
                attempt,
                added_this_attempt,
                len(stations),
                max_stations,
            )

            if len(stations) >= max_stations:
                break

            if added_this_attempt == 0:
                logger.warning(
                    "No new stations found in attempt %d. "
                    "Continuing discovery.",
                    attempt,
                )

        logger.info(
            "Discovery completed. Found %d new stations out of %d requested.",
            len(stations),
            max_stations,
        )

        return stations

    def research_station(
        self,
        candidate: StationCandidate,
        known: KnownStationState | None = None,
        force_refresh: bool = False,
    ) -> RadioStation:
        known = known or KnownStationState()
        logger.info("Researching station: %s (force_refresh=%s)", candidate.name, force_refresh)

        effective_website = candidate.website or known.website
        has_verified_email = known.has_verified_email and not force_refresh
        has_core_profile = known.has_core_profile and not force_refresh

        checked_urls = {
            norm
            for u in (
                *known.checked_urls,
                known.website,
                known.contact_page_url,
                known.email_source_url,
            )
            if (norm := normalize_url(u))
        }

        profile_items: list[dict[str, Any]] = []
        if not (has_verified_email and has_core_profile):
            profile_query = (
                f'"{candidate.name}" radio station official website programming genres'
            )
            profile_result = self.search_tool.invoke({"query": profile_query})
            profile_items = extract_search_results(profile_result)

        station_domain = root_domain(effective_website)
        if not station_domain:
            for item in profile_items:
                item_url = item.get("url")
                item_root = root_domain(item_url)
                if item_root and item_root not in DIRECTORY_DOMAINS:
                    effective_website = item_url
                    candidate.website = item_url
                    station_domain = item_root
                    break

        contact_items: list[dict[str, Any]] = []
        if not has_verified_email:
            if station_domain:
                contact_query = (
                    f'site:{station_domain} '
                    '("@" OR "contact" OR "submissions" OR "music" OR "programming")'
                )
            else:
                contact_query = (
                    f'"{candidate.name}" ("@" OR "contact" OR "submissions" OR "email")'
                )
            contact_result = self.search_tool.invoke({"query": contact_query})
            contact_items = extract_search_results(contact_result)

        all_items = profile_items + contact_items

        raw_urls: list[str | None] = [effective_website]
        raw_urls.extend(
            item.get("url")
            for item in all_items
            if station_domain and root_domain(item.get("url")) == station_domain
        )
        if not has_verified_email:
            raw_urls.extend(build_contact_urls(effective_website)[:4])
        raw_urls.extend(item.get("url") for item in all_items)

        urls_to_extract: list[str] = []
        seen_batch: set[str] = set()
        for raw_url in raw_urls:
            norm = normalize_url(raw_url)
            if not norm or norm in checked_urls or norm in seen_batch:
                continue
            seen_batch.add(norm)
            urls_to_extract.append(raw_url.strip())  # type: ignore[union-attr]
            if len(urls_to_extract) >= 8:
                break

        extract_result: Any = None
        if urls_to_extract:
            try:
                extract_result = self.extract_tool.invoke({"urls": urls_to_extract})
            except Exception:
                logger.exception(
                    "Tavily extraction failed for %s",
                    candidate.name,
                )

        blobs_by_url = collect_blobs_by_url(all_items, extract_result)
        email_candidates = (
            []
            if has_verified_email
            else collect_email_candidates(
                blobs_by_url=blobs_by_url,
                station_website=effective_website,
            )
        )

        evidence_payload = {
            "candidate": candidate.model_dump(),
            "known_state": {
                "website": known.website,
                "contact_page_url": known.contact_page_url,
                "email": known.email if has_verified_email else None,
                "email_source_url": known.email_source_url if has_verified_email else None,
                "email_verification": known.email_verification if has_verified_email else None,
                "has_verified_email": has_verified_email,
            },
            "verified_email_candidates": [c.model_dump() for c in email_candidates],
            "search_results": all_items[:10],
            "extracted_urls": list(blobs_by_url.keys())[:8],
        }

        result = self.research_llm.invoke(
            [
                (
                    "system",
                    """
                    You are an expert radio station research assistant.

                    Collect accurate information about the supplied
                    radio station.

                    Important rules:
1. Never invent email addresses, phone numbers,
   URLs, locations or other details.
2. Use null when information cannot be verified.
3. If `known_state.has_verified_email` is true, keep
   `known_state.email`, `known_state.email_source_url`,
   and `known_state.email_verification` unchanged.
4. Otherwise, for `email` and `email_source_url`, select
   ONLY from `verified_email_candidates` when one clearly
   belongs to the station; otherwise return null.
5. Prefer the official station website.
6. Distinguish the station from similarly named
   organizations.
7. Genres should describe the music the station
   actually broadcasts.
8. Use a confidence score between 0 and 1.
9. `source_url` should identify a source supporting
   the collected information.
10. `contact_page_url` should be the actual contact
    page, if one is available.
                    """,
                ),
                (
                    "human",
                    json.dumps(evidence_payload, ensure_ascii=False, default=str),
                ),
            ]
        )

        # Preserve known verified email when skipped; otherwise enforce grounding guard.
        if has_verified_email:
            result.email = known.email
            result.email_source_url = known.email_source_url
            result.email_verification = known.email_verification
        else:
            candidates_by_email = {c.email.lower(): c for c in email_candidates}
            if result.email:
                normalized_email = result.email.strip().lower()
                matched = candidates_by_email.get(normalized_email)
                if matched:
                    result.email = matched.email
                    result.email_source_url = (
                        result.email_source_url or matched.source_url
                    )
                    result.email_verification = (
                        "verified_same_domain"
                        if matched.same_domain
                        else "verified_external_evidence"
                    )
                else:
                    logger.warning(
                        "Dropped ungrounded email '%s' for station '%s'",
                        result.email,
                        candidate.name,
                    )
                    result.email = None
                    result.email_source_url = None
                    result.email_verification = "unverified"
                    result.confidence = min(result.confidence, 0.4)
            elif email_candidates:
                result.email_verification = "unverified"

        if not result.website and known.website:
            result.website = known.website
        if not result.contact_page_url and known.contact_page_url:
            result.contact_page_url = known.contact_page_url

        logger.info(
            "Station research completed: %s | Email: %s (%s)",
            result.name,
            result.email,
            result.email_verification,
        )

        return result