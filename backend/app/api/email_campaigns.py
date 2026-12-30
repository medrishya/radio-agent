
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import EmailStr
from sqlalchemy.orm import Session

from app.core.config import settings
from app.services.email_suppression_service import EmailSuppressionService
from app.services.unsubscribe_service import UnsubscribeService
from app.services.email_template_renderer import EmailTemplateRenderer

from app.core.database import get_db
from app.schemas.email_campaign import (
    EmailCampaignCreate,
    EmailCampaignUpdate,
    EmailCampaignResponse,
    EmailCampaignTestRequest,
    EmailCampaignApprovalRequest,
    EmailCampaignAnalyticsResponse,
)
from app.schemas.email_campaign_recipient import (
    EmailCampaignRecipientCreate,
    EmailCampaignRecipientResponse,
    EmailCampaignRecipientAddResponse,
)
from app.services import EmailCampaignService
from app.services import EmailProviderService
from app.workers.email_tasks import (
    send_campaign,
    send_campaign_recipient,
)

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/email-campaigns",
    tags=["Email Campaigns"],
)


@router.post(
    "",
    response_model=EmailCampaignResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_campaign(
    payload: EmailCampaignCreate,
    db: Session = Depends(get_db),
):
    return EmailCampaignService.create_campaign(
        db=db,
        name=payload.name,
        subject=payload.subject,
        message=payload.message,
        template_variables=payload.template_variables,
    )

@router.get("")
def list_campaigns(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    campaigns, total = EmailCampaignService.get_campaigns(
        db=db,
        limit=limit,
        offset=offset,
    )

    return {
        "items": campaigns,
        "pagination": {
            "total": total,
            "limit": limit,
            "offset": offset,
            "has_next": offset + len(campaigns) < total,
        },
    }


@router.get(
    "/{campaign_id}",
    response_model=EmailCampaignResponse,
)
def get_campaign(
    campaign_id: UUID,
    db: Session = Depends(get_db),
):
    campaign = EmailCampaignService.get_campaign(
        db=db,
        campaign_id=campaign_id,
    )

    if campaign is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email campaign not found.",
        )

    return campaign


@router.get(
    "/{campaign_id}/analytics",
    response_model=EmailCampaignAnalyticsResponse,
)
def get_campaign_analytics(
    campaign_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        return EmailCampaignService.get_campaign_analytics(
            db=db,
            campaign_id=campaign_id,
        )

    except ValueError as exc:
        detail = str(exc)

        raise HTTPException(
            status_code=(
                status.HTTP_404_NOT_FOUND
                if detail == "Campaign not found."
                else status.HTTP_409_CONFLICT
            ),
            detail=detail,
        )


@router.patch(
    "/{campaign_id}",
    response_model=EmailCampaignResponse,
)
def update_campaign(
    campaign_id: UUID,
    payload: EmailCampaignUpdate,
    db: Session = Depends(get_db),
):
    try:
        campaign = EmailCampaignService.update_campaign(
            db=db,
            campaign_id=campaign_id,
            updates=payload.model_dump(exclude_unset=True),
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        )

    if campaign is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email campaign not found.",
        )

    return campaign


@router.post(
    "/{campaign_id}/recipients",
    response_model=EmailCampaignRecipientAddResponse,
)
def add_campaign_recipients(
    campaign_id: UUID,
    payload: EmailCampaignRecipientCreate,
    db: Session = Depends(get_db),
):
    try:
        return EmailCampaignService.add_recipients(
            db=db,
            campaign_id=campaign_id,
            station_ids=payload.station_ids,
        )

    except ValueError as exc:
        detail = str(exc)

        raise HTTPException(
            status_code=(
                status.HTTP_404_NOT_FOUND
                if detail == "Campaign not found."
                else status.HTTP_409_CONFLICT
            ),
            detail=detail,
        )


@router.post(
    "/{campaign_id}/test-recipient",
    response_model=EmailCampaignRecipientResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_test_campaign_recipient(
    campaign_id: UUID,
    payload: EmailCampaignTestRequest,
    db: Session = Depends(get_db),
):
    campaign = EmailCampaignService.get_campaign(
        db=db,
        campaign_id=campaign_id,
    )

    if campaign is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email campaign not found.",
        )

    try:
        return EmailCampaignService.add_test_recipient(
            db=db,
            campaign_id=campaign_id,
            email=str(payload.recipient),
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        )



@router.get("/{campaign_id}/recipients")
def list_campaign_recipients(
    campaign_id: UUID,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    email: str | None = Query(default=None, max_length=320),
    recipient_status: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
):
    campaign = EmailCampaignService.get_campaign(
        db=db,
        campaign_id=campaign_id,
    )

    if campaign is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email campaign not found.",
        )

    recipients, total = EmailCampaignService.get_recipients(
        db=db,
        campaign_id=campaign_id,
        limit=limit,
        offset=offset,
        email=email,
        recipient_status=recipient_status,
    )

    return {
        "items": recipients,
        "pagination": {
            "total": total,
            "limit": limit,
            "offset": offset,
            "has_next": offset + len(recipients) < total,
        },
    }

