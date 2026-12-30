
import logging
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select, update

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.email_campaign import EmailCampaign
from app.models.email_campaign_recipient import EmailCampaignRecipient
from app.services.email_provider_service import EmailProviderService
from app.services.email_suppression_service import EmailSuppressionService
from app.services.unsubscribe_service import UnsubscribeService
from app.services.email_template_renderer import EmailTemplateRenderer
from app.workers.celery_app import celery_app


logger = logging.getLogger(__name__)

MAX_EMAIL_RETRIES = 3


def build_unsubscribe_url(email: str) -> str:
    if not settings.PUBLIC_API_URL:
        raise RuntimeError("PUBLIC_API_URL is not configured.")

    token = UnsubscribeService.generate_token(email)

    return (
        f"{settings.PUBLIC_API_URL.rstrip('/')}"
        f"/unsubscribe/{token}"
    )


def append_unsubscribe_link(
    message: str,
    email: str,
) -> str:
    unsubscribe_url = build_unsubscribe_url(email)

    return (
        f"{message.rstrip()}"
        "\n\n"
        # "To stop receiving these emails, unsubscribe here:\n"
        # f"{unsubscribe_url}"
    )


def render_campaign_email(
    campaign: EmailCampaign,
    recipient: EmailCampaignRecipient,
) -> tuple[str, str]:
    """
    Render campaign-level variables and recipient-specific station details.

    Campaign variables provide artist/release information.
    Station information takes precedence for station-specific variables.
    """

    values = dict(campaign.template_variables or {})

    station = getattr(recipient, "station", None)

    if station is not None:
        values.update({
            "station_name": station.name,
            "station_website": station.website,
            "station_email": station.email,
            "station_phone": station.phone,
            "station_country": station.country,
            "station_city": station.city,
            "station_genres": station.genres,
            "station_language": station.language,
            "station_description": station.description,
            "station_contact_page_url": station.contact_page_url,
        })

    rendered = EmailTemplateRenderer.render(
        subject=campaign.subject,
        message=campaign.message,
        values=values,
    )

    if rendered["missing_variables"]:
        logger.warning(
            "Campaign %s recipient %s has missing template variables: %s",
            campaign.id,
            recipient.id,
            ", ".join(rendered["missing_variables"]),
        )

    return rendered["subject"], rendered["message"]


def validate_campaign_recipient_scope(
    db,
    campaign: EmailCampaign,
    campaign_uuid: uuid.UUID,
):
    """
    Validate campaign approval metadata and recipient type.

    test_only: every recipient must be a test recipient.
    live: every recipient must be a station recipient.
    """

    logger.error(
        "Campaign %s approval metadata: approved_at=%s, "
        "approval_mode=%s, approved_recipient_count=%s, status=%s",
        campaign_uuid,
        campaign.approved_at,
        campaign.approval_mode,
        campaign.approved_recipient_count,
        campaign.status,
    )

    if (
        campaign.approved_at is None
        or campaign.approval_mode not in ("test_only", "live")
        or campaign.approved_recipient_count is None
        or campaign.approved_recipient_count < 1
    ):
        return False

    total_recipient_count = db.scalar(
        select(func.count())
        .select_from(EmailCampaignRecipient)
        .where(
            EmailCampaignRecipient.campaign_id == campaign_uuid,
        )
    ) or 0

    station_recipient_count = db.scalar(
        select(func.count())
        .select_from(EmailCampaignRecipient)
        .where(
            EmailCampaignRecipient.campaign_id == campaign_uuid,
            EmailCampaignRecipient.station_id.is_not(None),
        )
    ) or 0

    test_recipient_count = (
        total_recipient_count - station_recipient_count
    )

    if total_recipient_count != campaign.approved_recipient_count:
        logger.error(
            "Campaign %s recipient count changed. "
            "Approved: %s, actual: %s.",
            campaign_uuid,
            campaign.approved_recipient_count,
            total_recipient_count,
        )
        return False

    if campaign.approval_mode == "test_only":
        if station_recipient_count != 0:
            logger.error(
                "Test campaign %s contains station recipients.",
                campaign_uuid,
            )
            return False

    elif campaign.approval_mode == "live":
        if (
            station_recipient_count != total_recipient_count
            or test_recipient_count != 0
        ):
            logger.error(
                "Live campaign %s contains invalid recipient types. "
                "Total: %s, station: %s, test: %s.",
                campaign_uuid,
                total_recipient_count,
                station_recipient_count,
                test_recipient_count,
            )
            return False

    return True


