"""Centralized environment-based configuration."""

from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables / `.env`."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "ZeroTrust API"
    app_env: str = "development"
    debug: bool = False
    api_prefix: str = "/api"

    database_url: str = "postgresql+psycopg://zerotrust:zerotrust@localhost:5432/zerotrust"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Secrets must be supplied via environment variables in real deployments.
    jwt_secret_key: str = ""
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7
    mfa_encryption_key: str = ""
    step_up_token_expire_minutes: int = 5
    password_reset_expire_minutes: int = 30
    max_failed_login_attempts: int = 5
    account_lockout_minutes: int = 15
    auth_rate_limit_requests: int = 20
    auth_rate_limit_window_seconds: int = 60

    @field_validator("api_prefix")
    @classmethod
    def normalize_api_prefix(cls, value: str) -> str:
        prefix = value.strip()
        if not prefix.startswith("/"):
            prefix = f"/{prefix}"
        return prefix.rstrip("/") or "/api"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
