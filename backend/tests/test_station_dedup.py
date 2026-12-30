
import uuid

from sqlalchemy import select, func, delete

from app.core.database import SessionLocal
from app.models import ResearchJob, RadioStation, JobStation
from app.services.research_service import ResearchService


db = SessionLocal()

test_job = None
test_station = None

test_website = f"https://dedup-test-{uuid.uuid4().hex}.example"

try:
    # Create a temporary job.
    test_job = ResearchJob(
        query="Station deduplication verification",
        status="running",
    )
    db.add(test_job)
    db.commit()
    db.refresh(test_job)

    station_data = {
        "name": "Deduplication Test Radio",
        "website": test_website,
        "email": "test@example.com",
        "country": "United Kingdom",
        "city": "London",
        "genres": ["Indie", "Alternative"],
        "confidence": 0.95,
        "source_url": test_website,
    }

    # Save the same station twice.
    first = ResearchService.save_station(
        db, test_job.id, station_data
    )

    second = ResearchService.save_station(
        db, test_job.id, station_data
    )

    # Verify canonical station identity.
    assert first.id == second.id
    assert first.identity_key == second.identity_key

    station_count = db.scalar(
        select(func.count())
        .select_from(RadioStation)
        .where(RadioStation.identity_key == first.identity_key)
    )

    # Verify only one job association exists.
    association_count = db.scalar(
        select(func.count())
        .select_from(JobStation)
        .where(
            JobStation.job_id == test_job.id,
            JobStation.station_id == first.id,
        )
    )

    db.refresh(test_job)

    assert station_count == 1
    assert association_count == 1
    assert test_job.completed_stations == 1

    test_station = first

    print("Station deduplication: PASSED")
    print("Identity consistency: PASSED")
    print("Association deduplication: PASSED")
    print("Completed station counter: PASSED")

finally:
    # Remove temporary test records.
    if test_job is not None:
        db.execute(
            delete(JobStation).where(
                JobStation.job_id == test_job.id
            )
        )

        db.execute(
            delete(ResearchJob).where(
                ResearchJob.id == test_job.id
            )
        )

    if test_station is not None:
        db.execute(
            delete(RadioStation).where(
                RadioStation.id == test_station.id
            )
        )

    db.commit()
    db.close()
