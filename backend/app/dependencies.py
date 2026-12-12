from fastapi import Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from .database import get_db
from .models import User
from .security import verify_password


async def get_current_user(
    request: Request, db: AsyncSession = Depends(get_db)
) -> User:
    user_id = request.session.get("user_id")
    if not user_id:
        raise HTTPException(status_code=401, detail="Требуется авторизация")
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="Требуется авторизация")
    return user


async def authenticate(db: AsyncSession, email: str, password: str) -> User | None:
    from sqlalchemy import select

    user = await db.scalar(select(User).where(User.email == email.lower()))
    if user is None or not verify_password(user.password_hash, password):
        return None
    return user
