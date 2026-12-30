
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utc_now():
    return datetime.now(timezone.utc)


class ResearchFailure(Base):
    __tablename__ = "research_failures"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    job_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("research_jobs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    station_name: Mapped[str] = mapped_column(
        String(255), nullable=False
    )

    website: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )

    error_message: Mapped[str] = mapped_column(
        Text, nullable=False
    )

    retry_count: Mapped[int] = mapped_column(
        Integer, default=0
    )

    status: Mapped[str] = mapped_column(
        String(30), default="failed", index=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
    )

    job = relationship(
        "ResearchJob",
        back_populates="failures",
    )

    country: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
        index=True,
    )