def finalize_campaign_if_finished(
    db,
    campaign_uuid: uuid.UUID,
) -> bool:
    """
    Mark a sending campaign completed when no unfinished recipients remain.
    """

    campaign = db.scalar(
        select(EmailCampaign)
        .where(EmailCampaign.id == campaign_uuid)
        .with_for_update()
    )

    if campaign is None or campaign.status != "sending":
        return False

    remaining = db.scalar(
        select(EmailCampaignRecipient.id)
        .where(
            EmailCampaignRecipient.campaign_id == campaign_uuid,
            EmailCampaignRecipient.status.in_(
                ["pending", "retrying", "sending"]
            ),
        )
        .limit(1)
    )

    if remaining is not None:
        return False

    failed_count = db.scalar(
        select(func.count())
        .select_from(EmailCampaignRecipient)
        .where(
            EmailCampaignRecipient.campaign_id == campaign_uuid,
            EmailCampaignRecipient.status == "failed",
        )
    ) or 0

    campaign.status = (
        "completed_with_errors"
        if failed_count > 0
        else "completed"
    )

    campaign.completed_at = datetime.now(timezone.utc)

    db.commit()

    return True


@celery_app.task(
    bind=True,
    name="email.send_campaign",
    max_retries=3,
    default_retry_delay=60,
)
def send_campaign(self, campaign_id: str):

    db = SessionLocal()

    try:
        campaign_uuid = uuid.UUID(campaign_id)

        campaign = db.scalar(
            select(EmailCampaign)
            .where(EmailCampaign.id == campaign_uuid)
            .with_for_update()
        )

        if campaign is None:
            return {"status": "not_found"}

        if campaign.status != "sending":
            db.rollback()
            return {"status": "skipped"}

        if not validate_campaign_recipient_scope(
            db=db,
            campaign=campaign,
            campaign_uuid=campaign_uuid,
        ):
            campaign.status = "approval_invalidated"
            campaign.completed_at = datetime.now(timezone.utc)
            db.commit()

            logger.error(
                "Campaign %s failed approval or recipient scope checks.",
                campaign_id,
            )

            return {"status": "approval_invalidated"}

        recipients = list(
            db.scalars(
                select(EmailCampaignRecipient)
                .where(
                    EmailCampaignRecipient.campaign_id == campaign_uuid,
                    EmailCampaignRecipient.status.in_(
                        ["pending", "retrying"]
                    ),
                    EmailCampaignRecipient.retry_count < MAX_EMAIL_RETRIES,
                )
                .order_by(
                    EmailCampaignRecipient.created_at.asc()
                )
                .with_for_update(
                    of=EmailCampaignRecipient,
                    skip_locked=True,
                )
            ).all()
        )

        claimed_recipients = []

        for recipient in recipients:
            recipient.status = "sending"
            recipient.retry_count += 1

            claimed_recipients.append(
                (
                    recipient.id,
                    recipient.recipient_email,
                )
            )

        db.commit()

        sent = 0
        failed = 0
        suppressed = 0

        for recipient_id, recipient_email in claimed_recipients:

            try:
                # Recheck global suppression immediately before sending.
                if EmailSuppressionService.is_suppressed(
                    db,
                    recipient_email,
                ):
                    recipient = db.get(
                        EmailCampaignRecipient,
                        recipient_id,
                    )

                    if recipient:
                        recipient.status = "suppressed"
                        recipient.error_message = (
                            "Recipient is globally suppressed."
                        )
                        db.commit()
                        suppressed += 1

                    continue

                recipient_record = db.get(
                    EmailCampaignRecipient,
                    recipient_id,
                )

                if recipient_record is None:
                    logger.error(
                        "Recipient %s not found during campaign sending.",
                        recipient_id,
                    )
                    continue

                # Render campaign and station-specific variables.
                personalized_subject, rendered_message = (
                    render_campaign_email(
                        campaign,
                        recipient_record,
                    )
                )

                # Append unsubscribe link after rendering.
                personalized_message = append_unsubscribe_link(
                    rendered_message,
                    recipient_email,
                )

                result = EmailProviderService.send_email(
                    recipient=recipient_email,
                    subject=personalized_subject,
                    message=personalized_message,
                    idempotency_key=(
                        f"campaign-{campaign_uuid}-recipient-{recipient_id}"
                    ),
                )

                recipient = db.get(
                    EmailCampaignRecipient,
                    recipient_id,
                )

                if recipient:
                    recipient.status = "sent"
                    recipient.provider_message_id = result["id"]
                    recipient.sent_at = datetime.now(timezone.utc)
                    recipient.error_message = None

                    db.commit()
                    sent += 1

            except Exception as exc:
                db.rollback()

                recipient = db.get(
                    EmailCampaignRecipient,
                    recipient_id,
                )

                if recipient:
                    recipient.error_message = str(exc)[:2000]

                    if recipient.retry_count < MAX_EMAIL_RETRIES:
                        recipient.status = "retrying"
                    else:
                        recipient.status = "failed"
                        failed += 1

                    db.commit()

                logger.exception(
                    "Email attempt failed for recipient %s",
                    recipient_email,
                )

        # Normalize exhausted recipients before checking completion.
        db.execute(
            update(EmailCampaignRecipient)
            .where(
                EmailCampaignRecipient.campaign_id == campaign_uuid,
                EmailCampaignRecipient.status.in_(
                    ["pending", "retrying"]
                ),
                EmailCampaignRecipient.retry_count >= MAX_EMAIL_RETRIES,
            )
            .values(
                status="failed",
                error_message=(
                    "Maximum email retry attempts exceeded."
                ),
            )
        )

        db.commit()

        finalize_campaign_if_finished(
            db=db,
            campaign_uuid=campaign_uuid,
        )

        return {
            "status": "processed",
            "sent": sent,
            "failed": failed,
            "suppressed": suppressed,
        }

    except Exception as exc:
        db.rollback()

        logger.exception(
            "Campaign worker failed for campaign %s",
            campaign_id,
        )

        raise self.retry(exc=exc)

    finally:
        db.close()


