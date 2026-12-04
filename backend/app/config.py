"""Application configuration.

All settings are read from environment variables (or a `.env` file) using
pydantic-settings. This keeps secrets such as the database password and the JWT
secret out of the source code.
"""
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

    app_name: str = "OBKDS API"
    # Format: postgresql+psycopg://user:password@host:port/dbname
    database_url: str = "postgresql+psycopg://obkds:obkds@localhost:5432/obkds"

    # JWT authentication
    jwt_secret: str = "change-me-in-production-please-use-a-long-random-string"
    jwt_algorithm: str = "HS256"
    # Short-lived access token (kept only in the browser's memory). It is renewed silently
    # with the refresh-token cookie, so users are not logged out every 15 minutes.
    access_token_expire_minutes: int = 15

    # Sign-in sessions (refresh token in an HttpOnly cookie):
    # - normal login: ends when the browser is closed, and at most after 12 hours
    # - "Keep me signed in on this device": lasts 30 days, across browser restarts
    session_expire_hours: int = 12
    remember_me_days: int = 30
    refresh_cookie_name: str = "obkds_refresh"
    # Set to true in production (HTTPS) so the cookie is never sent over plain HTTP.
    refresh_cookie_secure: bool = False

    # Where uploaded files are stored
    upload_dir: Path = BASE_DIR / "uploads"
    max_upload_mb: int = 20

    # AI model. "hashing" forces the lightweight offline fallback embedder.
    embedding_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    embedding_dim: int = 384
    # Cross-encoder that re-scores search results for the AI assistant.
    # "none" disables it (the assistant then uses embedding + keyword scores only).
    reranker_model: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"

    # Optional LLM that writes assistant answers from the retrieved sources.
    # Any OpenAI-compatible API. Gemini (free key from https://aistudio.google.com/apikey):
    #   LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
    #   LLM_MODEL=gemini-3.1-flash-lite
    # Leave LLM_API_KEY empty to keep the offline, extractive assistant.
    llm_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai"
    llm_model: str = "gemini-3.1-flash-lite"
    llm_api_key: str = ""
    llm_timeout_seconds: float = 20.0

    # Comma separated list of allowed frontend origins (CORS)
    cors_origins: str = "http://localhost:5173,http://localhost:3000,http://localhost:8080"

    # Create tables + demo data automatically on startup
    seed_on_startup: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()
