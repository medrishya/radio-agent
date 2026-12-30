
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, EmailStr


class EmailCampaignCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    subject: str = Field(min_length=1, max_length=500)
    message: str = Field(min_length=1)
    template_variables: dict[str, str] = Field(default_factory=dict)

class EmailCampaignUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    subject: str | None = Field(default=None, min_length=1, max_length=500)
    message: str | None = Field(default=None, min_length=1)
    template_variables: dict[str, str] | None = None

class EmailCampaignResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    subject: str
    message: str
    status: str
    created_at: datetime
    updated_at: datetime
    started_at: datetime | None
    completed_at: datetime | None
    approved_at: datetime | None
    approval_mode: str | None
    approved_recipient_count: int | None

    template_variables: dict[str, str]


class EmailCampaignTestRequest(BaseModel):
    recipient: EmailStr


class EmailCampaignApprovalRequest(BaseModel):
    mode: str = Field(
        default="test_only",
        pattern="^(test_only|live)$",
    )
    expected_recipient_count: int = Field(ge=1)


class EmailCampaignAnalyticsResponse(BaseModel):
    campaign_id: uuid.UUID
    campaign_name: str
    campaign_status: str

    total_recipients: int
    pending: int
    sending: int
    sent: int
    delivered: int
    delivery_delayed: int
    bounced: int
    complained: int
    suppressed: int
    retrying: int
    failed: int

    delivery_rate: float
    failure_rate: float
