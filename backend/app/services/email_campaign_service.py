
import uuid

from datetime import datetime, timezone
from sqlalchemy import select, func
from sqlalchemy.orm import Session


from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.models import (
    EmailCampaign,
    RadioStation,
    EmailCampaignRecipient,
)
from app.services.email_suppression_service import EmailSuppressionService
from app.services.email_template_renderer import EmailTemplateRenderer

class EmailCampaignService:

    @staticmethod
    def create_campaign(
        db: Session,
        name: str,
        subject: str,
        message: str,
        template_variables: dict[str, str] | None = None,
    ) -> EmailCampaign:

        campaign = EmailCampaign(
            name=name,
            subject=subject,
            message=message,
            template_variables=template_variables or {},
            status="draft",
        )

        db.add(campaign)
        db.commit()
        db.refresh(campaign)

        return campaign

    @staticmethod
    def get_campaign(
        db: Session,
        campaign_id: uuid.UUID,
    ) -> EmailCampaign | None:

        return db.get(EmailCampaign, campaign_id)

    @staticmethod
    def get_campaigns(
        db: Session,
        limit: int = 20,
        offset: int = 0,
    ):

        query = select(EmailCampaign)

        total = db.scalar(
            select(func.count()).select_from(EmailCampaign)
        ) or 0

        campaigns = list(
            db.scalars(
                query
                .order_by(
                    EmailCampaign.created_at.desc(),
                    EmailCampaign.id.desc(),
                )
                .limit(limit)
                .offset(offset)
            ).all()
        )

        return campaigns, total



    @staticmethod
    def get_campaign_analytics(
        db: Session,
        campaign_id: uuid.UUID,
    ) -> dict:

        campaign = db.get(EmailCampaign, campaign_id)

        if campaign is None:
            raise ValueError("Campaign not found.")

        status_counts = db.execute(
            select(
                EmailCampaignRecipient.status,
                func.count(EmailCampaignRecipient.id),
            )
            .where(
                EmailCampaignRecipient.campaign_id == campaign_id
            )
            .group_by(EmailCampaignRecipient.status)
        ).all()

        counts = {
            status: count
            for status, count in status_counts
        }

        total = sum(counts.values())

        pending = counts.get("pending", 0)
        sending = counts.get("sending", 0)
        sent = counts.get("sent", 0)
        delivered = counts.get("delivered", 0)
        bounced = counts.get("bounced", 0)
        complained = counts.get("complained", 0)
        suppressed = counts.get("suppressed", 0)
        failed = counts.get("failed", 0)
        retrying = counts.get("retrying", 0)
        delivery_delayed = counts.get("delivery_delayed", 0)

        delivery_rate = (
            round((delivered / total) * 100, 2)
            if total > 0 else 0
        )

        failure_rate = (
            round(((bounced + complained + failed) / total) * 100, 2)
            if total > 0 else 0
        )

        return {
            "campaign_id": str(campaign.id),
            "campaign_name": campaign.name,
            "campaign_status": campaign.status,
            "total_recipients": total,
            "pending": pending,
            "sending": sending,
            "sent": sent,
            "delivered": delivered,
            "delivery_delayed": delivery_delayed,
            "bounced": bounced,
            "complained": complained,
            "suppressed": suppressed,
            "retrying": retrying,
            "failed": failed,
            "delivery_rate": delivery_rate,
            "failure_rate": failure_rate,
        }

    @staticmethod
    def update_campaign(
        db: Session,
        campaign_id: uuid.UUID,
        updates: dict,
    ) -> EmailCampaign | None:

        try:
            campaign = db.scalar(
                select(EmailCampaign)
                .where(EmailCampaign.id == campaign_id)
                .with_for_update()
            )

            if campaign is None:
                return None

            if campaign.status != "draft":
                raise ValueError(
                    "Only draft campaigns can be updated."
                )

            for field, value in updates.items():
                if value is not None:
                    setattr(campaign, field, value)

            db.commit()
            db.refresh(campaign)

            return campaign

        except Exception:
            db.rollback()
            raise

    @staticmethod
    def add_recipients(
        db: Session,
        campaign_id: uuid.UUID,
        station_ids: list[uuid.UUID],
    ) -> dict:

        added = 0
        skipped = 0

        try:
            campaign = db.scalar(
                select(EmailCampaign)
                .where(EmailCampaign.id == campaign_id)
                .with_for_update()
            )

            if campaign is None:
                raise ValueError("Campaign not found.")

            if campaign.status != "draft":
                raise ValueError(
                    "Recipients can only be added to draft campaigns."
                )

            unique_station_ids = list(dict.fromkeys(station_ids))

            if not unique_station_ids:
                return {
                    "added": 0,
                    "skipped": 0,
                }

            stations = list(
                db.scalars(
                    select(RadioStation).where(
                        RadioStation.id.in_(unique_station_ids)
                    )
                ).all()
            )

            station_map = {
                station.id: station
                for station in stations
            }

            for station_id in unique_station_ids:
                station = station_map.get(station_id)

                if station is None:
                    skipped += 1
                    continue

                email = EmailSuppressionService.normalize_email(
                    station.email or ""
                )

                if (
                    not email
                    or "@" not in email
                    or email.startswith("@")
                    or email.endswith("@")
                ):
                    skipped += 1
                    continue

                if EmailSuppressionService.is_suppressed(db, email):
                    skipped += 1
                    continue

                statement = (
                    pg_insert(EmailCampaignRecipient)
                    .values(
                        campaign_id=campaign_id,
                        station_id=station.id,
                        recipient_email=email,
                        status="pending",
                    )
                    .on_conflict_do_nothing(
                        constraint="uq_campaign_station"
                    )
                    .returning(EmailCampaignRecipient.id)
                )

                inserted_id = db.execute(
                    statement
                ).scalar_one_or_none()

                if inserted_id:
                    added += 1
                else:
                    skipped += 1

            db.commit()

            return {
                "added": added,
                "skipped": skipped,
            }

        except Exception:
            db.rollback()
            raise

    @staticmethod
    def get_recipients(
        db: Session,
        campaign_id: uuid.UUID,
        limit: int = 50,
        offset: int = 0,
        email: str | None = None,
        recipient_status: str | None = None,
    ):
        filters = [
            EmailCampaignRecipient.campaign_id == campaign_id
        ]

        if email and email.strip():
            filters.append(
                EmailCampaignRecipient.recipient_email.ilike(
                    f"%{email.strip()}%"
                )
            )

        if recipient_status and recipient_status.strip():
            filters.append(
                EmailCampaignRecipient.status == recipient_status.strip().lower()
            )

        query = (
            select(EmailCampaignRecipient)
            .where(*filters)
            .order_by(
                EmailCampaignRecipient.created_at.desc(),
                EmailCampaignRecipient.id.desc(),
            )
        )

        total = db.scalar(
            select(func.count())
            .select_from(EmailCampaignRecipient)
            .where(*filters)
        ) or 0

        recipients = list(
            db.scalars(
                query.limit(limit).offset(offset)
            ).all()
        )

        return recipients, total

    @staticmethod
    def add_test_recipient(
        db: Session,
        campaign_id: uuid.UUID,
        email: str,
    ) -> EmailCampaignRecipient:

        try:
            campaign = db.scalar(
                select(EmailCampaign)
                .where(EmailCampaign.id == campaign_id)
                .with_for_update()
            )

            if campaign is None:
                raise ValueError("Campaign not found.")

            if campaign.status != "draft":
                raise ValueError(
                    "Test recipients can only be added to draft campaigns."
                )

            normalized_email = (
                EmailSuppressionService.normalize_email(email)
            )

            if (
                not normalized_email
                or "@" not in normalized_email
                or normalized_email.startswith("@")
                or normalized_email.endswith("@")
            ):
                raise ValueError("A valid email address is required.")

            if EmailSuppressionService.is_suppressed(
                db,
                normalized_email,
            ):
                raise ValueError(
                    "This email address is globally suppressed."
                )

            existing = db.scalar(
                select(EmailCampaignRecipient).where(
                    EmailCampaignRecipient.campaign_id == campaign_id,
                    EmailCampaignRecipient.recipient_email == normalized_email,
                    EmailCampaignRecipient.station_id.is_(None),
                )
            )

            if existing:
                return existing

            recipient = EmailCampaignRecipient(
                campaign_id=campaign_id,
                station_id=None,
                recipient_email=normalized_email,
                status="pending",
            )

            db.add(recipient)
            db.commit()
            db.refresh(recipient)

            return recipient

        except Exception:
            db.rollback()
            raise

    @staticmethod
    def preview_campaign(
        db: Session,
        campaign_id: uuid.UUID,
    ) -> dict:

        campaign = db.get(EmailCampaign, campaign_id)

        if campaign is None:
            raise ValueError("Campaign not found.")

        if campaign.status != "draft":
            raise ValueError(
                "Only draft campaigns can be previewed for approval."
            )

        recipients = list(
            db.scalars(
                select(EmailCampaignRecipient)
                .where(
                    EmailCampaignRecipient.campaign_id == campaign_id
                )
                .order_by(
                    EmailCampaignRecipient.created_at.asc()
                )
            ).all()
        )

        eligible = []
        suppressed = []

        for recipient in recipients:
            if EmailSuppressionService.is_suppressed(
                db,
                recipient.recipient_email,
            ):
                suppressed.append(recipient)
            elif recipient.status == "pending":
                eligible.append(recipient)

        # Prefer a real station recipient for the personalized preview.
        sample_recipient = next(
            (
                recipient
                for recipient in eligible
                if recipient.station_id is not None
            ),
            eligible[0] if eligible else None,
        )

        values = dict(campaign.template_variables or {})
        sample_station_name = None

        if sample_recipient is not None:
            station = getattr(sample_recipient, "station", None)

            if station is not None:
                sample_station_name = station.name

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

        return {
            "campaign_id": str(campaign.id),
            "campaign_name": campaign.name,
            "status": campaign.status,
            "subject": campaign.subject,
            "total_recipients": len(recipients),
            "eligible_recipients": len(eligible),
            "suppressed_recipients": len(suppressed),
            "station_recipients": sum(
                1 for recipient in eligible
                if recipient.station_id is not None
            ),
            "test_recipients": sum(
                1 for recipient in eligible
                if recipient.station_id is None
            ),
            "ready_for_approval": len(eligible) > 0,
            "sample_render": {
                "station_name": sample_station_name,
                "subject": rendered["subject"],
                "message": rendered["message"],
                "variables": rendered["variables"],
                "missing_variables": rendered["missing_variables"],
                "complete": rendered["complete"],
            },
        }

    @staticmethod
    def validate_test_only_campaign(
        db: Session,
        campaign_id: uuid.UUID,
    ) -> dict:

        preview = EmailCampaignService.preview_campaign(
            db=db,
            campaign_id=campaign_id,
        )

        if preview["eligible_recipients"] == 0:
            raise ValueError(
                "Campaign has no eligible recipients."
            )

        if preview["station_recipients"] > 0:
            raise ValueError(
                "Test-only sending is blocked because this campaign "
                "contains eligible radio station recipients."
            )

        return {
            "valid": True,
            "mode": "test_only",
            "eligible_recipients": preview["eligible_recipients"],
            "test_recipients": preview["test_recipients"],
        }

    @staticmethod
    def validate_live_campaign(
        db: Session,
        campaign_id: uuid.UUID,
    ) -> dict:

        preview = EmailCampaignService.preview_campaign(
            db=db,
            campaign_id=campaign_id,
        )

        if preview["eligible_recipients"] == 0:
            raise ValueError(
                "Campaign has no eligible recipients."
            )

        if preview["station_recipients"] == 0:
            raise ValueError(
                "Live campaigns must contain radio station recipients."
            )

        if preview["test_recipients"] > 0:
            raise ValueError(
                "Live campaigns cannot contain test recipients."
            )

        return {
            "valid": True,
            "mode": "live",
            "eligible_recipients": preview["eligible_recipients"],
            "station_recipients": preview["station_recipients"],
        }

    @staticmethod
    def approve_test_campaign(
        db: Session,
        campaign_id: uuid.UUID,
        expected_recipient_count: int,
        mode: str = "test_only",
    ) -> dict:

        if mode not in ("test_only", "live"):
            raise ValueError(
                "Approval mode must be 'test_only' or 'live'."
            )

        try:
            campaign = db.scalar(
                select(EmailCampaign)
                .where(EmailCampaign.id == campaign_id)
                .with_for_update()
            )

            if campaign is None:
                raise ValueError("Campaign not found.")

            if campaign.status != "draft":
                raise ValueError(
                    "Only draft campaigns can be approved."
                )

            if campaign.approved_at is not None:
                raise ValueError(
                    "This campaign has already been approved."
                )

            if mode == "test_only":
                preview = EmailCampaignService.validate_test_only_campaign(
                    db=db,
                    campaign_id=campaign_id,
                )
            else:
                preview = EmailCampaignService.validate_live_campaign(
                    db=db,
                    campaign_id=campaign_id,
                )

            recipients = list(
                db.scalars(
                    select(EmailCampaignRecipient)
                    .where(
                        EmailCampaignRecipient.campaign_id == campaign_id
                    )
                    .with_for_update()
                ).all()
            )

            if not recipients:
                raise ValueError(
                    "Campaign must contain recipients before approval."
                )

            if any(
                recipient.status != "pending"
                for recipient in recipients
            ):
                raise ValueError(
                    "All campaign recipients must be pending before approval."
                )

            if any(
                EmailSuppressionService.is_suppressed(
                    db,
                    recipient.recipient_email,
                )
                for recipient in recipients
            ):
                raise ValueError(
                    "Campaign contains globally suppressed recipients. "
                    "Remove or resolve them before approval."
                )

            if len(recipients) != expected_recipient_count:
                raise ValueError(
                    "Recipient count mismatch. The expected count must "
                    "match the complete campaign recipient list."
                )

            if (
                preview["eligible_recipients"]
                != expected_recipient_count
            ):
                raise ValueError(
                    "Eligible recipient count mismatch. "
                    "Preview the campaign again."
                )

            campaign.approved_at = datetime.now(timezone.utc)
            campaign.approval_mode = mode
            campaign.approved_recipient_count = expected_recipient_count
            campaign.status = "approved"

            db.commit()
            db.refresh(campaign)

            return {
                "approved": True,
                "campaign_id": str(campaign.id),
                "status": campaign.status,
                "approval_mode": campaign.approval_mode,
                "approved_recipient_count": (
                    campaign.approved_recipient_count
                ),
                "approved_at": campaign.approved_at.isoformat(),
            }

        except Exception:
            db.rollback()
            raise

    @staticmethod
    def launch_test_campaign(
        db: Session,
        campaign_id: uuid.UUID,
    ) -> dict:

        try:
            campaign = db.scalar(
                select(EmailCampaign)
                .where(EmailCampaign.id == campaign_id)
                .with_for_update()
            )

            if campaign is None:
                raise ValueError("Campaign not found.")

            if campaign.status != "approved":
                raise ValueError(
                    "Only approved campaigns can be launched."
                )

            if (
                campaign.approved_at is None
                or campaign.approval_mode != "test_only"
                or campaign.approved_recipient_count is None
                or campaign.approved_recipient_count < 1
            ):
                raise ValueError(
                    "Campaign has invalid approval metadata."
                )

            recipients = list(
                db.scalars(
                    select(EmailCampaignRecipient)
                    .where(
                        EmailCampaignRecipient.campaign_id == campaign_id
                    )
                    .with_for_update()
                ).all()
            )

            if not recipients:
                raise ValueError(
                    "Test campaigns must contain recipients."
                )

            if len(recipients) != campaign.approved_recipient_count:
                raise ValueError(
                    "Recipient count changed after approval. "
                    "The campaign must be reviewed and approved again."
                )

            if any(
                recipient.station_id is not None
                for recipient in recipients
            ):
                raise ValueError(
                    "Test-only launch is blocked because radio-station "
                    "recipients are present."
                )

            if any(
                recipient.status != "pending"
                for recipient in recipients
            ):
                raise ValueError(
                    "All test campaign recipients must be pending."
                )

            if any(
                EmailSuppressionService.is_suppressed(
                    db,
                    recipient.recipient_email,
                )
                for recipient in recipients
            ):
                raise ValueError(
                    "Campaign contains suppressed recipients. "
                    "Review and approve it again."
                )

            campaign.status = "sending"
            campaign.started_at = datetime.now(timezone.utc)
            campaign.completed_at = None

            db.commit()
            db.refresh(campaign)

            return {
                "launched": True,
                "campaign_id": str(campaign.id),
                "status": campaign.status,
                "approval_mode": campaign.approval_mode,
                "approved_recipient_count": (
                    campaign.approved_recipient_count
                ),
            }

        except Exception:
            db.rollback()
            raise

    @staticmethod
    def launch_live_campaign(
        db: Session,
        campaign_id: uuid.UUID,
    ) -> EmailCampaign:

        try:
            campaign = db.scalar(
                select(EmailCampaign)
                .where(EmailCampaign.id == campaign_id)
                .with_for_update()
            )

            if campaign is None:
                raise ValueError("Campaign not found.")

            if campaign.status != "approved":
                raise ValueError(
                    "Campaign must be approved before launch."
                )

            if (
                campaign.approved_at is None
                or campaign.approval_mode != "live"
                or campaign.approved_recipient_count is None
                or campaign.approved_recipient_count < 1
            ):
                raise ValueError(
                    "Campaign has invalid live approval metadata."
                )

            recipients = list(
                db.scalars(
                    select(EmailCampaignRecipient)
                    .where(
                        EmailCampaignRecipient.campaign_id == campaign_id
                    )
                    .with_for_update()
                ).all()
            )

            if not recipients:
                raise ValueError(
                    "Live campaigns must contain station recipients."
                )

            station_count = sum(
                1 for recipient in recipients
                if recipient.station_id is not None
            )

            if station_count != len(recipients):
                raise ValueError(
                    "Live campaigns cannot contain test recipients."
                )

            if len(recipients) != campaign.approved_recipient_count:
                raise ValueError(
                    "Recipient count changed after approval. "
                    "Review and approve the campaign again."
                )

            non_pending = [
                recipient
                for recipient in recipients
                if recipient.status != "pending"
            ]

            if non_pending:
                raise ValueError(
                    "All live campaign recipients must be pending."
                )

            suppressed = [
                recipient
                for recipient in recipients
                if EmailSuppressionService.is_suppressed(
                    db,
                    recipient.recipient_email,
                )
            ]

            if suppressed:
                raise ValueError(
                    "Campaign contains globally suppressed recipients. "
                    "Review and approve the campaign again."
                )

            campaign.status = "sending"
            campaign.started_at = datetime.now(timezone.utc)
            campaign.completed_at = None

            db.commit()
            db.refresh(campaign)

            return campaign

        except Exception:
            db.rollback()
            raise

    @staticmethod
    def get_recipient(
        db: Session,
        campaign_id: uuid.UUID,
        recipient_id: uuid.UUID,
    ):
        return db.scalar(
            select(EmailCampaignRecipient).where(
                EmailCampaignRecipient.campaign_id == campaign_id,
                EmailCampaignRecipient.id == recipient_id,
            )
        )

    @staticmethod
    def prepare_recipient_retry(
        db: Session,
        campaign_id: uuid.UUID,
        recipient_id: uuid.UUID,
    ) -> dict:
        try:
            campaign = db.scalar(
                select(EmailCampaign)
                .where(EmailCampaign.id == campaign_id)
                .with_for_update()
            )

            if campaign is None:
                raise ValueError("Campaign not found.")

            recipient = db.scalar(
                select(EmailCampaignRecipient)
                .where(
                    EmailCampaignRecipient.id == recipient_id,
                    EmailCampaignRecipient.campaign_id == campaign_id,
                )
                .with_for_update()
            )

            if recipient is None:
                raise ValueError("Campaign recipient not found.")

            if campaign.approval_mode != "test_only":
                raise ValueError(
                    "Only test-only campaigns can retry recipients."
                )

            if campaign.approved_at is None:
                raise ValueError(
                    "Campaign does not have valid approval."
                )

            if campaign.status not in (
                "completed",
                "completed_with_errors",
                "sending",
            ):
                raise ValueError(
                    "Campaign must be sending or completed before retrying."
                )

            if recipient.status != "failed":
                raise ValueError(
                    "Only failed recipients can be retried."
                )

            if recipient.station_id is not None:
                raise ValueError(
                    "Individual retry is restricted to test recipients."
                )

            if EmailSuppressionService.is_suppressed(
                db,
                recipient.recipient_email,
            ):
                recipient.status = "suppressed"
                recipient.error_message = (
                    "Recipient is globally suppressed."
                )
                db.commit()

                raise ValueError(
                    "Recipient is globally suppressed and cannot be retried."
                )

            recipient.status = "retrying"
            recipient.error_message = None

            campaign.status = "sending"
            campaign.completed_at = None

            db.commit()

            return {
                "queued": True,
                "campaign_id": str(campaign_id),
                "recipient_id": str(recipient_id),
                "status": recipient.status,
                "message": "Recipient retry is ready to be queued.",
            }

        except Exception:
            db.rollback()
            raise