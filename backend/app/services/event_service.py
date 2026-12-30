import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ResearchEvent


class EventService:

    @staticmethod
    def log(
        db: Session,
        job_id: uuid.UUID,
        message: str,
        level: str = "INFO",
        station_name: str | None = None,
    ):
        event = ResearchEvent(
            job_id=job_id,
            message=message,
            level=level.upper(),
            station_name=station_name,
        )

        db.add(event)
        db.commit()
        db.refresh(event)

        return event

    
    @staticmethod
    def get_events(
        db: Session,
        job_id: uuid.UUID,
        after_sequence_id: int = 0,
        limit: int = 100,
    ):
        if after_sequence_id < 0:
            raise ValueError("Event sequence ID cannot be negative.")

        if not 1 <= limit <= 500:
            raise ValueError("Event limit must be between 1 and 500.")

        query = (
            select(ResearchEvent)
            .where(
                ResearchEvent.job_id == job_id,
                ResearchEvent.sequence_id > after_sequence_id,
            )
            .order_by(ResearchEvent.sequence_id.asc())
            .limit(limit)
        )

        return list(db.scalars(query).all())
