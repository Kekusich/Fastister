from io import BytesIO

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from PIL import Image as PILImage
from pydantic import EmailStr
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_db
from ..models import Ticket
from ..services import storage

router = APIRouter(prefix="/api/support", tags=["support"])

MAX_ATTACHMENT_MB = 10
TICKET_TYPES = {"bug", "suggestion", "question"}


@router.post("/tickets", status_code=201)
async def create_ticket(
    email: EmailStr = Form(...),
    subject: str = Form(...),
    body: str = Form(...),
    type: str = Form("bug"),
    file: UploadFile | None = File(None),
    db: AsyncSession = Depends(get_db),
) -> dict:
    subject = subject.strip()
    body = body.strip()
    if not 5 <= len(subject) <= 200:
        raise HTTPException(status_code=400, detail="Тема: от 5 до 200 символов")
    if not 10 <= len(body) <= 5000:
        raise HTTPException(status_code=400, detail="Описание: от 10 до 5000 символов")
    if type not in TICKET_TYPES:
        raise HTTPException(status_code=400, detail="Неизвестный тип обращения")

    attachment = None
    if file is not None and file.filename:
        data = await file.read()
        if data:
            if len(data) > MAX_ATTACHMENT_MB * 1024 * 1024:
                raise HTTPException(
                    status_code=413, detail=f"Скриншот больше {MAX_ATTACHMENT_MB} МБ"
                )
            try:
                img = PILImage.open(BytesIO(data))
                img.load()
            except Exception:
                raise HTTPException(status_code=400, detail="Скриншот не похож на изображение")

            if img.mode not in ("RGB", "RGBA"):
                img = img.convert("RGBA")
            buf = BytesIO()
            try:
                img.save(buf, format="PNG")
            except Exception:
                raise HTTPException(status_code=400, detail="Не удалось обработать скриншот")
            attachment = storage.save_ticket_attachment(buf.getvalue())

    ticket = Ticket(
        email=email.lower(), subject=subject, body=body, type=type, attachment=attachment
    )
    db.add(ticket)
    await db.commit()
    return {"ok": True, "message": "Обращение отправлено. Ответ придет на указанную электронную почту."}
