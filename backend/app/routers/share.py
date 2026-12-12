from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_db
from ..models import Image, ShareLink
from ..services import storage

router = APIRouter(prefix="/api/share", tags=["share"])


async def _active_link(db: AsyncSession, token: str) -> ShareLink:
    link = await db.scalar(
        select(ShareLink).where(ShareLink.token == token, ShareLink.revoked.is_(False))
    )
    if link is None:
        raise HTTPException(status_code=404, detail="Ссылка недействительна")
    return link


@router.get("/{token}")
async def share_meta(token: str, db: AsyncSession = Depends(get_db)) -> dict:
    link = await _active_link(db, token)
    image = await db.get(Image, link.image_id)
    if image is None:
        raise HTTPException(status_code=404, detail="Работа не найдена")
    return {
        "token": token,
        "format": image.format,
        "width": image.width,
        "height": image.height,
        "file_url": f"/api/share/{token}/file",
    }


@router.get("/{token}/file")
async def share_file(
    token: str, db: AsyncSession = Depends(get_db)
) -> FileResponse:
    link = await _active_link(db, token)
    image = await db.get(Image, link.image_id)
    if image is None:
        raise HTTPException(status_code=404, detail="Работа не найдена")
    path = storage.image_path(image.filename)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Файл не найден")
    return FileResponse(path, media_type=f"image/{image.format}")
