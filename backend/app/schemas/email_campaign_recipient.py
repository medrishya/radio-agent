
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr


class EmailCampaignRecipientCreate(BaseModel):
    station_ids: list[uuid.UUID]


class EmailCampaignRecipientResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    campaign_id: uuid.UUID
    station_id: uuid.UUID | None
    recipient_email: EmailStr
    status: str
    provider_message_id: str | None
    error_message: str | None
    sent_at: datetime | None
    created_at: datetime
    updated_at: datetime


class EmailCampaignRecipientAddResponse(BaseModel):
    added: int
    skipped: int
