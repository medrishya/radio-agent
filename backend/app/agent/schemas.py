from typing import Literal
from pydantic import BaseModel, Field


EmailVerificationStatus = Literal[
    "verified_same_domain",
    "verified_external_evidence",
    "unverified",
]


class EmailCandidateEvidence(BaseModel):
    email: str
    source_url: str
    snippet: str = ""
    same_domain: bool = False
    role_score: int = 0
    mx_valid: bool | None = None


class StationCandidate(BaseModel):
    name: str = Field(description="Official radio station name")
    website: str | None = Field(
        default=None,
        description="Official station website",
    )
    country: str | None = None
    city: str | None = None
    reason: str = Field(
        description="Why this station matches the research query",
    )


class StationCandidates(BaseModel):
    stations: list[StationCandidate] = Field(
        description="Discovered radio stations",
    )


class RadioStation(BaseModel):
    name: str = Field(description="Official radio station name")

    website: str | None = None
    email: str | None = None
    email_source_url: str | None = None
    email_verification: EmailVerificationStatus | None = None
    email_candidates: list[EmailCandidateEvidence] = Field(default_factory=list)

    phone: str | None = None

    country: str | None = None
    city: str | None = None

    genres: list[str] = Field(default_factory=list)
    language: str | None = None

    contact_page_url: str | None = None
    description: str | None = None
    source_url: str | None = None

    confidence: float = Field(
        ge=0,
        le=1,
        description="Confidence in the accuracy of the collected information",
    )