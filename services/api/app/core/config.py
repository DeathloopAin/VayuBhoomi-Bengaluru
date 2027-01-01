"""Application configuration loaded from environment variables."""

from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    PROJECT_NAME: str = "VayuBhoomi — Bengaluru Carbon × Waste Digital Twin API"
    API_V1_PREFIX: str = "/api/v1"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    DATABASE_URL: str = "sqlite+aiosqlite:///./vayubhoomi.db"

    SECRET_KEY: str = "vayubhoomi-hackathon-dev-secret-change-in-production-2027"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720

    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"
    CORS_ORIGIN_REGEX: str = r"https://.*\.vercel\.app"

    ENABLE_OPEN_METEO: bool = True
    BENGALURU_LAT: float = 12.9716
    BENGALURU_LON: float = 77.5946

    LIVE_TICK_INTERVAL_SECONDS: float = 3.0
    REDIS_URL: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
