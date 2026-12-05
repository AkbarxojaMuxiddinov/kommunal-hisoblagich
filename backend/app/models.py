import enum
from datetime import date
from decimal import Decimal

from sqlalchemy import Date, Enum, ForeignKey, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class MeterType(str, enum.Enum):
    gas = "gas"
    electricity = "electricity"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(30), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(100))

    tariffs: Mapped[list["Tariff"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    readings: Mapped[list["Reading"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class Tariff(Base):
    __tablename__ = "tariffs"
    __table_args__ = (UniqueConstraint("user_id", "type"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    type: Mapped[MeterType] = mapped_column(Enum(MeterType, native_enum=False, length=20))
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2))

    user: Mapped[User] = relationship(back_populates="tariffs")


class Reading(Base):
    __tablename__ = "readings"
    __table_args__ = (UniqueConstraint("user_id", "type", "date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    type: Mapped[MeterType] = mapped_column(Enum(MeterType, native_enum=False, length=20))
    value: Mapped[Decimal] = mapped_column(Numeric(12, 3))
    date: Mapped[date] = mapped_column(Date)

    user: Mapped[User] = relationship(back_populates="readings")
