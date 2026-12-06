from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_serializer

from .models import MeterType


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=30, pattern=r"^[A-Za-z0-9_]+$")
    password: str = Field(min_length=8, max_length=72)


class UserOut(BaseModel):
    id: int
    username: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TariffIn(BaseModel):
    price: Decimal = Field(gt=0, max_digits=12, decimal_places=2)


class TariffOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    type: MeterType
    price: Decimal

    @field_serializer("price")
    def price_as_number(self, price: Decimal) -> float:
        return float(price)


class ReadingIn(BaseModel):
    type: MeterType
    value: Decimal = Field(ge=0, max_digits=12, decimal_places=3)
    date: date


class ReadingOut(BaseModel):
    id: int
    type: MeterType
    value: Decimal
    date: date
    consumption: Decimal | None = None

    @field_serializer("value", "consumption")
    def as_number(self, number: Decimal | None) -> float | None:
        return None if number is None else float(number)


class Forecast(BaseModel):
    next_consumption: Decimal | None = None
    next_cost: Decimal | None = None
    change_percent: int | None = None
    warning: bool = False

    @field_serializer("next_consumption", "next_cost")
    def as_number(self, number: Decimal | None) -> float | None:
        return None if number is None else float(number)


class MonthStat(BaseModel):
    month: str
    consumption: Decimal
    cost: Decimal | None

    @field_serializer("consumption", "cost")
    def as_number(self, number: Decimal | None) -> float | None:
        return None if number is None else float(number)
