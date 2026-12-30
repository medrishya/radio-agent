
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
)


class ResearchJobCreate(BaseModel):
    query: str = Field(
        min_length=3,
        max_length=2000,
        description="Description of the radio stations to research",
        examples=[
            "Independent UK radio stations playing indie rock"
        ],
    )

    @field_validator("query")
    @classmethod
    def validate_query(cls, value: str) -> str:
        value = value.strip()

        if len(value) < 3:
            raise ValueError("Query must contain at least 3 characters.")

        if not value:
            raise ValueError("Query cannot be empty.")

        return value


class ResearchJobResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    query: str
    status: Literal[
        "pending",
        "running",
        "cancelling",
        "completed",
        "failed",
        "cancelled",
    ]

    total_stations: int = Field(ge=0)
    completed_stations: int = Field(ge=0)
    failed_stations: int = Field(ge=0)
    processed_stations: int = Field(ge=0)

    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None


class RadioStationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    job_id: UUID

    name: str = Field(min_length=1)
    website: str | None
    email: str | None

    email_source_url: str | None = None
    email_verification: Literal[
        "verified_same_domain",
        "verified_external_evidence",
        "unverified",
    ] | None = None
    email_candidates: list[dict] = Field(default_factory=list)

    phone: str | None

    country: str | None
    city: str | None

    genres: list[str]
    language: str | None

    contact_page_url: str | None
    description: str | None
    source_url: str | None

    confidence: float | None = Field(default=None, ge=0, le=1)
    created_at: datetime


class PaginationParams(BaseModel):
    limit: int = Field(default=20, ge=1, le=100)
    offset: int = Field(default=0, ge=0)


class PaginationMetadata(BaseModel):
    total: int = Field(ge=0)
    limit: int = Field(ge=1, le=100)
    offset: int = Field(ge=0)
    has_next: bool


class RadioStationListResponse(BaseModel):
    items: list[RadioStationResponse]
    pagination: PaginationMetadata



class ResearchFailureResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    job_id: UUID
    station_name: str
    website: str | None
    error_message: str
    retry_count: int = Field(ge=0)
    status: Literal["failed", "retrying", "resolved"]
    created_at: datetime
    updated_at: datetime


class ResearchFailureListResponse(BaseModel):
    items: list[ResearchFailureResponse]
    pagination: PaginationMetadata


class ResearchFailureRetryResponse(BaseModel):
    message: str
    failure_id: UUID
    station_name: str
    status: Literal["retrying"]

class ResearchJobListResponse(BaseModel):
    items: list[ResearchJobResponse]
    pagination: PaginationMetadata