from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str = "postgresql+psycopg://asha:change-me@localhost:5432/asha"
    firebase_project_id: str = ""
    google_application_credentials: str = ""
    # Selects the backend-only transcript interpreter: "openai" or "groq".
    ai_provider: Literal["openai", "groq"] = "openai"
    openai_api_key: str = ""
    openai_model: str = "gpt-4.1-mini"
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"
    groq_base_url: str = "https://api.groq.com/openai/v1"
    allow_external_ai: bool = False
    ai_requests_per_minute: int = 10
    cors_origins: list[str] = []
    allow_http: bool = False
    wispr_api_key: str = ""
    allow_external_speech: bool = False
    ffmpeg_path: str = ""
    media_temp_dir: str = ".runtime/audio"
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""
    worker_poll_seconds: int = 30

    @field_validator("ai_provider", mode="before")
    @classmethod
    def normalize_provider(cls, value):
        return value.strip().lower() if isinstance(value, str) else value

    @property
    def ai_provider_name(self) -> str:
        return "Groq" if self.ai_provider == "groq" else "OpenAI"

    @property
    def ai_api_key(self) -> str:
        return self.groq_api_key if self.ai_provider == "groq" else self.openai_api_key

    @property
    def ai_enabled(self) -> bool:
        return self.allow_external_ai and bool(self.ai_api_key)


@lru_cache
def settings() -> Settings:
    return Settings()
