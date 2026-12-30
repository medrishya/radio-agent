
"""Normalize radio stations and add job associations.

Revision ID: c64afb47531b
Revises: 3c1994ddcaec
"""

import uuid
from collections import defaultdict
from urllib.parse import urlsplit

from alembic import op
import sqlalchemy as sa


revision = "c64afb47531b"
down_revision = "3c1994ddcaec"
branch_labels = None
depends_on = None


def normalize_text(value):
    if not value:
        return ""
    return " ".join(value.strip().lower().split())


def normalize_website(website):
    if not website:
        return None

    try:
        value = website.strip()
        parsed = urlsplit(
            value if "://" in value else f"//{value}"
        )

        host = (parsed.hostname or "").lower().rstrip(".")

        if host.startswith("www."):
            host = host[4:]

        if not host:
            return None

        # Hosting platforms can host multiple radio stations.
        # Preserve the path for laut.fm station URLs.
        if host.endswith("laut.fm"):
            path = parsed.path.rstrip("/").lower()
            return f"{host}{path}"

        return host

    except ValueError:
        return None


def station_identity(row):
    website = normalize_website(row["website"])

    if website:
        return ("website", website)

    name = normalize_text(row["name"])
    country = normalize_text(row["country"])
    city = normalize_text(row["city"])

    if name and (country or city):
        return ("location", name, country, city)

    # Insufficient identity information: never merge.
    return ("unique", str(row["id"]))


def first_nonempty(rows, field):
    for row in rows:
        value = row[field]

        if value is not None and value != "":
            return value

    return None


def merge_genres(rows):
    result = []
    seen = set()

    for row in rows:
        for genre in row["genres"] or []:
            key = normalize_text(genre)

            if key and key not in seen:
                seen.add(key)
                result.append(genre)

    return result


def merge_description(rows):
    descriptions = [
        row["description"]
        for row in rows
        if row["description"]
    ]

    return max(descriptions, key=len) if descriptions else None


def upgrade():
    connection = op.get_bind()

    # This migration needs an actual database connection.
    if connection.dialect.name != "postgresql":
        raise RuntimeError(
            "This data migration requires PostgreSQL online mode."
        )

    metadata = sa.MetaData()

    stations = sa.Table(
        "radio_stations",
        metadata,
        autoload_with=connection,
    )

    rows = connection.execute(
        sa.select(stations).order_by(
            stations.c.created_at,
            stations.c.id,
        )
    ).mappings().all()

    # Group existing station records.
    groups = defaultdict(list)

    for row in rows:
        groups[station_identity(row)].append(dict(row))

    # Create the job-to-station association table.
    op.create_table(
        "job_stations",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            nullable=False,
        ),
        sa.Column(
            "job_id",
            sa.Uuid(),
            sa.ForeignKey(
                "research_jobs.id",
                ondelete="CASCADE",
            ),
            nullable=False,
        ),
        sa.Column(
            "station_id",
            sa.Uuid(),
            sa.ForeignKey(
                "radio_stations.id",
                ondelete="CASCADE",
            ),
            nullable=False,
        ),
        sa.Column("confidence", sa.Float(), nullable=True),
        sa.Column("source_url", sa.Text(), nullable=True),
        sa.Column(
            "researched_at",
            sa.DateTime(timezone=True),
            nullable=False,
        ),
        sa.UniqueConstraint(
            "job_id",
            "station_id",
            name="uq_job_stations_job_station",
        ),
    )

    op.create_index(
        "ix_job_stations_job_id",
        "job_stations",
        ["job_id"],
    )

    op.create_index(
        "ix_job_stations_station_id",
        "job_stations",
        ["station_id"],
    )

    job_stations = sa.Table(
        "job_stations",
        sa.MetaData(),
        autoload_with=connection,
    )

    for group_rows in groups.values():
        # Oldest record supplies the canonical UUID and name.
        canonical = group_rows[0]
        canonical_id = canonical["id"]

        # Merge useful station-level metadata.
        merged = {
            "website": first_nonempty(group_rows, "website"),
            "email": first_nonempty(group_rows, "email"),
            "phone": first_nonempty(group_rows, "phone"),
            "country": first_nonempty(group_rows, "country"),
            "city": first_nonempty(group_rows, "city"),
            "genres": merge_genres(group_rows),
            "language": first_nonempty(group_rows, "language"),
            "contact_page_url": first_nonempty(
                group_rows, "contact_page_url"
            ),
            "description": merge_description(group_rows),
        }

        connection.execute(
            stations.update()
            .where(stations.c.id == canonical_id)
            .values(**merged)
        )

        # Create one association per station per research job.
        job_groups = defaultdict(list)

        for row in group_rows:
            job_groups[row["job_id"]].append(row)

        for job_id, job_rows in job_groups.items():
            confidences = [
                row["confidence"]
                for row in job_rows
                if row["confidence"] is not None
            ]

            # Prefer the source belonging to the highest-confidence
            # result; fall back to the newest available source.
            sourced_rows = [
                row for row in job_rows if row["source_url"]
            ]

            best_source = None

            if sourced_rows:
                best_source = max(
                    sourced_rows,
                    key=lambda row: (
                        row["confidence"]
                        if row["confidence"] is not None
                        else -1,
                        row["created_at"],
                    ),
                )

            connection.execute(
                job_stations.insert().values(
                    id=uuid.uuid4(),
                    job_id=job_id,
                    station_id=canonical_id,
                    confidence=(
                        max(confidences) if confidences else None
                    ),
                    source_url=(
                        best_source["source_url"]
                        if best_source else None
                    ),
                    researched_at=max(
                        row["created_at"] for row in job_rows
                    ),
                )
            )

        # Delete duplicate station rows after associations exist.
        duplicate_ids = [
            row["id"]
            for row in group_rows
            if row["id"] != canonical_id
        ]

        if duplicate_ids:
            connection.execute(
                stations.delete().where(
                    stations.c.id.in_(duplicate_ids)
                )
            )

    # Job-specific data now belongs to job_stations.
    op.drop_index(
        "ix_radio_stations_job_id",
        table_name="radio_stations",
    )

    op.drop_column("radio_stations", "job_id")
    op.drop_column("radio_stations", "confidence")
    op.drop_column("radio_stations", "source_url")


def downgrade():
    raise NotImplementedError(
        "This migration merges station records and cannot "
        "faithfully reconstruct their original UUIDs and metadata. "
        "Restore radio_research_before_dedup.sql to reverse it."
    )
