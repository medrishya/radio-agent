
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.research import (
    ResearchJobCreate,
    ResearchJobResponse,
    ResearchJobListResponse,
)
from app.services import ResearchService, EventService
from app.workers.research_tasks import process_research_job

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/research",
    tags=["Research"],
)


def log_event_safely(
    db: Session,
    job_id: UUID,
    message: str,
    level: str = "INFO",
):
    """Prevent event logging failures from hiding the main API result."""

    try:
        EventService.log(
            db=db,
            job_id=job_id,
            message=message,
            level=level,
        )
    except Exception:
        db.rollback()
        logger.exception(
            "Could not record event for research job %s",
            job_id,
        )

@router.get(
    "",
    response_model=ResearchJobListResponse,
)
def list_research_jobs(
    limit: int = Query(default=10, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    jobs, total = ResearchService.get_jobs(
        db=db,
        limit=limit,
        offset=offset,
    )

    return {
        "items": jobs,
        "pagination": {
            "total": total,
            "limit": limit,
            "offset": offset,
            "has_next": offset + len(jobs) < total,
        },
    }

@router.post(
    "",
    response_model=ResearchJobResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_research_job(
    payload: ResearchJobCreate,
    db: Session = Depends(get_db),
):
    # Create the job in PostgreSQL.
    job = ResearchService.create_job(
        db=db,
        query=payload.query,
    )

    log_event_safely(
        db=db,
        job_id=job.id,
        message="Research job created and awaiting worker execution.",
    )

    # Submit the job to Celery.
    try:
        process_research_job.delay(str(job.id))

    except Exception:
        logger.exception(
            "Could not enqueue research job %s",
            job.id,
        )

        try:
            ResearchService.fail_job(
                db=db,
                job_id=job.id,
            )

            log_event_safely(
                db=db,
                job_id=job.id,
                message="Failed to enqueue research job.",
                level="ERROR",
            )

        except Exception:
            db.rollback()
            logger.exception(
                "Could not update failed enqueue status for job %s",
                job.id,
            )

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to submit research job to the worker.",
        )

    logger.info("Research job created: %s", job.id)

    return job


@router.get(
    "/{job_id}",
    response_model=ResearchJobResponse,
)
def get_research_job(
    job_id: UUID,
    db: Session = Depends(get_db),
):
    job = ResearchService.get_job(
        db=db,
        job_id=job_id,
    )

    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Research job not found.",
        )

    return job


@router.post(
    "/{job_id}/cancel",
    response_model=ResearchJobResponse,
)
def cancel_research_job(
    job_id: UUID,
    db: Session = Depends(get_db),
):
    job = ResearchService.get_job(
        db=db,
        job_id=job_id,
    )

    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Research job not found.",
        )

    if job.status in {"completed", "failed", "cancelled"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot cancel a job with status '{job.status}'.",
        )

    # Make repeated cancellation requests idempotent.
    if job.status == "cancelling":
        return job

    ResearchService.request_cancellation(
        db=db,
        job_id=job_id,
    )

    log_event_safely(
        db=db,
        job_id=job_id,
        message=(
            "Cancellation requested. "
            "Waiting for active station research to stop."
        ),
        level="WARNING",
    )

    return ResearchService.get_job(
        db=db,
        job_id=job_id,
    )
