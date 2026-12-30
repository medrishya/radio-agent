
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.research import (
    RadioStationResponse,
    RadioStationListResponse,
    PaginationMetadata,
)
from app.services import ResearchService


router = APIRouter(
    prefix="/stations",
    tags=["Radio Stations"],
)


@router.get(
    "",
    response_model=RadioStationListResponse,
)
def get_stations(
    job_id: UUID | None = None,
    search: str | None = Query(default=None, max_length=200),
    country: str | None = Query(default=None, max_length=100),
    city: str | None = Query(default=None, max_length=150),
    genre: str | None = Query(default=None, max_length=100),
    language: str | None = Query(default=None, max_length=100),
    has_email: bool | None = None,
    email_verification: str | None = Query(default=None, max_length=32),
    has_website: bool | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    allowed_verification_values = {
        "verified_same_domain",
        "verified_external_evidence",
        "unverified",
    }

    if (
        email_verification is not None
        and email_verification not in allowed_verification_values
    ):
        raise HTTPException(
            status_code=422,
            detail=(
                "Invalid email_verification. Allowed values: "
                + ", ".join(sorted(allowed_verification_values))
            ),
        )

    stations, total = ResearchService.get_stations(
        db=db,
        job_id=job_id,
        limit=limit,
        offset=offset,
        search=search,
        country=country,
        city=city,
        genre=genre,
        language=language,
        has_email=has_email,
        email_verification=email_verification,
        has_website=has_website,
    )

    return {
        "items": stations,
        "pagination": {
            "total": total,
            "limit": limit,
            "offset": offset,
            "has_next": offset + len(stations) < total,
        },
    }

@router.get(
    "/{station_id}",
    response_model=RadioStationResponse,
)
def get_station(
    station_id: UUID,
    db: Session = Depends(get_db),
):
    station = ResearchService.get_station(
        db=db,
        station_id=station_id,
    )

    if station is None:
        raise HTTPException(
            status_code=404,
            detail="Radio station not found.",
        )

    return station

