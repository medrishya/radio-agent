
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.email_campaign_template import (
    EmailCampaignTemplateCreate,
    EmailCampaignTemplateUpdate,
    EmailCampaignTemplateResponse,
    EmailCampaignTemplatePreviewRequest,
    EmailCampaignTemplatePreviewResponse,
)
from app.services.email_campaign_template_service import (
    EmailCampaignTemplateService,
)
from app.services.email_template_renderer import EmailTemplateRenderer


router = APIRouter(
    prefix="/email-campaign-templates",
    tags=["Email Campaign Templates"],
)


def validate_template_variables(subject: str, message: str):
    result = EmailTemplateRenderer.validate_variables(
        subject=subject,
        message=message,
    )

    if not result["valid"]:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "message": "Template contains unsupported variables.",
                "unsupported_variables": result["unsupported_variables"],
                "supported_variables": sorted(
                    EmailTemplateRenderer.SUPPORTED_VARIABLES
                ),
            },
        )


@router.post(
    "",
    response_model=EmailCampaignTemplateResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_template(
    payload: EmailCampaignTemplateCreate,
    db: Session = Depends(get_db),
):
    validate_template_variables(
        subject=payload.subject,
        message=payload.message,
    )

    return EmailCampaignTemplateService.create_template(
        db=db,
        data=payload.model_dump(),
    )


@router.get("")
def list_templates(
    category: str | None = Query(default=None, max_length=50),
    include_inactive: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    templates = EmailCampaignTemplateService.get_templates(
        db=db,
        category=category,
        include_inactive=include_inactive,
    )

    return {
        "items": templates,
        "total": len(templates),
    }


@router.get(
    "/{template_id}",
    response_model=EmailCampaignTemplateResponse,
)
def get_template(
    template_id: UUID,
    db: Session = Depends(get_db),
):
    template = EmailCampaignTemplateService.get_template(
        db=db,
        template_id=template_id,
    )

    if template is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email campaign template not found.",
        )

    return template


@router.patch(
    "/{template_id}",
    response_model=EmailCampaignTemplateResponse,
)
def update_template(
    template_id: UUID,
    payload: EmailCampaignTemplateUpdate,
    db: Session = Depends(get_db),
):
    template = EmailCampaignTemplateService.get_template(
        db=db,
        template_id=template_id,
    )

    if template is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email campaign template not found.",
        )

    if template.is_system:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="System templates cannot be edited.",
        )

    updates = payload.model_dump(exclude_unset=True)

    validate_template_variables(
        subject=updates.get("subject", template.subject),
        message=updates.get("message", template.message),
    )

    return EmailCampaignTemplateService.update_template(
        db=db,
        template_id=template_id,
        updates=updates,
    )


@router.delete(
    "/{template_id}",
    response_model=EmailCampaignTemplateResponse,
)
def deactivate_template(
    template_id: UUID,
    db: Session = Depends(get_db),
):
    template = EmailCampaignTemplateService.get_template(
        db=db,
        template_id=template_id,
    )

    if template is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email campaign template not found.",
        )

    if template.is_system:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="System templates cannot be deactivated.",
        )

    return EmailCampaignTemplateService.deactivate_template(
        db=db,
        template_id=template_id,
    )


@router.post(
    "/{template_id}/preview",
    response_model=EmailCampaignTemplatePreviewResponse,
)
def preview_template(
    template_id: UUID,
    payload: EmailCampaignTemplatePreviewRequest,
    db: Session = Depends(get_db),
):
    template = EmailCampaignTemplateService.get_template(
        db=db,
        template_id=template_id,
    )

    if template is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email campaign template not found.",
        )

    try:
        return EmailTemplateRenderer.render(
            subject=template.subject,
            message=template.message,
            values=payload.values,
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        )