@router.post("/{campaign_id}/test")
def send_test_email(
    campaign_id: UUID,
    payload: EmailCampaignTestRequest,
    db: Session = Depends(get_db),
):
    campaign = EmailCampaignService.get_campaign(
        db=db,
        campaign_id=campaign_id,
    )

    if campaign is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email campaign not found.",
        )

    recipient_email = EmailSuppressionService.normalize_email(
        str(payload.recipient)
    )

    # Never send to globally suppressed addresses.
    if EmailSuppressionService.is_suppressed(
        db=db,
        email=recipient_email,
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This email address is globally suppressed.",
        )

    if not settings.PUBLIC_API_URL:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unsubscribe URL configuration is missing.",
        )

    try:
        # Render campaign-level template variables.
        values = dict(campaign.template_variables or {})

        rendered = EmailTemplateRenderer.render(
            subject=campaign.subject,
            message=campaign.message,
            values=values,
        )

        if rendered["missing_variables"]:
            logger.warning(
                "Test email for campaign %s has missing template variables: %s",
                campaign_id,
                rendered["missing_variables"],
            )

        token = UnsubscribeService.generate_token(recipient_email)

        unsubscribe_url = (
            f"{settings.PUBLIC_API_URL.rstrip('/')}"
            f"/unsubscribe/{token}"
        )

        message = (
            f"{rendered['message'].rstrip()}\n\n"
            # "To stop receiving these emails, unsubscribe here:\n"
            # f"{unsubscribe_url}"
        )

        result = EmailProviderService.send_email(
            recipient=recipient_email,
            subject=f"[TEST] {rendered['subject']}",
            message=message,
            idempotency_key=f"test-{campaign_id}-{recipient_email}",
        )

        return {
            "message": "Test email accepted by Resend.",
            "provider_message_id": result["id"],
        }

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        )

    except RuntimeError as exc:
        logger.error("Email provider configuration error: %s", exc)

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Email provider is not configured.",
        )

    except Exception:
        logger.exception("Failed to send test email.")

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Email provider failed to accept the test email.",
        )

