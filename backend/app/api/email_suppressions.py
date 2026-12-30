
import logging

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.email_suppression import EmailSuppression
from app.schemas.email_suppression import (
    EmailSuppressionCreate,
    EmailSuppressionResponse,
)
from app.services.email_suppression_service import EmailSuppressionService


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/email-suppressions",
    tags=["Email Suppressions"],
)


@router.post(
    "",
    response_model=EmailSuppressionResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_suppression(
    payload: EmailSuppressionCreate,
    db: Session = Depends(get_db),
):
    allowed_reasons = {
        "unsubscribe",
        "hard_bounce",
        "complaint",
        "manual",
    }

    reason = payload.reason.strip().lower()

    if reason not in allowed_reasons:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid suppression reason.",
        )

    try:
        return EmailSuppressionService.suppress(
            db=db,
            email=str(payload.email),
            reason=reason,
            source=payload.source,
            details=payload.details,
        )

    except Exception:
        db.rollback()
        logger.exception("Failed to create email suppression.")

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not create email suppression.",
        )


@router.get(
    "",
    response_model=list[EmailSuppressionResponse],
)
def get_suppressions(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    return list(
        db.scalars(
            select(EmailSuppression)
            .order_by(
                EmailSuppression.created_at.desc(),
                EmailSuppression.id.desc(),
            )
            .limit(limit)
            .offset(offset)
        ).all()
    )


@router.get("/check")
def check_suppression(
    email: str = Query(min_length=3, max_length=320),
    db: Session = Depends(get_db),
):
    normalized_email = EmailSuppressionService.normalize_email(email)

    is_suppressed = EmailSuppressionService.is_suppressed(
        db=db,
        email=normalized_email,
    )

    return {
        "email": normalized_email,
        "suppressed": is_suppressed,
    }
