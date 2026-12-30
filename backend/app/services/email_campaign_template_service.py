
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import EmailCampaignTemplate


class EmailCampaignTemplateService:

    @staticmethod
    def get_templates(
        db: Session,
        category: str | None = None,
        include_inactive: bool = False,
    ) -> list[EmailCampaignTemplate]:

        query = select(EmailCampaignTemplate)

        if not include_inactive:
            query = query.where(
                EmailCampaignTemplate.is_active.is_(True)
            )

        if category:
            query = query.where(
                EmailCampaignTemplate.category == category
            )

        return list(
            db.scalars(
                query.order_by(
                    EmailCampaignTemplate.is_system.desc(),
                    EmailCampaignTemplate.name.asc(),
                )
            ).all()
        )

    @staticmethod
    def get_template(
        db: Session,
        template_id: UUID,
    ) -> EmailCampaignTemplate | None:

        return db.get(EmailCampaignTemplate, template_id)

    @staticmethod
    def create_template(
        db: Session,
        data: dict,
    ) -> EmailCampaignTemplate:

        try:
            template = EmailCampaignTemplate(
                **data,
                is_system=False,
                is_active=True,
            )

            db.add(template)
            db.commit()
            db.refresh(template)

            return template

        except Exception:
            db.rollback()
            raise

    @staticmethod
    def update_template(
        db: Session,
        template_id: UUID,
        updates: dict,
    ) -> EmailCampaignTemplate | None:

        try:
            template = db.scalar(
                select(EmailCampaignTemplate)
                .where(
                    EmailCampaignTemplate.id == template_id
                )
                .with_for_update()
            )

            if template is None:
                return None

            for field, value in updates.items():
                setattr(template, field, value)

            db.commit()
            db.refresh(template)

            return template

        except Exception:
            db.rollback()
            raise

    @staticmethod
    def deactivate_template(
        db: Session,
        template_id: UUID,
    ) -> EmailCampaignTemplate | None:

        try:
            template = db.scalar(
                select(EmailCampaignTemplate)
                .where(
                    EmailCampaignTemplate.id == template_id
                )
                .with_for_update()
            )

            if template is None:
                return None

            template.is_active = False

            db.commit()
            db.refresh(template)

            return template

        except Exception:
            db.rollback()
            raise
