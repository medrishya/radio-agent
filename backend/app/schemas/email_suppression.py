
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class EmailSuppressionCreate(BaseModel):
    email: EmailStr
    reason: str = Field(
        min_length=1,
        max_length=50,
    )
    source: str | None = Field(
        default="manual",
        max_length=100,
    )
    details: str | None = None


class EmailSuppressionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: EmailStr
    reason: str
    source: str | None
    details: str | None
    created_at: datetime
