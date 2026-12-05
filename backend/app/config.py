from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./kommunal.db"
    secret_key: str = "change-me"
    access_token_minutes: int = 60 * 24
    cors_origins: list[str] = ["http://127.0.0.1:5500", "http://localhost:5500"]
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    frontend_dir: Path = Path(__file__).resolve().parents[2] / "frontend"


settings = Settings()
