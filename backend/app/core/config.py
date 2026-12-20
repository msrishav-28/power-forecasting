from __future__ import annotations

import json
from typing import Annotated, Literal

from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "POWERGRID ER-I Intelligence API"
    environment: str = "development"
    api_prefix: str = "/api"
    frontend_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:5173"]
    )
    database_url: str | None = None
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.5-flash"
    gemini_embedding_model: str = "gemini-embedding-001"
    qdrant_url: str | None = None
    qdrant_api_key: str | None = None
    qdrant_collection: str = "powergrid-public-docs"
    huggingface_model_repo: str | None = None
    llm_cache_ttl_hours: int = 6

    database_url_unpooled: str | None = None
    huggingface_model_revision: str | None = None
    model_profile: Literal["auto", "core", "full"] = "auto"
    gemini_daily_call_cap: int = 500
    auth_secret_key: str = "dev-insecure-change-me-32-bytes-minimum"
    operator_username: str = "operator"
    operator_password: str | None = None
    operator_password_hash: str | None = None
    auth_token_ttl_hours: int = Field(default=12, gt=0)
    rag_corpus_enabled: bool = False
    rate_limit_enabled: bool = True
    trust_proxy_headers: bool = False

    @field_validator("environment")
    @classmethod
    def normalize_environment(cls, value: str) -> str:
        return value.strip().lower()

    @model_validator(mode="after")
    def validate_production(self) -> Settings:
        if self.environment == "production":
            if any(origin.strip() == "*" for origin in self.frontend_origins):
                raise ValueError("Production requires explicit frontend origins")
            key = self.auth_secret_key.strip()
            if len(key.encode()) < 32 or key == Settings.model_fields["auth_secret_key"].default:
                raise ValueError("Production requires a unique AUTH_SECRET_KEY of at least 32 bytes")
        return self

    model_config = SettingsConfigDict(
        env_file=str(Path(__file__).resolve().parents[2] / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    @field_validator("frontend_origins", mode="before")
    @classmethod
    def parse_frontend_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, list):
            return value
        if not value:
            return []
        if value.lstrip().startswith("["):
            return json.loads(value)
        return [item.strip() for item in value.split(",") if item.strip()]

    @property
    def repo_root(self) -> Path:
        return Path(__file__).resolve().parents[3]

    @property
    def backend_root(self) -> Path:
        return self.repo_root / "backend"

    @property
    def default_sqlite_path(self) -> Path:
        return self.backend_root / "powergrid.db"

    @property
    def model_dir_candidates(self) -> list[Path]:
        return [
            self.backend_root / "models",
            self.repo_root / "models",
        ]

    @property
    def data_root(self) -> Path:
        return self.repo_root / "data"

    @property
    def ingestion_root(self) -> Path:
        return self.repo_root / "data" / "ingestion"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
