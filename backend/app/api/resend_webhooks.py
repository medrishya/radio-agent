
import json
import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session
from svix.webhooks import Webhook, WebhookVerificationError

from app.core.config import settings
from app.core.database import get_db
from app.models.email_campaign_recipient import EmailCampaignRecipient
from app.models.resend_webhook_event import ResendWebhookEvent
from app.services.email_suppression_service import EmailSuppressionService


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/webhooks/resend",
    tags=["Resend Webhooks"],
)


EVENT_STATUSES = {
    "email.delivered": "delivered",
    "email.delivery_delayed": "delivery_delayed",
    "email.bounced": "bounced",
    "email.complained": "complained",
}

TERMINAL_STATUSES = {
    "delivered",
    "bounced",
    "complained",
}


@router.post("")
async def handle_resend_webhook(
    request: Request,
    db: Session = Depends(get_db),
):
    if not settings.RESEND_WEBHOOK_SECRET:
        raise HTTPException(
            status_code=503,
            detail="Webhook verification is not configured.",
        )

    payload = await request.body()

    headers = {
        "svix-id": request.headers.get("svix-id", ""),
        "svix-timestamp": request.headers.get("svix-timestamp", ""),
        "svix-signature": request.headers.get("svix-signature", ""),
    }

    try:
        webhook = Webhook(settings.RESEND_WEBHOOK_SECRET)
        webhook.verify(payload.decode("utf-8"), headers)

    except (WebhookVerificationError, UnicodeDecodeError):
        logger.warning("Rejected Resend webhook with invalid signature.")
        raise HTTPException(
            status_code=400,
            detail="Invalid webhook signature.",
        )

    event_id = headers["svix-id"].strip()

    if not event_id:
        raise HTTPException(
            status_code=400,
            detail="Missing webhook event ID.",
        )

    try:
        event = json.loads(payload)
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise HTTPException(
            status_code=400,
            detail="Invalid webhook payload.",
        )

    if not isinstance(event, dict):
        raise HTTPException(
            status_code=400,
            detail="Invalid webhook payload.",
        )

    event_type = event.get("type")
    data = event.get("data") or {}

    if not isinstance(data, dict):
        raise HTTPException(
            status_code=400,
            detail="Invalid webhook event data.",
        )

    recipient_status = EVENT_STATUSES.get(event_type)

    if recipient_status is None:
        return {
            "received": True,
            "processed": False,
            "event": event_type,
            "reason": "Event type not handled yet.",
        }

    email_id = data.get("email_id")
    recipients = data.get("to") or []

    if isinstance(recipients, str):
        recipients = [recipients]

    if not isinstance(recipients, list):
        recipients = []

    recipients = [
        email.strip().lower()
        for email in recipients
        if isinstance(email, str) and email.strip()
    ]

    try:
        recipient = None

        if email_id:
            recipient = db.scalar(
                select(EmailCampaignRecipient)
                .where(
                    EmailCampaignRecipient.provider_message_id == email_id
                )
                .with_for_update()
                .limit(1)
            )

        # Verify the event recipient before recording it as processed.
        if recipient:
            stored_email = recipient.recipient_email.strip().lower()

            if stored_email not in recipients:
                logger.warning(
                    "Resend webhook recipient mismatch for message %s.",
                    email_id,
                )
                db.rollback()

                return {
                    "received": True,
                    "processed": False,
                    "event": event_type,
                    "recipient_updated": False,
                    "reason": "Recipient email mismatch.",
                }

        # Insert the event only once. PostgreSQL handles concurrent retries.
        insert_event = (
            pg_insert(ResendWebhookEvent)
            .values(
                event_id=event_id,
                event_type=event_type,
            )
            .on_conflict_do_nothing(
                index_elements=["event_id"]
            )
            .returning(ResendWebhookEvent.id)
        )

        inserted_event_id = db.scalar(insert_event)

        if inserted_event_id is None:
            db.rollback()

            logger.info(
                "Ignoring duplicate Resend webhook event %s.",
                event_id,
            )

            return {
                "received": True,
                "processed": True,
                "duplicate": True,
                "event": event_type,
            }

        updated_recipient = False
        status_updated = False

        if recipient:
            updated_recipient = True

            if recipient.status not in TERMINAL_STATUSES:
                recipient.status = recipient_status
                recipient.error_message = None
                status_updated = True

        suppressed_count = 0

        if event_type in {
            "email.bounced",
            "email.complained",
        }:
            reason = (
                "hard_bounce"
                if event_type == "email.bounced"
                else "complaint"
            )

            for email in recipients:
                EmailSuppressionService.suppress(
                    db=db,
                    email=email,
                    reason=reason,
                    source="resend_webhook",
                    details=f"Resend event: {event_type}",
                    commit=False,
                )

                suppressed_count += 1

        db.commit()

        logger.info(
            "Processed Resend event %s. Recipient matched: %s. "
            "Status updated: %s. Suppressed: %s.",
            event_type,
            updated_recipient,
            status_updated,
            suppressed_count,
        )

        return {
            "received": True,
            "processed": True,
            "duplicate": False,
            "event": event_type,
            "recipient_updated": updated_recipient,
            "status_updated": status_updated,
            "recipient_status": recipient_status,
            "suppressed_count": suppressed_count,
        }

    except Exception:
        db.rollback()

        logger.exception(
            "Failed to process Resend event %s.",
            event_type,
        )

        raise HTTPException(
            status_code=500,
            detail="Could not process webhook event.",
        )