@router.get("/{campaign_id}/preview")
def preview_email_campaign(
    campaign_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        return EmailCampaignService.preview_campaign(
            db=db,
            campaign_id=campaign_id,
        )

    except ValueError as exc:
        detail = str(exc)

        raise HTTPException(
            status_code=(
                status.HTTP_404_NOT_FOUND
                if detail == "Campaign not found."
                else status.HTTP_409_CONFLICT
            ),
            detail=detail,
        )


@router.get("/{campaign_id}/validate-test-only")
def validate_test_only_campaign(
    campaign_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        return EmailCampaignService.validate_test_only_campaign(
            db=db,
            campaign_id=campaign_id,
        )

    except ValueError as exc:
        detail = str(exc)

        raise HTTPException(
            status_code=(
                status.HTTP_404_NOT_FOUND
                if detail == "Campaign not found."
                else status.HTTP_409_CONFLICT
            ),
            detail=detail,
        )

@router.get("/{campaign_id}/validate-live")
def validate_live_campaign(
    campaign_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        return EmailCampaignService.validate_live_campaign(
            db=db,
            campaign_id=campaign_id,
        )

    except ValueError as exc:
        detail = str(exc)

        raise HTTPException(
            status_code=(
                status.HTTP_404_NOT_FOUND
                if detail == "Campaign not found."
                else status.HTTP_409_CONFLICT
            ),
            detail=detail,
        )

@router.post("/{campaign_id}/approve")
def approve_email_campaign(
    campaign_id: UUID,
    payload: EmailCampaignApprovalRequest,
    db: Session = Depends(get_db),
):
    try:
        return EmailCampaignService.approve_test_campaign(
            db=db,
            campaign_id=campaign_id,
            expected_recipient_count=payload.expected_recipient_count,
            mode=payload.mode,
        )

    except ValueError as exc:
        detail = str(exc)

        raise HTTPException(
            status_code=(
                status.HTTP_404_NOT_FOUND
                if detail == "Campaign not found."
                else status.HTTP_409_CONFLICT
            ),
            detail=detail,
        )


@router.post("/{campaign_id}/launch-test")
def launch_test_email_campaign(
    campaign_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        result = EmailCampaignService.launch_test_campaign(
            db=db,
            campaign_id=campaign_id,
        )

        try:
            send_campaign.delay(str(campaign_id))

        except Exception:
            from app.models.email_campaign import EmailCampaign

            campaign = db.get(EmailCampaign, campaign_id)

            if campaign and campaign.status == "sending":
                campaign.status = "approved"
                campaign.started_at = None
                db.commit()

            raise HTTPException(
                status_code=503,
                detail="Could not queue the campaign. It remains approved.",
            )

        return {
            **result,
            "queued": True,
            "message": "Test campaign queued successfully.",
        }

    except ValueError as exc:
        detail = str(exc)

        raise HTTPException(
            status_code=(
                status.HTTP_404_NOT_FOUND
                if detail == "Campaign not found."
                else status.HTTP_409_CONFLICT
            ),
            detail=detail,
        )

@router.post("/{campaign_id}/launch-live")
def launch_live_email_campaign(
    campaign_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        campaign = EmailCampaignService.launch_live_campaign(
            db=db,
            campaign_id=campaign_id,
        )

    except ValueError as exc:
        detail = str(exc)

        raise HTTPException(
            status_code=(
                status.HTTP_404_NOT_FOUND
                if detail == "Campaign not found."
                else status.HTTP_409_CONFLICT
            ),
            detail=detail,
        )

    try:
        task = send_campaign.delay(str(campaign_id))

    except Exception:
        logger.exception(
            "Failed to queue live campaign: %s",
            campaign_id,
        )

        from app.models.email_campaign import EmailCampaign

        current_campaign = db.get(EmailCampaign, campaign_id)

        if current_campaign and current_campaign.status == "sending":
            current_campaign.status = "approved"
            current_campaign.started_at = None
            db.commit()

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not queue the live campaign. It remains approved.",
        )

    return {
        "campaign_id": str(campaign.id),
        "status": campaign.status,
        "approval_mode": campaign.approval_mode,
        "approved_recipient_count": campaign.approved_recipient_count,
        "queued": True,
        "task_id": task.id,
        "message": "Live campaign queued successfully.",
    }

@router.get("/{campaign_id}/recipients/{recipient_id}")
def get_campaign_recipient(
    campaign_id: UUID,
    recipient_id: UUID,
    db: Session = Depends(get_db),
):
    recipient = EmailCampaignService.get_recipient(
        db=db,
        campaign_id=campaign_id,
        recipient_id=recipient_id,
    )

    if recipient is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Campaign recipient not found.",
        )

    return recipient

@router.post(
    "/{campaign_id}/recipients/{recipient_id}/retry",
)
def retry_campaign_recipient(
    campaign_id: UUID,
    recipient_id: UUID,
    db: Session = Depends(get_db),
):
    try:
        result = EmailCampaignService.prepare_recipient_retry(
            db=db,
            campaign_id=campaign_id,
            recipient_id=recipient_id,
        )

    except ValueError as exc:
        detail = str(exc)

        raise HTTPException(
            status_code=(
                status.HTTP_404_NOT_FOUND
                if detail in (
                    "Campaign not found.",
                    "Campaign recipient not found.",
                )
                else status.HTTP_409_CONFLICT
            ),
            detail=detail,
        )

    try:
        task = send_campaign_recipient.delay(
            str(campaign_id),
            str(recipient_id),
        )

    except Exception:
        logger.exception(
            "Failed to queue recipient retry: %s",
            recipient_id,
        )

        recipient = EmailCampaignService.get_recipient(
            db=db,
            campaign_id=campaign_id,
            recipient_id=recipient_id,
        )

        if recipient and recipient.status == "retrying":
            recipient.status = "failed"
            recipient.error_message = (
                "Could not queue recipient retry. Please try again."
            )

            db.commit()

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not queue recipient retry.",
        )

    return {
        **result,
        "queued": True,
        "task_id": task.id,
        "message": "Recipient retry queued successfully.",
    }

