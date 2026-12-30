
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.email_suppression import EmailSuppression


class EmailSuppressionService:

    @staticmethod
    def normalize_email(email: str) -> str:
        return email.strip().lower()

    @staticmethod
    def is_suppressed(
        db: Session,
        email: str,
    ) -> bool:
        normalized_email = EmailSuppressionService.normalize_email(email)

        return db.scalar(
            select(EmailSuppression.id)
            .where(EmailSuppression.email == normalized_email)
            .limit(1)
        ) is not None

    @staticmethod
    def suppress(
        db: Session,
        email: str,
        reason: str,
        source: str | None = None,
        details: str | None = None,
        commit: bool = True,
    ) -> EmailSuppression:
        normalized_email = EmailSuppressionService.normalize_email(email)

        existing = db.scalar(
            select(EmailSuppression)
            .where(EmailSuppression.email == normalized_email)
            .limit(1)
        )

        if existing:
            existing_reason = existing.reason.strip().lower()
            new_reason = reason.strip().lower()

            protected_reasons = {
                "bounce",
                "bounced",
                "complaint",
                "complained",
            }

            # An unsubscribe must not downgrade a bounce
            # or complaint suppression.
            if not (
                new_reason == "unsubscribe"
                and existing_reason in protected_reasons
            ):
                existing.reason = reason
                existing.source = source
                existing.details = details

            if commit:
                db.commit()
                db.refresh(existing)

            return existing

        suppression = EmailSuppression(
            email=normalized_email,
            reason=reason,
            source=source,
            details=details,
        )

        db.add(suppression)

        if commit:
            db.commit()
            db.refresh(suppression)

        return suppression
