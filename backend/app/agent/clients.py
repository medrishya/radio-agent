from langchain_openai import ChatOpenAI
from langchain_tavily import TavilySearch, TavilyExtract

from app.core.config import settings


def get_llm() -> ChatOpenAI:
    if not settings.OPENROUTER_API_KEY:
        raise RuntimeError("OPENROUTER_API_KEY is not configured")

    if not settings.OPENROUTER_MODEL:
        raise RuntimeError("OPENROUTER_MODEL is not configured")

    return ChatOpenAI(
        model=settings.OPENROUTER_MODEL,
        api_key=settings.OPENROUTER_API_KEY,
        base_url=settings.OPENROUTER_BASE_URL,
        temperature=0,
        timeout=settings.LLM_TIMEOUT,
        max_retries=settings.LLM_MAX_RETRIES,
    )


def get_tavily_search():
    if not settings.TAVILY_API_KEY:
        raise RuntimeError(
            "TAVILY_API_KEY is missing. Check backend/.env"
        )

    return TavilySearch(
        tavily_api_key=settings.TAVILY_API_KEY,
        max_results=settings.TAVILY_MAX_RESULTS,
        search_depth=settings.TAVILY_SEARCH_DEPTH,
    )


def get_tavily_extract():
    if not settings.TAVILY_API_KEY:
        raise RuntimeError(
            "TAVILY_API_KEY is missing. Check backend/.env"
        )

    return TavilyExtract(
        tavily_api_key=settings.TAVILY_API_KEY,
        extract_depth=settings.TAVILY_EXTRACT_DEPTH,
    )