@celery_app.task(
    name="email.retry_campaigns",
)
def retry_campaigns():

    db = SessionLocal()

    try:
        stale_threshold = (
            datetime.now(timezone.utc) - timedelta(minutes=10)
        )

        stale_recipients = list(
            db.scalars(
                select(EmailCampaignRecipient)
                .join(
                    EmailCampaign,
                    EmailCampaignRecipient.campaign_id
                    == EmailCampaign.id,
                )
                .where(
                    EmailCampaign.status == "sending",
                    EmailCampaignRecipient.status == "sending",
                    EmailCampaignRecipient.updated_at < stale_threshold,
                )
                .with_for_update(
                    of=EmailCampaignRecipient,
                    skip_locked=True,
                )
            ).all()
        )

        recovered = 0

        for recipient in stale_recipients:
            if recipient.retry_count < MAX_EMAIL_RETRIES:
                recipient.status = "retrying"
            else:
                recipient.status = "failed"
                recipient.error_message = (
                    "Maximum email retry attempts exceeded."
                )

            recovered += 1

        db.commit()

        # Normalize any exhausted pending/retrying recipients.
        db.execute(
            update(EmailCampaignRecipient)
            .where(
                EmailCampaignRecipient.status.in_(
                    ["pending", "retrying"]
                ),
                EmailCampaignRecipient.retry_count >= MAX_EMAIL_RETRIES,
                EmailCampaignRecipient.campaign_id.in_(
                    select(EmailCampaign.id).where(
                        EmailCampaign.status == "sending"
                    )
                ),
            )
            .values(
                status="failed",
                error_message=(
                    "Maximum email retry attempts exceeded."
                ),
            )
        )

        db.commit()

        # Find sending campaigns that may need completion or another attempt.
        sending_campaign_ids = list(
            db.scalars(
                select(EmailCampaign.id).where(
                    EmailCampaign.status == "sending"
                )
            ).all()
        )

        finalized = 0

        for campaign_id in sending_campaign_ids:
            if finalize_campaign_if_finished(
                db=db,
                campaign_uuid=campaign_id,
            ):
                finalized += 1

        # Queue campaigns with recipients that can still be attempted.
        campaign_ids = list(
            db.scalars(
                select(EmailCampaign.id)
                .join(
                    EmailCampaignRecipient,
                    EmailCampaignRecipient.campaign_id
                    == EmailCampaign.id,
                )
                .where(
                    EmailCampaign.status == "sending",
                    EmailCampaignRecipient.status.in_(
                        ["pending", "retrying"]
                    ),
                    EmailCampaignRecipient.retry_count < MAX_EMAIL_RETRIES,
                )
                .distinct()
            ).all()
        )

        queued = 0

        for campaign_id in campaign_ids:
            send_campaign.delay(str(campaign_id))
            queued += 1

        return {
            "recovered_recipients": recovered,
            "finalized_campaigns": finalized,
            "queued_campaigns": queued,
        }

    finally:
        db.close()


