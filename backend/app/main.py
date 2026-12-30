from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.api.research import router as research_router
from app.api.events import router as events_router
from app.api.failures import router as failures_router
from app.api.export import router as export_router
from app.api.stations import router as stations_router
from app.api.email_campaigns import router as email_campaigns_router
from app.api.email_suppressions import router as email_suppressions_router
from app.api.resend_webhooks import router as resend_webhooks_router
from app.api.unsubscribe import router as unsubscribe_router
from app.api.email_campaign_templates import router as email_campaign_templates_router

app = FastAPI(
    title=settings.APP_NAME,
    description="Radio station research and lead generation API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(export_router)
app.include_router(stations_router)
app.include_router(failures_router)
app.include_router(research_router)
app.include_router(events_router)
app.include_router(email_campaigns_router)
app.include_router(email_suppressions_router)
app.include_router(resend_webhooks_router)
app.include_router(unsubscribe_router)
app.include_router(email_campaign_templates_router)

@app.get("/")
def root():
    return {
        "message": "Radio Research API is running",
        "environment": settings.APP_ENV,
    }


@app.get("/health")
def health():
    return {
        "status": "healthy"
    }
