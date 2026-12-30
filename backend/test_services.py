
from app.core.database import SessionLocal
from app.services import ResearchService, EventService


db = SessionLocal()

try:
    # Create job
    job = ResearchService.create_job(
        db,
        query="Independent radio stations in the UK"
    )

    print("JOB CREATED:", job.id)

    # Start job
    ResearchService.mark_started(db, job.id)

    # Save successful station
    station = ResearchService.save_station(
        db,
        job.id,
        {
            "name": "Example Radio",
            "website": "https://example.com",
            "email": "contact@example.com",
            "country": "United Kingdom",
            "genres": ["Indie", "Alternative"],
        },
    )

    print("STATION SAVED:", station.name)

    # Record failure
    failure = ResearchService.record_failure(
        db,
        job.id,
        station_name="Another Radio",
        error_message="Could not retrieve station information",
        retry_count=3,
    )

    print("FAILURE RECORDED:", failure.station_name)

    # Log event
    EventService.log(
        db,
        job.id,
        "Research test completed successfully",
    )

    # Finish job
    ResearchService.finish_job(db, job.id)

    # Verify
    job = ResearchService.get_job(db, job.id)

    print("JOB STATUS:", job.status)
    print("COMPLETED:", job.completed_stations)
    print("FAILED:", job.failed_stations)

finally:
    db.close()
