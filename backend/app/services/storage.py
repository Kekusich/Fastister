import uuid
from pathlib import Path

from ..config import settings


def media_dir() -> Path:
    path = Path(settings.media_root)
    path.mkdir(parents=True, exist_ok=True)
    return path


def new_filename(fmt: str) -> str:
    return f"{uuid.uuid4().hex}.{fmt}"


def save_image(data: bytes, fmt: str) -> str:
    filename = new_filename(fmt)
    (media_dir() / filename).write_bytes(data)
    return filename


def image_path(filename: str) -> Path:
    return media_dir() / filename


def save_ticket_attachment(data: bytes) -> str:
    tickets = media_dir() / "tickets"
    tickets.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.png"
    (tickets / filename).write_bytes(data)
    return filename


def delete_image(filename: str) -> None:
    path = image_path(filename)
    if path.exists():
        path.unlink()
