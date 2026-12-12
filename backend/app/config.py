from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    secret_key: str = "dev-secret-change-me"
    session_max_age: int = 60 * 60 * 24 * 7

    database_url: str = "postgresql+asyncpg://fastister:fastister@db:5432/fastister"

    media_root: str = "./media"

    max_images_per_user: int = 100
    max_image_dim: int = 10_000
    upload_max_mb: int = 25
    allowed_formats: tuple[str, ...] = ("png", "webp")


settings = Settings()
