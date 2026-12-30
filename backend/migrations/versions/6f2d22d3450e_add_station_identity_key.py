
"""add station identity key

Revision ID: 6f2d22d3450e
Revises: c64afb47531b
Create Date: 2026-12-28 23:39:32.402377
"""

import hashlib
import json
from collections import defaultdict
from urllib.parse import urlsplit

from alembic import op
import sqlalchemy as sa


revision = "6f2d22d3450e"
down_revision = "c64afb47531b"
branch_labels = None
depends_on = None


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

        if host == "laut.fm" or host.endswith(".laut.fm"):
            return f"{host}{parsed.path.rstrip('/').lower()}"

        return host

    except ValueError:
        return None


def build_identity_key(name, website, country, city):
    normalized_website = normalize_website(website)

    if normalized_website:
        identity = f"website:{normalized_website}"
    else:
        normalized_name = (name or "").strip().lower()
        normalized_country = (country or "").strip().lower()
        normalized_city = (city or "").strip().lower()

        if not normalized_name or not (
            normalized_country or normalized_city
        ):
            return None

        fallback = json.dumps(
            [
                normalized_name,
                normalized_country,
                normalized_city,
            ],
            ensure_ascii=False,
            separators=(",", ":"),
        )

        identity = f"fallback:{fallback}"

    return hashlib.sha256(
        identity.encode("utf-8")
    ).hexdigest()


def upgrade() -> None:
    op.add_column(
        "radio_stations",
        sa.Column(
            "identity_key",
            sa.String(length=64),
            nullable=True,
        ),
    )

    connection = op.get_bind()

    stations = connection.execute(
        sa.text("""
            SELECT id, name, website, country, city
            FROM radio_stations
        """)
    ).mappings().all()

    identity_groups = defaultdict(list)
    updates = []

    for station in stations:
        key = build_identity_key(
            station["name"],
            station["website"],
            station["country"],
            station["city"],
        )

        if key:
            identity_groups[key].append(station["id"])

            updates.append({
                "id": station["id"],
                "identity_key": key,
            })

    duplicates = {
        key: ids
        for key, ids in identity_groups.items()
        if len(ids) > 1
    }

    if duplicates:
        raise RuntimeError(
            f"Duplicate station identities detected: {duplicates}"
        )

    if updates:
        connection.execute(
            sa.text("""
                UPDATE radio_stations
                SET identity_key = :identity_key
                WHERE id = :id
            """),
            updates,
        )

    op.create_index(
        "ix_radio_stations_identity_key",
        "radio_stations",
        ["identity_key"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_radio_stations_identity_key",
        table_name="radio_stations",
    )

    op.drop_column(
        "radio_stations",
        "identity_key",
    )
