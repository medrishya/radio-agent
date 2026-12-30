from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class EmailCampaignTemplateCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    category: str = Field(min_length=1, max_length=50)
    description: str | None = None
    subject: str = Field(min_length=1, max_length=500)
    message: str = Field(min_length=1)


class EmailCampaignTemplateUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    category: str | None = Field(default=None, min_length=1, max_length=50)
    description: str | None = None
    subject: str | None = Field(default=None, min_length=1, max_length=500)
    message: str | None = Field(default=None, min_length=1)
    is_active: bool | None = None


class EmailCampaignTemplateResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    category: str
    description: str | None
    subject: str
    message: str
    is_system: bool
    is_active: bool
    created_at: datetime
    updated_at: datetime

class EmailCampaignTemplatePreviewRequest(BaseModel):
    values: dict[str, str] = Field(default_factory=dict)

class EmailCampaignTemplatePreviewResponse(BaseModel):
    subject: str
    message: str
    variables: list[str]
    missing_variables: list[str]
    complete: bool