@celery_app.task(
    name="email.send_campaign_recipient",
)
def send_campaign_recipient(
    campaign_id: str,
    recipient_id: str,
):
    db = SessionLocal()

    try:
        campaign_uuid = uuid.UUID(campaign_id)
        recipient_uuid = uuid.UUID(recipient_id)

        campaign = db.scalar(
            select(EmailCampaign)
            .where(EmailCampaign.id == campaign_uuid)
            .with_for_update()
        )

        if campaign is None:
            return {"status": "campaign_not_found"}

        recipient = db.scalar(
            select(EmailCampaignRecipient)
            .where(
                EmailCampaignRecipient.id == recipient_uuid,
                EmailCampaignRecipient.campaign_id == campaign_uuid,
            )
            .with_for_update()
        )

        if recipient is None:
            db.rollback()
            return {"status": "recipient_not_found"}

        if recipient.status != "retrying":
            db.rollback()
            return {"status": "recipient_not_retryable"}

        # Individual retries remain restricted to test campaigns.
        if (
            campaign.approved_at is None
            or campaign.approval_mode != "test_only"
            or campaign.approved_recipient_count is None
            or campaign.approved_recipient_count < 1
        ):
            recipient.status = "failed"
            recipient.error_message = (
                "Campaign test-only approval is invalid."
            )
            db.commit()

            return {"status": "approval_invalid"}

        if recipient.station_id is not None:
            recipient.status = "failed"
            recipient.error_message = (
                "Individual retry is restricted to test recipients."
            )
            db.commit()

            return {"status": "station_recipient_blocked"}

        if EmailSuppressionService.is_suppressed(
            db,
            recipient.recipient_email,
        ):
            recipient.status = "suppressed"
            recipient.error_message = (
                "Recipient is globally suppressed."
            )
            db.commit()

            return {"status": "suppressed"}

        recipient.status = "sending"
        recipient.retry_count += 1

        attempt_number = recipient.retry_count

        db.commit()

        try:
            # Render campaign variables for the test recipient.
            personalized_subject, rendered_message = (
                render_campaign_email(
                    campaign,
                    recipient,
                )
            )

            personalized_message = append_unsubscribe_link(
                rendered_message,
                recipient.recipient_email,
            )

            result = EmailProviderService.send_email(
                recipient=recipient.recipient_email,
                subject=personalized_subject,
                message=personalized_message,
                idempotency_key=(
                    f"campaign-{campaign_uuid}"
                    f"-recipient-{recipient_uuid}"
                    f"-attempt-{attempt_number}"
                ),
            )

            recipient = db.get(
                EmailCampaignRecipient,
                recipient_uuid,
            )

            if recipient:
                recipient.status = "sent"
                recipient.provider_message_id = result["id"]
                recipient.sent_at = datetime.now(timezone.utc)
                recipient.error_message = None

                db.commit()

        except Exception as exc:
            db.rollback()

            recipient = db.get(
                EmailCampaignRecipient,
                recipient_uuid,
            )

            if recipient:
                recipient.status = "failed"
                recipient.error_message = str(exc)[:2000]
                db.commit()

            logger.exception(
                "Individual retry failed for recipient %s",
                recipient_id,
            )

        finalize_campaign_if_finished(
            db=db,
            campaign_uuid=campaign_uuid,
        )

        return {
            "status": "processed",
            "recipient_id": recipient_id,
        }

    except Exception:
        db.rollback()

        logger.exception(
            "Individual recipient retry task failed. "
            "Campaign: %s, recipient: %s",
            campaign_id,
            recipient_id,
        )

        raise

    finally:
        db.close()
