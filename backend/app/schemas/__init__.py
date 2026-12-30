from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ResearchJobCreate(BaseModel):
    query: str = Field(
        min_length=3,
        max_length=2000,
        description="Description of the radio stations to research",
    )


class ResearchJobResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    query: str
    status: str

    total_stations: int
    completed_stations: int
    failed_stations: int

    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None