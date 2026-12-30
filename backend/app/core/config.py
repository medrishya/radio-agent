
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):

    APP_NAME: str = "Lead Research API"
    APP_ENV: str = "development"
    DEBUG: bool = True

    DATABASE_URL: str

    REDIS_URL: str = "redis://localhost:6379/0"

    OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"
    OPENROUTER_MODEL: str = ""

    LLM_TIMEOUT: int = 90
    LLM_MAX_RETRIES: int = 2

    OPENROUTER_API_KEY: str = ""

    TAVILY_API_KEY: str = ""
    TAVILY_MAX_RESULTS: int = 10
    TAVILY_SEARCH_DEPTH: str = "advanced"
    TAVILY_EXTRACT_DEPTH: str = "advanced"

    LANGSMITH_TRACING: bool = False
    LANGSMITH_API_KEY: str = ""
    LANGSMITH_PROJECT: str = "leads-agent"

    MAX_CONCURRENT_STATIONS: int = 5
    MAX_STATION_RETRIES: int = 3

    RESEND_API_KEY: str = ""
    RESEND_FROM_EMAIL: str = ""
    RESEND_WEBHOOK_SECRET: str = ""

    PUBLIC_API_URL: str = ""
    UNSUBSCRIBE_SECRET: str = ""
    
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
