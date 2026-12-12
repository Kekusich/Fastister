from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

Gender = Literal["male", "female"]


# ---------- Аутентификация ----------

class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=64)
    nickname: str = Field(min_length=2, max_length=64)
    birth_date: date
    gender: Gender

    @field_validator("birth_date")
    @classmethod
    def validate_birth_date(cls, v: date) -> date:
        if v > date.today():
            raise ValueError("Укажите корректную дату рождения")
        if v < date(1900, 1, 1):
            raise ValueError("Укажите корректную дату рождения")
        return v


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=64)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    nickname: str
    birth_date: date
    gender: Gender
    created_at: datetime


# ---------- Альбом ----------

class ImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    format: str
    width: int
    height: int
    size_bytes: int
    created_at: datetime
    share_url: str | None = None


class ImageListOut(BaseModel):
    items: list[ImageOut]
    limit: int


# ---------- Поддержка ----------

class TicketIn(BaseModel):
    email: EmailStr
    subject: str = Field(min_length=5, max_length=200)
    body: str = Field(min_length=10, max_length=5000)
