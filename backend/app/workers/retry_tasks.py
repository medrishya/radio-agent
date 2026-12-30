
import logging
import uuid

from app.agent import RadioResearchAgent
from app.core.database import SessionLocal
from app.models import ResearchFailure, ResearchJob, RadioStation
from app.agent.schemas import StationCandidate
from app.services import ResearchService, EventService
from app.workers.celery_app import celery_app


logger = logging.getLogger(__name__)


def station_to_database_dict(station):
    data = station.model_dump()

    allowed_fields = {
        column.key
        for column in RadioStation.__table__.columns
    }

    excluded_fields = {
        "id",
        "created_at",
    }

    return {
        key: value
        for key, value in data.items()
        if key in allowed_fields and key not in excluded_fields
    }


@celery_app.task(
    bind=True,
    name="research.retry_station",
    max_retries=0,
)
def retry_failed_station(self, failure_id: str):
    db = SessionLocal()

    try:
        failure_uuid = uuid.UUID(failure_id)

        failure = db.get(ResearchFailure, failure_uuid)

        if failure is None:
            return {
                "status": "error",
                "message": "Failure record not found.",
            }

        if failure.status != "retrying":
            return {
                "status": failure.status,
                "message": "Failure is not currently queued for retry.",
            }

        job_id = failure.job_id
        station_name = failure.station_name

        job = db.get(ResearchJob, job_id)

        if job is None:
            raise ValueError("Parent research job not found.")

        candidate = StationCandidate(
            name=failure.station_name,
            website=failure.website,
            reason="Retrying a previously failed station.",
        )

        EventService.log(
            db,
            job_id,
            f"Retry started for {station_name}.",
            station_name=station_name,
        )

        # Research the station.
        agent = RadioResearchAgent()
        station = agent.research_station(candidate)

        station_data = station.model_dump()

        # Save through the shared canonical station persistence logic.
        ResearchService.save_station(
            db=db,
            job_id=job_id,
            station_data=station_data,
        )

        # Resolve the original failure and update job counters.
        ResearchService.mark_failure_resolved(
            db=db,
            failure_id=failure_uuid,
        )

        EventService.log(
            db,
            job_id,
            f"Retry succeeded for {station_name}.",
            station_name=station_name,
        )

        logger.info(
            "Station retry succeeded: %s",
            station_name,
        )

        return {
            "status": "resolved",
            "failure_id": failure_id,
            "station_name": station_name,
        }

    except Exception as exc:
        db.rollback()

        logger.exception(
            "Failed station retry: %s",
            failure_id,
        )

        try:
            failure = db.get(
                ResearchFailure,
                uuid.UUID(failure_id),
            )

            if failure and failure.status == "retrying":
                ResearchService.update_retry_failure(
                    db=db,
                    failure_id=failure.id,
                    error_message=str(exc),
                )

                EventService.log(
                    db,
                    failure.job_id,
                    f"Retry failed for {failure.station_name}: {exc}",
                    level="ERROR",
                    station_name=failure.station_name,
                )

        except Exception:
            db.rollback()
            logger.exception(
                "Could not update retry failure record."
            )

        return {
            "status": "failed",
            "failure_id": failure_id,
            "message": str(exc),
        }

    finally:
        db.close()
