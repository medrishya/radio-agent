
import logging
from typing import Literal
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    status,
)
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.research import (
    ResearchFailureListResponse,
    ResearchFailureResponse,
    ResearchFailureRetryResponse,
)
from app.services import ResearchService, EventService
from app.workers.retry_tasks import retry_failed_station


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/failures",
    tags=["Research Failures"],
)


def log_event_safely(db, job_id, message, station_name=None):
    try:
        EventService.log(
            db,
            job_id,
            message,
            station_name=station_name,
        )
    except Exception:
        db.rollback()
        logger.exception(
            "Could not record failure event for job %s",
            job_id,
        )


@router.get("", response_model=ResearchFailureListResponse)
def get_failures(
    job_id: UUID | None = None,
    status_filter: Literal[
        "failed",
        "retrying",
        "resolved",
    ] | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    failures, total = ResearchService.get_failures(
        db=db,
        job_id=job_id,
        status_filter=status_filter,
        limit=limit,
        offset=offset,
    )

    return {
        "items": failures,
        "pagination": {
            "total": total,
            "limit": limit,
            "offset": offset,
            "has_next": offset + len(failures) < total,
        },
    }


@router.get(
    "/{failure_id}",
    response_model=ResearchFailureResponse,
)
def get_failure(
    failure_id: UUID,
    db: Session = Depends(get_db),
):
    failure = ResearchService.get_failure(
        db=db,
        failure_id=failure_id,
    )

    if failure is None:
        raise HTTPException(
            status_code=404,
            detail="Failure record not found.",
        )

    return failure


@router.post(
    "/{failure_id}/retry",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=ResearchFailureRetryResponse,
)
def retry_failure(
    failure_id: UUID,
    db: Session = Depends(get_db),
):
    failure = ResearchService.claim_failure_for_retry(
        db=db,
        failure_id=failure_id,
    )

    if failure is None:
        existing = ResearchService.get_failure(
            db=db,
            failure_id=failure_id,
        )

        if existing is None:
            raise HTTPException(
                status_code=404,
                detail="Failure record not found.",
            )

        raise HTTPException(
            status_code=409,
            detail=(
                f"Cannot retry failure with status "
                f"'{existing.status}'. Only failed records can be retried."
            ),
        )

    try:
        retry_failed_station.delay(str(failure.id))

    except Exception as exc:
        ResearchService.release_retry_claim(
            db=db,
            failure_id=failure.id,
        )

        logger.exception(
            "Could not enqueue retry for failure %s",
            failure.id,
        )

        raise HTTPException(
            status_code=503,
            detail="Unable to enqueue station retry.",
        ) from exc

    # Queueing has succeeded. Event logging must not turn
    # a successful queue operation into an API error.
    log_event_safely(
        db=db,
        job_id=failure.job_id,
        message=f"Retry queued for {failure.station_name}.",
        station_name=failure.station_name,
    )

    return {
        "message": "Station retry queued.",
        "failure_id": failure.id,
        "station_name": failure.station_name,
        "status": "retrying",
    }
