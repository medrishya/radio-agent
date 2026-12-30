
import base64
import hashlib
import hmac
import json

from app.core.config import settings


class UnsubscribeService:

    @staticmethod
    def _get_secret() -> bytes:
        secret = settings.UNSUBSCRIBE_SECRET

        if not secret:
            raise RuntimeError(
                "UNSUBSCRIBE_SECRET is not configured."
            )

        return secret.encode("utf-8")

    @staticmethod
    def generate_token(email: str) -> str:
        normalized_email = email.strip().lower()

        if not normalized_email:
            raise ValueError("Recipient email is required.")

        payload = json.dumps(
            {"email": normalized_email},
            separators=(",", ":"),
        ).encode("utf-8")

        encoded_payload = (
            base64.urlsafe_b64encode(payload)
            .decode("utf-8")
            .rstrip("=")
        )

        signature = hmac.new(
            UnsubscribeService._get_secret(),
            encoded_payload.encode("utf-8"),
            hashlib.sha256,
        ).digest()

        encoded_signature = (
            base64.urlsafe_b64encode(signature)
            .decode("utf-8")
            .rstrip("=")
        )

        return f"{encoded_payload}.{encoded_signature}"

    @staticmethod
    def verify_token(token: str) -> str:
        try:
            encoded_payload, encoded_signature = token.split(".")

            expected_signature = hmac.new(
                UnsubscribeService._get_secret(),
                encoded_payload.encode("utf-8"),
                hashlib.sha256,
            ).digest()

            supplied_signature = base64.urlsafe_b64decode(
                encoded_signature + "=" * (-len(encoded_signature) % 4)
            )

            if not hmac.compare_digest(
                expected_signature,
                supplied_signature,
            ):
                raise ValueError("Invalid unsubscribe token.")

            payload = base64.urlsafe_b64decode(
                encoded_payload + "=" * (-len(encoded_payload) % 4)
            )

            data = json.loads(payload)

            email = data.get("email")

            if not isinstance(email, str) or not email.strip():
                raise ValueError("Invalid unsubscribe token.")

            return email.strip().lower()

        except (ValueError, TypeError, KeyError, json.JSONDecodeError):
            raise ValueError("Invalid or malformed unsubscribe token.")
