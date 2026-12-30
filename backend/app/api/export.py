
import csv
import io
import uuid
from collections.abc import Generator
from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select, func

from app.core.database import SessionLocal
from app.models import RadioStation, ResearchFailure, JobStation


router = APIRouter(
    prefix="/export",
    tags=["CSV Export"],
)


def safe_csv_value(value):
    """Prevent spreadsheet formula injection."""

    if value is None:
        return ""

    value = str(value)

    if value.lstrip(" \t\r\n").startswith(
        ("=", "+", "-", "@")
    ):
        return "'" + value

    return value


def csv_stream_leads(
    job_id: uuid.UUID | None = None,
    country: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
) -> Generator[str, None, None]:

    db = SessionLocal()
    buffer = io.StringIO()
    writer = csv.writer(buffer)

    columns = [
        "id",
        "job_id",
        "name",
        "website",
        "email",
        "phone",
        "country",
        "city",
        "genres",
        "language",
        "contact_page_url",
        "description",
        "source_url",
        "confidence",
        "created_at",
    ]

    try:
        writer.writerow(columns)
        yield buffer.getvalue()

        buffer.seek(0)
        buffer.truncate(0)

        if job_id is not None:
            query = (
                select(RadioStation, JobStation)
                .join(
                    JobStation,
                    JobStation.station_id == RadioStation.id,
                )
                .where(JobStation.job_id == job_id)
            )
        else:
            latest_link_id = (
                select(JobStation.id)
                .where(
                    JobStation.station_id == RadioStation.id
                )
                .order_by(
                    JobStation.researched_at.desc(),
                    JobStation.id.desc(),
                )
                .limit(1)
                .correlate(RadioStation)
                .scalar_subquery()
            )

            query = (
                select(RadioStation, JobStation)
                .join(
                    JobStation,
                    JobStation.id == latest_link_id,
                )
            )

        # Country filter (case-insensitive)
        if country:
            query = query.where(
                func.lower(func.trim(RadioStation.country))
                == country.strip().lower()
            )

        # Inclusive date range using the station's original creation date
        if start_date:
            start_datetime = datetime.combine(
                start_date,
                time.min,
            )
            query = query.where(
                RadioStation.created_at >= start_datetime
            )

        if end_date:
            end_datetime = datetime.combine(
                end_date + timedelta(days=1),
                time.min,
            )
            query = query.where(
                RadioStation.created_at < end_datetime
            )

        query = query.order_by(
            RadioStation.created_at.desc(),
            RadioStation.id,
        )

        result = db.execute(
            query.execution_options(
                yield_per=500,
                stream_results=True,
            )
        )

        for station, association in result:
            row = [
                station.id,
                association.job_id,
                station.name,
                station.website,
                station.email,
                station.phone,
                station.country,
                station.city,
                ", ".join(station.genres or []),
                station.language,
                station.contact_page_url,
                station.description,
                association.source_url,
                association.confidence,
                station.created_at,
            ]

            writer.writerow([
                safe_csv_value(
                    value.isoformat()
                    if hasattr(value, "isoformat")
                    else value
                )
                for value in row
            ])

            yield buffer.getvalue()

            buffer.seek(0)
            buffer.truncate(0)

    finally:
        db.close()

def csv_stream_failures(
    job_id: uuid.UUID | None = None,
    country: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
) -> Generator[str, None, None]:

    db = SessionLocal()
    buffer = io.StringIO()
    writer = csv.writer(buffer)

    columns = [
        "id",
        "job_id",
        "station_name",
        "website",
        "country",
        "error_message",
        "retry_count",
        "status",
        "created_at",
        "updated_at",
    ]

    try:
        writer.writerow(columns)
        yield buffer.getvalue()

        buffer.seek(0)
        buffer.truncate(0)

        query = select(ResearchFailure)

        if job_id is not None:
            query = query.where(
                ResearchFailure.job_id == job_id
            )

        if country:
            query = query.where(
                func.lower(func.trim(ResearchFailure.country))
                == country.strip().lower()
            )

        if start_date:
            start_datetime = datetime.combine(
                start_date,
                time.min,
            )
            query = query.where(
                ResearchFailure.created_at >= start_datetime
            )

        if end_date:
            end_datetime = datetime.combine(
                end_date + timedelta(days=1),
                time.min,
            )
            query = query.where(
                ResearchFailure.created_at < end_datetime
            )

        query = query.order_by(
            ResearchFailure.created_at.desc(),
            ResearchFailure.id.desc(),
        )

        result = db.execute(
            query.execution_options(
                yield_per=500,
                stream_results=True,
            )
        )

        for failure in result.scalars():
            row = [
                failure.id,
                failure.job_id,
                failure.station_name,
                failure.website,
                failure.country,
                failure.error_message,
                failure.retry_count,
                failure.status,
                failure.created_at,
                failure.updated_at,
            ]

            writer.writerow([
                safe_csv_value(
                    value.isoformat()
                    if hasattr(value, "isoformat")
                    else value
                )
                for value in row
            ])

            yield buffer.getvalue()

            buffer.seek(0)
            buffer.truncate(0)

    finally:
        db.close()
@router.get("/leads")
def export_leads(
    job_id: uuid.UUID | None = Query(default=None),
    country: str | None = Query(default=None),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=422,
            detail="start_date must be before or equal to end_date",
        )

    return StreamingResponse(
        csv_stream_leads(
            job_id=job_id,
            country=country,
            start_date=start_date,
            end_date=end_date,
        ),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": (
                'attachment; filename="radio_leads.csv"'
            )
        },
    )


@router.get("/failures")
def export_failures(
    job_id: uuid.UUID | None = Query(default=None),
    country: str | None = Query(default=None),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=422,
            detail="start_date must be before or equal to end_date",
        )

    return StreamingResponse(
        csv_stream_failures(
            job_id=job_id,
            country=country,
            start_date=start_date,
            end_date=end_date,
        ),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": (
                'attachment; filename="radio_failures.csv"'
            )
        },
    )