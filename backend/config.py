"""Application configuration loaded from backend/.env and environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent


class Settings(BaseSettings):
    APP_NAME: str = "SentinelX"
    APP_ENV: str = "development"
    DEBUG: bool = True

    SECRET_KEY: str = "sentinelx-local-dev-key-9f4c2a8b7d1e6f3a5c0b9d2e4a7f8c1d"
    SESSION_COOKIE_NAME: str = "sentinelx_session"
    SESSION_EXPIRE_HOURS: int = 8
    REMEMBER_ME_EXPIRE_DAYS: int = 7
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: str = "lax"

    DATABASE_URL: str = f"sqlite:///{(BACKEND_DIR / 'sentinelx.db').as_posix()}"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"

    HINDSIGHT_BASE_URL: str = "http://localhost:8888"
    HINDSIGHT_API_KEY: str = ""
    HINDSIGHT_BANK_ID: str = "sentinelx-soc-memory"
    HINDSIGHT_TIMEOUT_SECONDS: float = 2.0

    SEED_DEMO_DATA: bool = True

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
