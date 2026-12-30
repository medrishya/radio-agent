
import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utc_now():
    return datetime.now(timezone.utc)


class ResearchJob(Base):
    __tablename__ = "research_jobs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    query: Mapped[str] = mapped_column(Text, nullable=False)

    status: Mapped[str] = mapped_column(
        String(30),
        default="pending",
        nullable=False,
        index=True,
    )

    total_stations: Mapped[int] = mapped_column(
        Integer, default=0
    )

    completed_stations: Mapped[int] = mapped_column(
        Integer, default=0
    )

    failed_stations: Mapped[int] = mapped_column(
        Integer, default=0
    )

    started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    finished_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
    )

    failures = relationship(
        "ResearchFailure",
        back_populates="job",
        cascade="all, delete-orphan",
    )

    events = relationship(
        "ResearchEvent",
        back_populates="job",
        cascade="all, delete-orphan",
    )

    station_links = relationship(
        "JobStation",
        back_populates="job",
        cascade="all, delete-orphan",
    )

    processed_stations: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )
