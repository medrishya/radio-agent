
import asyncio
import json
import logging
import uuid

from fastapi import APIRouter, Header, HTTPException
from sse_starlette.sse import EventSourceResponse, ServerSentEvent

from app.core.database import SessionLocal
from app.models import ResearchJob
from app.services import EventService


logger = logging.getLogger(__name__)

router = APIRouter(tags=["Research Events"])

TERMINAL_STATUSES = {
    "completed",
    "failed",
    "cancelled",
}


@router.get("/research/{job_id}/events")
async def stream_research_events(
    job_id: uuid.UUID,
    last_event_id: str | None = Header(
        default=None,
        alias="Last-Event-ID",
    ),
):
    """
    Stream durable research events and live job progress.

    Clients can reconnect using the Last-Event-ID header.
    Event IDs are database-generated sequence IDs.
    """

    # ----------------------------------------------
    # Validate reconnect cursor
    # ----------------------------------------------

    if last_event_id is None:
        cursor = 0
    else:
        if not last_event_id.isdecimal():
            raise HTTPException(
                status_code=400,
                detail="Last-Event-ID must be a non-negative integer.",
            )

        try:
            cursor = int(last_event_id)
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail="Last-Event-ID is invalid.",
            )

    # ----------------------------------------------
    # Check whether the job exists
    # ----------------------------------------------

    db = SessionLocal()

    try:
        job = db.get(ResearchJob, job_id)

        if job is None:
            raise HTTPException(
                status_code=404,
                detail="Research job not found.",
            )
    finally:
        db.close()

    # ----------------------------------------------
    # SSE generator
    # ----------------------------------------------

    async def event_generator():
        nonlocal cursor

        last_progress = None

        try:
            while True:
                db = SessionLocal()

                try:
                    job = db.get(ResearchJob, job_id)

                    if job is None:
                        yield ServerSentEvent(
                            event="error",
                            data=json.dumps({
                                "message": "Research job no longer exists.",
                            }),
                        )
                        break

                    current_status = job.status

                    progress = {
                        "job_id": str(job.id),
                        "status": job.status,
                        "total_stations": job.total_stations,
                        "processed_stations": job.processed_stations,
                        "completed_stations": job.completed_stations,
                        "failed_stations": job.failed_stations,
                    }

                    events = EventService.get_events(
                        db=db,
                        job_id=job_id,
                        after_sequence_id=cursor,
                        limit=100,
                    )

                finally:
                    db.close()

                # ----------------------------------
                # Send persisted events in sequence
                # ----------------------------------

                for event in events:
                    cursor = event.sequence_id

                    payload = {
                        "id": str(event.id),
                        "sequence_id": event.sequence_id,
                        "job_id": str(event.job_id),
                        "level": event.level,
                        "station_name": event.station_name,
                        "message": event.message,
                        "created_at": (
                            event.created_at.isoformat()
                            if event.created_at
                            else None
                        ),
                    }

                    yield ServerSentEvent(
                        id=str(event.sequence_id),
                        event="research_event",
                        data=json.dumps(payload),
                    )

                # ----------------------------------
                # Send progress when it changes
                # ----------------------------------

                if progress != last_progress:
                    last_progress = progress

                    yield ServerSentEvent(
                        event="progress",
                        data=json.dumps(progress),
                    )

                # ----------------------------------
                # Stop when terminal job events
                # have all been delivered
                # ----------------------------------

                if (
                    current_status in TERMINAL_STATUSES
                    and not events
                ):
                    logger.info(
                        "SSE stream completed for research job %s",
                        job_id,
                    )
                    break

                await asyncio.sleep(1)

        except asyncio.CancelledError:
            logger.info(
                "SSE client disconnected from research job %s",
                job_id,
            )
            raise

        except Exception:
            logger.exception(
                "Error streaming events for research job %s",
                job_id,
            )

            yield ServerSentEvent(
                event="error",
                data=json.dumps({
                    "message": (
                        "An error occurred while streaming research events."
                    ),
                }),
            )

    return EventSourceResponse(
        event_generator(),
        ping=15,
    )
