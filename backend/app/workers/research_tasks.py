import logging
import threading
import uuid

from concurrent.futures import (
    ThreadPoolExecutor,
    wait,
    FIRST_COMPLETED,
)

from app.agent import RadioResearchAgent
from app.core.config import settings
from app.core.database import SessionLocal
from app.models import ResearchJob, RadioStation
from app.services import ResearchService, EventService
from app.workers.celery_app import celery_app


logger = logging.getLogger(__name__)


def research_single_station(
    candidate,
    max_attempts: int,
    cancellation_event: threading.Event,
):
    """
    Research one station.

    A separate agent instance is created for each attempt.
    No SQLAlchemy session is shared between research threads.

    Cancellation is cooperative: an active research call is
    allowed to finish, but no further retry is started after
    cancellation has been signalled.
    """
    errors = []

    for attempt in range(1, max_attempts + 1):
        if cancellation_event.is_set():
            return {
                "success": False,
                "cancelled": True,
                "candidate": candidate,
                "station": None,
                "attempts": attempt - 1,
                "errors": errors,
            }

        try:
            agent = RadioResearchAgent()
            station = agent.research_station(candidate)

            return {
                "success": True,
                "cancelled": False,
                "candidate": candidate,
                "station": station,
                "attempts": attempt,
                "errors": errors,
            }

        except Exception as exc:
            errors.append(str(exc))

            logger.exception(
                "Station research failed: %s | Attempt %s/%s",
                candidate.name,
                attempt,
                max_attempts,
            )

            if attempt < max_attempts:
                delay = min(2 ** attempt, 10)

                if cancellation_event.wait(delay):
                    return {
                        "success": False,
                        "cancelled": True,
                        "candidate": candidate,
                        "station": None,
                        "attempts": attempt,
                        "errors": errors,
                    }

    return {
        "success": False,
        "cancelled": False,
        "candidate": candidate,
        "station": None,
        "attempts": max_attempts,
        "errors": errors,
    }



def station_to_database_dict(station):
    """Convert the Pydantic research result into database fields."""

    data = (
        station.model_dump(mode="json")
        if hasattr(station, "model_dump")
        else dict(station)
    )

    allowed_fields = {
        column.key
        for column in RadioStation.__table__.columns
    }

    allowed_fields.update({
        "confidence",
        "source_url",
    })

    excluded_fields = {
        "id",
        "created_at",
    }

    result = {
        key: value
        for key, value in data.items()
        if key in allowed_fields and key not in excluded_fields
    }

    # Log email data before it reaches ResearchService.save_station().
    logger.info(
        "EMAIL PERSISTENCE CHECK | %s",
        {
            "email": result.get("email"),
            "email_source_url": result.get("email_source_url"),
            "email_verification": result.get("email_verification"),
            "email_candidates": result.get("email_candidates"),
            "available_email_columns": [
                field
                for field in (
                    "email_source_url",
                    "email_verification",
                    "email_candidates",
                )
                if field in allowed_fields
            ],
        },
    )

    return result



def log_event_safely(
    db,
    job_id,
    message,
    level="INFO",
    station_name=None,
):
    """
    Event logging should not turn an already-saved station
    into a failed station if event persistence fails.
    """
    try:
        EventService.log(
            db=db,
            job_id=job_id,
            message=message,
            level=level,
            station_name=station_name,
        )
    except Exception:
        db.rollback()
        logger.exception(
            "Could not persist research event: %s",
            message,
        )


def check_cancellation(db, job_id):
    """Read the current cancellation status from PostgreSQL."""
    try:
        return ResearchService.is_cancellation_requested(
            db=db,
            job_id=job_id,
        )
    except Exception:
        db.rollback()
        raise


def record_station_failure(
    db,
    job_id,
    candidate,
    error_message,
    retry_count,
):
    """Persist one final failure for a station."""
    ResearchService.record_failure(
        db=db,
        job_id=job_id,
        station_name=candidate.name,
        website=getattr(candidate, "website", None),
        country=getattr(candidate, "country", None),
        error_message=error_message,
        retry_count=retry_count,
    )


