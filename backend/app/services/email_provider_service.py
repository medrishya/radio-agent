
import logging

import resend

from app.core.config import settings


logger = logging.getLogger(__name__)


class EmailProviderService:

    @staticmethod
    def _validate_configuration():
        if not settings.RESEND_API_KEY:
            raise RuntimeError("RESEND_API_KEY is not configured.")

        if not settings.RESEND_FROM_EMAIL:
            raise RuntimeError("RESEND_FROM_EMAIL is not configured.")

        resend.api_key = settings.RESEND_API_KEY

    @staticmethod
    def send_email(
        recipient: str,
        subject: str,
        message: str,
        idempotency_key: str | None = None,
    ) -> dict:

        EmailProviderService._validate_configuration()

        params = {
            "from": settings.RESEND_FROM_EMAIL,
            "to": [recipient],
            "subject": subject,
            "text": message,
        }

        try:
            if idempotency_key:
                response = resend.Emails.send(
                    params,
                    options={
                        "idempotency_key": idempotency_key,
                    },
                )
            else:
                response = resend.Emails.send(params)

            logger.info(
                "Email accepted by Resend for recipient %s",
                recipient,
            )

            return {
                "id": response["id"],
            }

        except Exception:
            logger.exception(
                "Resend email delivery request failed for %s",
                recipient,
            )
            raise
