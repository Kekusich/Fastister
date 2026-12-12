from io import BytesIO

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from PIL import Image as PILImage
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError

from ..config import settings
from ..database import get_db
from ..dependencies import get_current_user
from ..models import Image, ShareLink, User
from ..schemas import ImageListOut, ImageOut
from ..services import storage

router = APIRouter(prefix="/api/images", tags=["images"])


async def _owned_image(db: AsyncSession, user: User, image_id: int) -> Image:
    image = await db.get(Image, image_id)
    if image is None or image.user_id != user.id:
        raise HTTPException(status_code=404, detail="Работа не найдена")
    return image


@router.get("", response_model=ImageListOut)
async def list_images(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> list[ImageOut]:
    result = await db.execute(
        select(Image, ShareLink)
        .outerjoin(ShareLink, (ShareLink.image_id == Image.id) & ShareLink.revoked.is_(False))
        .where(Image.user_id == user.id)
        .order_by(Image.created_at.desc(), Image.id.desc())
    )
    out: list[ImageOut] = []
    for image, link in result.all():
        item = ImageOut.model_validate(image)
        item.share_url = f"/view.html?t={link.token}" if link else None
        out.append(item)
    return ImageListOut(items=out, limit=settings.max_images_per_user)


@router.post("", response_model=ImageOut, status_code=201)
async def upload_image(
    file: UploadFile = File(...),
    fmt: str = Form("png", alias="format"),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Image:
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Пустой файл")
    if len(data) > settings.upload_max_mb * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Файл слишком большой")

    fmt = fmt.lower().strip()
    if fmt not in settings.allowed_formats:
        raise HTTPException(status_code=400, detail="Поддерживаются форматы PNG и WebP")

    try:
        img = PILImage.open(BytesIO(data))
        img.load()
    except Exception:
        raise HTTPException(status_code=400, detail="Не удалось прочитать изображение")

    if img.width > settings.max_image_dim or img.height > settings.max_image_dim:
        raise HTTPException(
            status_code=400,
            detail=f"Максимальный размер изображения - {settings.max_image_dim}×{settings.max_image_dim} px",
        )

    count = await db.scalar(
        select(func.count()).select_from(Image).where(Image.user_id == user.id)
    )
    if (count or 0) >= settings.max_images_per_user:
        raise HTTPException(
            status_code=400,
            detail=f"Лимит альбома - {settings.max_images_per_user} изображений",
        )

    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGBA")
    buf = BytesIO()
    try:
        img.save(buf, format=fmt.upper())
    except Exception:
        raise HTTPException(status_code=400, detail="Неподдерживаемое изображение")
    payload = buf.getvalue()

    filename = storage.save_image(payload, fmt)
    image = Image(
        user_id=user.id,
        filename=filename,
        format=fmt,
        width=img.width,
        height=img.height,
        size_bytes=len(payload),
    )
    db.add(image)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        storage.delete_image(filename)
        raise HTTPException(status_code=500, detail="Не удалось сохранить работу")
    await db.refresh(image)
    return image


@router.get("/{image_id}/file")
async def get_image_file(
    image_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FileResponse:
    image = await _owned_image(db, user, image_id)
    path = storage.image_path(image.filename)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Файл не найден")
    return FileResponse(path, media_type=f"image/{image.format}")


@router.delete("/{image_id}", status_code=204)
async def delete_image(
    image_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    image = await _owned_image(db, user, image_id)
    filename = image.filename
    await db.delete(image)
    await db.commit()
    storage.delete_image(filename)


@router.post("/{image_id}/share")
async def create_share_link(
    image_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    from uuid import uuid4

    image = await _owned_image(db, user, image_id)
    link = await db.scalar(
        select(ShareLink).where(ShareLink.image_id == image.id, ShareLink.revoked.is_(False))
    )
    if link is None:
        link = ShareLink(image_id=image.id, token=uuid4().hex)
        db.add(link)
        await db.commit()
        await db.refresh(link)
    return {"token": link.token, "url": f"/view.html?t={link.token}"}


@router.delete("/{image_id}/share", status_code=204)
async def revoke_share_link(
    image_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    image = await _owned_image(db, user, image_id)
    result = await db.scalars(
        select(ShareLink).where(ShareLink.image_id == image.id, ShareLink.revoked.is_(False))
    )
    for link in result.all():
        link.revoked = True
    await db.commit()