@celery_app.task(
    bind=True,
    name="research.process_job",
    max_retries=0,
)
def process_research_job(self, job_id: str):
    """
    Research orchestration:

    1. Load the job.
    2. Load existing stations from PostgreSQL.
    3. Discover new candidates excluding existing records.
    4. Research a bounded number concurrently.
    5. Save each successful station immediately.
    6. Record final failures.
    7. Stop scheduling when cancellation is requested.
    8. Let active research calls finish.
    9. Mark the job completed or cancelled.
    """
    db = SessionLocal()
    job_uuid = None

    try:
        job_uuid = uuid.UUID(job_id)
        job = db.get(ResearchJob, job_uuid)

        if job is None:
            logger.error("Research job not found: %s", job_id)

            return {
                "status": "error",
                "message": "Research job not found",
                "job_id": job_id,
            }

        # Do not start a task that was cancelled while queued.
        if job.status in {"cancelling", "cancelled"}:
            log_event_safely(
                db,
                job_uuid,
                "Job cancellation confirmed before research started.",
                level="WARNING",
            )

            if job.status != "cancelled":
                ResearchService.mark_cancelled(db, job_uuid)

            return {
                "status": "cancelled",
                "job_id": job_id,
                "total": job.total_stations,
                "successful": job.completed_stations,
                "failed": job.failed_stations,
            }

        if job.status in {"completed", "failed"}:
            return {
                "status": job.status,
                "job_id": job_id,
                "total": job.total_stations,
                "successful": job.completed_stations,
                "failed": job.failed_stations,
            }

        query = job.query

        ResearchService.mark_started(db, job_uuid)

        if check_cancellation(db, job_uuid):
            log_event_safely(
                db,
                job_uuid,
                "Job cancellation confirmed before research started.",
                level="WARNING",
            )

            ResearchService.mark_cancelled(db, job_uuid)

            return {
                "status": "cancelled",
                "job_id": job_id,
                "total": 0,
                "successful": 0,
                "failed": 0,
            }

        log_event_safely(
            db,
            job_uuid,
            "Research job started.",
        )

        logger.info("Starting research job: %s", job_id)

        # --------------------------------------------------
        # STEP 1: Load existing stations and discover NEW ones
        # --------------------------------------------------

        log_event_safely(
            db,
            job_uuid,
            "Loading existing stations and discovering new candidates.",
        )

        existing_stations = db.query(RadioStation).all()

        known_names = {
            station.name.strip()
            for station in existing_stations
            if station.name and station.name.strip()
        }

        known_websites = {
            station.website.strip()
            for station in existing_stations
            if station.website and station.website.strip()
        }

        logger.info(
            "Loaded %d existing stations for discovery exclusion.",
            len(existing_stations),
        )

        log_event_safely(
            db,
            job_uuid,
            (
                f"Excluding {len(existing_stations)} existing stations "
                "from discovery."
            ),
        )

        discovery_agent = RadioResearchAgent()

        logger.info(
            "STATION DISCOVERY EXCLUSIONS | %s",
            {
                "known_websites_count": len(known_websites),
                "known_names_count": len(known_names),
                "known_websites": known_websites,
                "known_names": known_names,
            },
        )

        candidates = discovery_agent.discover_stations(
            query=query,
            max_stations=20,
            known_websites=known_websites,
            known_names=known_names,
        )

        logger.info(
            "STATION DISCOVERY RESULTS | %s",
            {
                "requested": 20,
                "returned": len(candidates),
                "station_names": [station.name for station in candidates],
                "station_websites": [station.website for station in candidates],
            },
        )

        total = len(candidates)

        ResearchService.set_total_stations(
            db,
            job_uuid,
            total,
        )

        log_event_safely(
            db,
            job_uuid,
            (
                f"Discovery completed. Found {total} new candidates "
                f"after excluding {len(existing_stations)} existing stations."
            ),
        )

        logger.info(
            "Discovered %s new candidates for job %s "
            "(excluded %s existing stations)",
            total,
            job_id,
            len(existing_stations),
        )

        # Check whether cancellation was requested during discovery.
        if check_cancellation(db, job_uuid):
            log_event_safely(
                db,
                job_uuid,
                "Research cancelled after candidate discovery.",
                level="WARNING",
            )

            ResearchService.mark_cancelled(db, job_uuid)

            return {
                "status": "cancelled",
                "job_id": job_id,
                "total": total,
                "successful": 0,
                "failed": 0,
            }

        if not candidates:
            log_event_safely(
                db,
                job_uuid,
                "Research completed. No new station candidates were found.",
            )

            ResearchService.finish_job(db, job_uuid)

            return {
                "status": "completed",
                "job_id": job_id,
                "total": 0,
                "successful": 0,
                "failed": 0,
            }

        # --------------------------------------------------
        # STEP 2: Bounded concurrent research
        # --------------------------------------------------

        max_workers = max(
            1,
            settings.MAX_CONCURRENT_STATIONS,
        )

        max_attempts = max(
            1,
            settings.MAX_STATION_RETRIES,
        )

        successful = 0
        failed = 0

        cancellation_event = threading.Event()
        candidate_iterator = iter(candidates)
        futures = {}

        log_event_safely(
            db,
            job_uuid,
            (
                f"Starting concurrent station research. "
                f"Workers: {max_workers}. "
                f"Maximum attempts per station: {max_attempts}."
            ),
        )

        with ThreadPoolExecutor(
            max_workers=max_workers,
        ) as executor:

            def submit_next_candidate():
                """
                Submit one candidate only if cancellation
                has not been requested.
                """
                if cancellation_event.is_set():
                    return False

                if check_cancellation(db, job_uuid):
                    cancellation_event.set()
                    return False

                try:
                    candidate = next(candidate_iterator)
                except StopIteration:
                    return False

                future = executor.submit(
                    research_single_station,
                    candidate,
                    max_attempts,
                    cancellation_event,
                )

                futures[future] = candidate

                log_event_safely(
                    db,
                    job_uuid,
                    f"Started research for {candidate.name}.",
                    station_name=candidate.name,
                )

                return True

            # Initially submit no more than max_workers candidates.
            for _ in range(max_workers):
                if not submit_next_candidate():
                    break

            # Process completed futures and replenish the pool.
            while futures:

                # Poll PostgreSQL while active tasks are running.
                if not cancellation_event.is_set():
                    if check_cancellation(db, job_uuid):
                        cancellation_event.set()

                        log_event_safely(
                            db,
                            job_uuid,
                            (
                                "Cancellation detected. "
                                "No additional stations will be submitted. "
                                "Waiting for active research operations."
                            ),
                            level="WARNING",
                        )

                completed_futures, _ = wait(
                    futures,
                    timeout=1,
                    return_when=FIRST_COMPLETED,
                )

                if not completed_futures:
                    continue

                for future in completed_futures:
                    candidate = futures.pop(future)

                    try:
                        result = future.result()

                        if result.get("cancelled"):
                            log_event_safely(
                                db,
                                job_uuid,
                                (
                                    f"Research for {candidate.name} "
                                    "stopped because cancellation was requested."
                                ),
                                level="WARNING",
                                station_name=candidate.name,
                            )

                        elif result["success"]:
                            # SUCCESS: save immediately.
                            station_data = station_to_database_dict(
                                result["station"]
                            )

                            try:
                                ResearchService.save_station(
                                    db=db,
                                    job_id=job_uuid,
                                    station_data=station_data,
                                )

                                successful += 1

                                log_event_safely(
                                    db,
                                    job_uuid,
                                    (
                                        f"Successfully researched and saved "
                                        f"{candidate.name}."
                                    ),
                                    station_name=candidate.name,
                                )

                                logger.info(
                                    "Station saved: %s",
                                    candidate.name,
                                )

                            except Exception as exc:
                                db.rollback()

                                logger.exception(
                                    "Database persistence failed for %s",
                                    candidate.name,
                                )

                                record_station_failure(
                                    db=db,
                                    job_id=job_uuid,
                                    candidate=candidate,
                                    error_message=(
                                        f"Database persistence failed: {exc}"
                                    ),
                                    retry_count=result["attempts"],
                                )

                                failed += 1

                                log_event_safely(
                                    db,
                                    job_uuid,
                                    (
                                        f"Could not save {candidate.name}: "
                                        f"{exc}"
                                    ),
                                    level="ERROR",
                                    station_name=candidate.name,
                                )

                        else:
                            # FINAL RESEARCH FAILURE.
                            error_message = " | ".join(
                                result["errors"]
                            )

                            record_station_failure(
                                db=db,
                                job_id=job_uuid,
                                candidate=candidate,
                                error_message=error_message,
                                retry_count=result["attempts"],
                            )

                            failed += 1

                            log_event_safely(
                                db,
                                job_uuid,
                                (
                                    f"Research failed for {candidate.name} "
                                    f"after {result['attempts']} attempts."
                                ),
                                level="ERROR",
                                station_name=candidate.name,
                            )

                    except Exception as exc:
                        db.rollback()

                        logger.exception(
                            "Unexpected processing error for %s",
                            candidate.name,
                        )

                        try:
                            record_station_failure(
                                db=db,
                                job_id=job_uuid,
                                candidate=candidate,
                                error_message=str(exc),
                                retry_count=0,
                            )

                            failed += 1

                            log_event_safely(
                                db,
                                job_uuid,
                                (
                                    f"Unexpected failure for "
                                    f"{candidate.name}: {exc}"
                                ),
                                level="ERROR",
                                station_name=candidate.name,
                            )

                        except Exception:
                            db.rollback()

                            logger.exception(
                                "Could not persist failure for %s",
                                candidate.name,
                            )

                    finally:
                        # Count each submitted candidate exactly once.
                        try:
                            ResearchService.mark_station_processed(
                                db,
                                job_uuid,
                            )
                        except Exception:
                            db.rollback()

                            logger.exception(
                                "Could not increment processed count for %s",
                                candidate.name,
                            )

                # Do not submit new candidates after cancellation.
                if not cancellation_event.is_set():
                    while len(futures) < max_workers:
                        if not submit_next_candidate():
                            break

        # --------------------------------------------------
        # STEP 3: Finalize job
        # --------------------------------------------------

        # Check once more in case cancellation arrived as the
        # final active futures were finishing.
        cancellation_requested = (
            cancellation_event.is_set()
            or check_cancellation(db, job_uuid)
        )

        if cancellation_requested:
            log_event_safely(
                db,
                job_uuid,
                (
                    f"Research cancelled. "
                    f"Successful: {successful}. "
                    f"Failed: {failed}. "
                    f"Processed: {successful + failed} or fewer if "
                    "some active tasks stopped before completion."
                ),
                level="WARNING",
            )

            ResearchService.mark_cancelled(db, job_uuid)

            final_status = "cancelled"

        else:
            log_event_safely(
                db,
                job_uuid,
                (
                    f"Research completed. "
                    f"Successful: {successful}. "
                    f"Failed: {failed}."
                ),
            )

            ResearchService.finish_job(db, job_uuid)

            final_status = "completed"

        logger.info(
            "Research job finalized: %s | Status: %s | "
            "Successful: %s | Failed: %s",
            job_id,
            final_status,
            successful,
            failed,
        )

        return {
            "status": final_status,
            "job_id": job_id,
            "total": total,
            "successful": successful,
            "failed": failed,
        }

    except Exception as exc:
        db.rollback()

        logger.exception(
            "Research job failed: %s",
            job_id,
        )

        if job_uuid is not None:
            try:
                # Do not overwrite a cancellation request with failed.
                if check_cancellation(db, job_uuid):
                    log_event_safely(
                        db,
                        job_uuid,
                        f"Research stopped following cancellation: {exc}",
                        level="WARNING",
                    )

                    ResearchService.mark_cancelled(db, job_uuid)

                else:
                    log_event_safely(
                        db,
                        job_uuid,
                        f"Research job failed: {exc}",
                        level="ERROR",
                    )

                    ResearchService.fail_job(db, job_uuid)

            except Exception:
                db.rollback()

                logger.exception(
                    "Could not update final job status."
                )

        raise

    finally:
        db.close()


@celery_app.task(name="research.health_check")
def research_health_check():
    return {
        "status": "success",
        "message": "Celery worker is processing tasks.",
    }
