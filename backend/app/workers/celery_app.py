from celery import Celery

from app.core.config import settings


celery_app = Celery(
    "radio_research",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
    include=[
        "app.workers.research_tasks",
        "app.workers.retry_tasks",
        "app.workers.email_tasks",
    ],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    worker_prefetch_multiplier=1,
    task_acks_late=True,
    task_reject_on_worker_lost=True,
)

celery_app.conf.beat_schedule = {
    "retry-email-campaigns-every-minute": {
        "task": "email.retry_campaigns",
        "schedule": 60.0,
    },
}