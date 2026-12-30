import uuid
import hashlib
import json

from datetime import datetime, timezone
from urllib.parse import urlsplit

from sqlalchemy import select, update, func, column, cast, or_
from sqlalchemy.orm import Session
from sqlalchemy.dialects.postgresql import JSONB, insert as pg_insert

from app.models import (
    ResearchJob,
    RadioStation,
    ResearchFailure,
    JobStation,
)

class ResearchService:

    @staticmethod
    def _normalize_website(website: str | None) -> str | None:
        if not website:
            return None

        try:
            value = website.strip()
            parsed = urlsplit(
                value if "://" in value else f"//{value}"
            )

            host = (parsed.hostname or "").lower().rstrip(".")

            if host.startswith("www."):
                host = host[4:]

            if not host:
                return None

            if host == "laut.fm" or host.endswith(".laut.fm"):
                return f"{host}{parsed.path.rstrip('/').lower()}"

            return host

        except ValueError:
            return None

    @staticmethod
    def _build_identity_key(station_data: dict) -> str | None:
        website = ResearchService._normalize_website(
            station_data.get("website")
        )

        if website:
            identity = f"website:{website}"
        else:
            name = (station_data.get("name") or "").strip().lower()
            country = (station_data.get("country") or "").strip().lower()
            city = (station_data.get("city") or "").strip().lower()

            if not name or not (country or city):
                return None

            fallback = json.dumps(
                [name, country, city],
                ensure_ascii=False,
                separators=(",", ":"),
            )

            identity = f"fallback:{fallback}"

        return hashlib.sha256(
            identity.encode("utf-8")
        ).hexdigest()

    @staticmethod
    def _find_existing_station(
        db: Session,
        identity_key: str,
    ) -> RadioStation | None:

        return db.scalar(
            select(RadioStation)
            .where(RadioStation.identity_key == identity_key)
            .with_for_update()
        )

    
    @staticmethod
    def _merge_station_data(
        station: RadioStation,
        station_data: dict,
    ):
        fields = [
            "name",
            "website",
            "email",
            "email_source_url",
            "email_verification",
            "phone",
            "country",
            "city",
            "language",
            "contact_page_url",
            "description",
        ]

        for field in fields:
            new_value = station_data.get(field)

            if new_value is not None and new_value != "":
                old_value = getattr(station, field)

                # Preserve existing information rather than replacing
                # it with potentially weaker or incomplete research.
                if old_value is None or old_value == "":
                    setattr(station, field, new_value)

        # Merge genres without duplicates.
        existing_genres = station.genres or []
        new_genres = station_data.get("genres") or []

        seen = {
            genre.strip().lower()
            for genre in existing_genres
        }

        merged_genres = list(existing_genres)

        for genre in new_genres:
            key = genre.strip().lower()

            if key and key not in seen:
                merged_genres.append(genre)
                seen.add(key)

        station.genres = merged_genres

        # Merge email candidates without duplicating
        # the same email address from the same source.
        existing_candidates = station.email_candidates or []
        new_candidates = station_data.get("email_candidates") or []

        merged_candidates = list(existing_candidates)

        seen_candidates = {
            (
                (candidate.get("email") or "").strip().lower(),
                (candidate.get("source_url") or "").strip().lower(),
            )
            for candidate in existing_candidates
            if isinstance(candidate, dict)
        }

        for candidate in new_candidates:
            if hasattr(candidate, "model_dump"):
                candidate = candidate.model_dump()

            if not isinstance(candidate, dict):
                continue

            email = (candidate.get("email") or "").strip().lower()
            source_url = (
                candidate.get("source_url") or ""
            ).strip().lower()

            if not email:
                continue

            candidate_key = (email, source_url)

            if candidate_key not in seen_candidates:
                merged_candidates.append(candidate)
                seen_candidates.add(candidate_key)

        station.email_candidates = merged_candidates

    @staticmethod
    def create_job(db: Session, query: str) -> ResearchJob:
        job = ResearchJob(
            query=query,
            status="pending",
        )

        db.add(job)
        db.commit()
        db.refresh(job)

        return job

    @staticmethod
    def get_job(db: Session, job_id: uuid.UUID):
        return db.get(ResearchJob, job_id)


    @staticmethod
    def get_jobs(
        db: Session,
        limit: int = 10,
        offset: int = 0,
    ):
        query = select(ResearchJob)

        total = db.scalar(
            select(func.count()).select_from(ResearchJob)
        ) or 0

        jobs = list(
            db.scalars(
                query
                .order_by(
                    ResearchJob.created_at.desc(),
                    ResearchJob.id.desc(),
                )
                .limit(limit)
                .offset(offset)
            ).all()
        )

        return jobs, total


    @staticmethod
    def mark_started(db: Session, job_id: uuid.UUID):
        db.execute(
            update(ResearchJob)
            .where(
                ResearchJob.id == job_id,
                ResearchJob.status == "pending",
            )
            .values(
                status="running",
                started_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    @staticmethod
    def set_total_stations(
        db: Session,
        job_id: uuid.UUID,
        total: int,
    ):
        db.execute(
            update(ResearchJob)
            .where(ResearchJob.id == job_id)
            .values(total_stations=total)
        )
        db.commit()

    @staticmethod
    def save_station(
        db: Session,
        job_id: uuid.UUID,
        station_data: dict,
    ) -> RadioStation:

        try:
            station_data = dict(station_data)

            confidence = station_data.pop("confidence", None)
            source_url = station_data.pop("source_url", None)

            identity_key = ResearchService._build_identity_key(
                station_data
            )
            
            station_values = {
                "name": station_data["name"],
                "identity_key": identity_key,
                "website": station_data.get("website"),
                "email": station_data.get("email"),
                "email_source_url": station_data.get("email_source_url"),
                "email_verification": station_data.get("email_verification"),
                "email_candidates": station_data.get("email_candidates") or [],
                "phone": station_data.get("phone"),
                "country": station_data.get("country"),
                "city": station_data.get("city"),
                "genres": station_data.get("genres") or [],
                "language": station_data.get("language"),
                "contact_page_url": station_data.get("contact_page_url"),
                "description": station_data.get("description"),
            }

            # Attempt an insert. PostgreSQL enforces uniqueness.
            insert_statement = (
                pg_insert(RadioStation)
                .values(**station_values)
                .on_conflict_do_nothing(
                    index_elements=[RadioStation.identity_key]
                )
                .returning(RadioStation.id)
            )

            inserted_id = db.execute(
                insert_statement
            ).scalar_one_or_none()

            if inserted_id is not None:
                station = db.get(RadioStation, inserted_id)

            elif identity_key:
                # Another worker may already have inserted this station.
                station = ResearchService._find_existing_station(
                    db,
                    identity_key,
                )

                if station is None:
                    raise RuntimeError(
                        "Station insert conflicted, but the existing "
                        "station could not be retrieved."
                    )

                ResearchService._merge_station_data(
                    station,
                    station_data,
                )

            else:
                # No reliable identity: save without deduplication.
                station = db.execute(
                    pg_insert(RadioStation)
                    .values(**station_values)
                    .returning(RadioStation.id)
                ).scalar_one()

                station = db.get(RadioStation, station)

            # Insert the job-station association atomically.
            association_insert = (
                pg_insert(JobStation)
                .values(
                    job_id=job_id,
                    station_id=station.id,
                    confidence=confidence,
                    source_url=source_url,
                    researched_at=datetime.now(timezone.utc),
                )
                .on_conflict_do_nothing(
                    index_elements=[
                        JobStation.job_id,
                        JobStation.station_id,
                    ]
                )
                .returning(JobStation.id)
            )

            association_id = db.execute(
                association_insert
            ).scalar_one_or_none()

            is_new_association = association_id is not None

            if is_new_association:
                # Increment only when a new association was inserted.
                db.execute(
                    update(ResearchJob)
                    .where(ResearchJob.id == job_id)
                    .values(
                        completed_stations=(
                            ResearchJob.completed_stations + 1
                        )
                    )
                )

            else:
                # Update the existing association's research metadata.
                db.execute(
                    update(JobStation)
                    .where(
                        JobStation.job_id == job_id,
                        JobStation.station_id == station.id,
                    )
                    .values(
                        confidence=confidence,
                        source_url=source_url,
                        researched_at=datetime.now(timezone.utc),
                    )
                )

            db.commit()
            db.refresh(station)

            return station

        except Exception:
            db.rollback()
            raise

    @staticmethod
    def record_failure(
        db: Session,
        job_id: uuid.UUID,
        station_name: str,
        error_message: str,
        website: str | None = None,
        country: str | None = None,
        retry_count: int = 0,
    ) -> ResearchFailure:

        failure = ResearchFailure(
            job_id=job_id,
            station_name=station_name,
            website=website,
            country=country,
            error_message=error_message,
            retry_count=retry_count,
            status="failed",
        )

        db.add(failure)
        db.flush()

        db.execute(
            update(ResearchJob)
            .where(ResearchJob.id == job_id)
            .values(
                failed_stations=ResearchJob.failed_stations + 1
            )
        )

        db.commit()
        db.refresh(failure)

        return failure
        
    @staticmethod
    def finish_job(db: Session, job_id: uuid.UUID):
        db.execute(
            update(ResearchJob)
            .where(ResearchJob.id == job_id)
            .values(
                status="completed",
                finished_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    @staticmethod
    def fail_job(db: Session, job_id: uuid.UUID):
        db.execute(
            update(ResearchJob)
            .where(ResearchJob.id == job_id)
            .values(
                status="failed",
                finished_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    @staticmethod
    def cancel_job(db: Session, job_id: uuid.UUID):
        db.execute(
            update(ResearchJob)
            .where(ResearchJob.id == job_id)
            .values(
                status="cancelled",
                finished_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    @staticmethod
    def mark_station_processed(db: Session, job_id: uuid.UUID):
        db.execute(
            update(ResearchJob)
            .where(ResearchJob.id == job_id)
            .values(
                processed_stations=ResearchJob.processed_stations + 1
            )
        )
        db.commit()

    @staticmethod
    def request_cancellation(db: Session, job_id: uuid.UUID):
        db.execute(
            update(ResearchJob)
            .where(
                ResearchJob.id == job_id,
                ResearchJob.status.notin_(
                    ["completed", "failed", "cancelled"]
                ),
            )
            .values(status="cancelling")
        )
        db.commit()

    @staticmethod
    def mark_cancelled(db: Session, job_id: uuid.UUID):
        db.execute(
            update(ResearchJob)
            .where(ResearchJob.id == job_id)
            .values(
                status="cancelled",
                finished_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    @staticmethod
    def is_cancellation_requested(
        db: Session,
        job_id: uuid.UUID,
    ) -> bool:
        job = db.get(ResearchJob, job_id)

        return job is None or job.status in {
            "cancelling",
            "cancelled",
        }

    @staticmethod
    def get_failure(db: Session, failure_id: uuid.UUID):
        return db.get(ResearchFailure, failure_id)


    @staticmethod
    def get_failures(
        db: Session,
        job_id: uuid.UUID | None = None,
        status_filter: str | None = None,
        limit: int = 20,
        offset: int = 0,
    ):
        query = select(ResearchFailure)

        if job_id is not None:
            query = query.where(
                ResearchFailure.job_id == job_id
            )

        if status_filter is not None:
            query = query.where(
                ResearchFailure.status == status_filter
            )

        # Count all matching records before pagination.
        total_query = (
            select(func.count())
            .select_from(query.subquery())
        )

        total = db.scalar(total_query) or 0

        # Fetch only the requested page.
        failures = list(
            db.scalars(
                query
                .order_by(
                    ResearchFailure.created_at.desc(),
                    ResearchFailure.id.desc(),
                )
                .limit(limit)
                .offset(offset)
            ).all()
        )

        return failures, total

    @staticmethod
    def claim_failure_for_retry(
        db: Session,
        failure_id: uuid.UUID,
    ) -> ResearchFailure | None:

        result = db.execute(
            update(ResearchFailure)
            .where(
                ResearchFailure.id == failure_id,
                ResearchFailure.status == "failed",
            )
            .values(status="retrying")
        )

        db.commit()

        if result.rowcount != 1:
            return None

        return db.get(ResearchFailure, failure_id)

    @staticmethod
    def mark_failure_resolved(
        db: Session,
        failure_id: uuid.UUID,
    ):
        failure = db.get(ResearchFailure, failure_id)

        if failure is None:
            return None

        if failure.status != "retrying":
            return failure

        failure.status = "resolved"

        job = db.get(ResearchJob, failure.job_id)

        if job and job.failed_stations > 0:
            job.failed_stations -= 1

        db.commit()
        db.refresh(failure)

        return failure

    @staticmethod
    def update_retry_failure(
        db: Session,
        failure_id: uuid.UUID,
        error_message: str,
    ):
        failure = db.get(ResearchFailure, failure_id)

        if failure is None:
            return None

        failure.retry_count += 1
        failure.error_message = error_message
        failure.status = "failed"

        db.commit()
        db.refresh(failure)

        return failure

    @staticmethod
    def release_retry_claim(
        db: Session,
        failure_id: uuid.UUID,
    ):
        db.execute(
            update(ResearchFailure)
            .where(
                ResearchFailure.id == failure_id,
                ResearchFailure.status == "retrying",
            )
            .values(status="failed")
        )
        db.commit()

    
    @staticmethod
    def _station_response(station, association):
        return {
            "id": station.id,
            "job_id": association.job_id,
            "name": station.name,
            "website": station.website,
            "email": station.email,
            "email_source_url": station.email_source_url,
            "email_verification": station.email_verification,
            "email_candidates": station.email_candidates or [],
            "phone": station.phone,
            "country": station.country,
            "city": station.city,
            "genres": station.genres,
            "language": station.language,
            "contact_page_url": station.contact_page_url,
            "description": station.description,
            "source_url": association.source_url,
            "confidence": association.confidence,
            "created_at": station.created_at,
        }
    
    @staticmethod
    def get_stations(
        db: Session,
        job_id: uuid.UUID | None = None,
        limit: int = 50,
        offset: int = 0,
        search: str | None = None,
        country: str | None = None,
        city: str | None = None,
        genre: str | None = None,
        language: str | None = None,
        has_email: bool | None = None,
        email_verification: str | None = None,
        has_website: bool | None = None,
    ):
        # Select the latest association for each canonical station
        # when no particular job is requested.
        latest_association_id = (
            select(JobStation.id)
            .where(JobStation.station_id == RadioStation.id)
            .order_by(
                JobStation.researched_at.desc(),
                JobStation.id.desc(),
            )
            .limit(1)
            .correlate(RadioStation)
            .scalar_subquery()
        )

        query = (
            select(RadioStation, JobStation)
            .join(
                JobStation,
                JobStation.station_id == RadioStation.id,
            )
        )

        if job_id is not None:
            query = query.where(JobStation.job_id == job_id)
        else:
            query = query.where(
                JobStation.id == latest_association_id
            )

        # General search.
        if search and search.strip():
            search_term = f"%{search.strip()}%"

            query = query.where(
                or_(
                    RadioStation.name.ilike(search_term),
                    RadioStation.website.ilike(search_term),
                    RadioStation.email.ilike(search_term),
                    RadioStation.phone.ilike(search_term),
                    RadioStation.country.ilike(search_term),
                    RadioStation.city.ilike(search_term),
                    RadioStation.contact_page_url.ilike(search_term),
                )
            )

        # Country filter.
        if country and country.strip():
            query = query.where(
                RadioStation.country.ilike(country.strip())
            )

        # City filter.
        if city and city.strip():
            query = query.where(
                RadioStation.city.ilike(city.strip())
            )

        # Genre filter (genres is a JSON array).
        if genre and genre.strip():
            normalized_genre = f"%{genre.strip()}%"

            genre_match = (
                select(1)
                .select_from(
                    func.jsonb_array_elements_text(
                        cast(RadioStation.genres, JSONB)
                    ).table_valued("value")
                )
                .where(
                    func.lower(column("value")).like(
                        normalized_genre.lower()
                    )
                )
                .correlate(RadioStation)
                .exists()
            )

            query = query.where(genre_match)

        # Language filter.
        if language and language.strip():
            query = query.where(
                RadioStation.language.ilike(f"%{language.strip()}%")
            )

        # Email availability filter.
        if has_email is True:
            query = query.where(
                RadioStation.email.is_not(None),
                RadioStation.email != "",
            )
        elif has_email is False:
            query = query.where(
                or_(
                    RadioStation.email.is_(None),
                    RadioStation.email == "",
                )
            )

        # Email verification filter.
        if email_verification and email_verification.strip():
            query = query.where(
                RadioStation.email_verification
                == email_verification.strip()
            )

        # Website availability filter.
        if has_website is True:
            query = query.where(
                RadioStation.website.is_not(None),
                RadioStation.website != "",
            )
        elif has_website is False:
            query = query.where(
                or_(
                    RadioStation.website.is_(None),
                    RadioStation.website == "",
                )
            )

        # Count matching records before pagination.
        total_query = (
            select(func.count())
            .select_from(query.subquery())
        )

        total = db.scalar(total_query) or 0

        # Fetch requested page.
        results = db.execute(
            query
            .order_by(
                RadioStation.created_at.desc(),
                RadioStation.id.desc(),
            )
            .limit(limit)
            .offset(offset)
        ).all()

        stations = [
            ResearchService._station_response(station, association)
            for station, association in results
        ]

        return stations, total


    @staticmethod
    def get_station(
        db: Session,
        station_id: uuid.UUID,
    ):
        station = db.get(RadioStation, station_id)

        if station is None:
            return None

        association = db.scalar(
            select(JobStation)
            .where(JobStation.station_id == station_id)
            .order_by(
                JobStation.researched_at.desc(),
                JobStation.id.desc(),
            )
            .limit(1)
        )

        if association is None:
            return None

        return ResearchService._station_response(
            station,
            association,
        )
