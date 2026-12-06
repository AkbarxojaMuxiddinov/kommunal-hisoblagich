from datetime import date

from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..deps import DB, CurrentUser
from ..models import MeterType, Reading
from ..schemas import ReadingIn, ReadingOut

router = APIRouter(prefix="/readings", tags=["readings"])


def readings_with_consumption(readings: list[Reading]) -> list[ReadingOut]:
    result = []
    last_value_by_type = {}
    for reading in sorted(readings, key=lambda r: (r.type.value, r.date)):
        previous = last_value_by_type.get(reading.type)
        result.append(
            ReadingOut(
                id=reading.id,
                type=reading.type,
                value=reading.value,
                date=reading.date,
                consumption=None if previous is None else reading.value - previous,
            )
        )
        last_value_by_type[reading.type] = reading.value
    return result


def user_readings(db: Session, user_id: int, meter_type: MeterType | None = None) -> list[Reading]:
    query = select(Reading).where(Reading.user_id == user_id)
    if meter_type is not None:
        query = query.where(Reading.type == meter_type)
    return list(db.scalars(query))


def check_reading(db: Session, user_id: int, data: ReadingIn, skip_id: int | None = None) -> None:
    if data.date > date.today():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Kelajakdagi sana bo'lishi mumkin emas")

    same_type = select(Reading).where(Reading.user_id == user_id, Reading.type == data.type)
    if skip_id is not None:
        same_type = same_type.where(Reading.id != skip_id)

    if db.scalar(same_type.where(Reading.date == data.date)):
        raise HTTPException(status.HTTP_409_CONFLICT, detail="Bu sanaga ko'rsatkich allaqachon kiritilgan")

    before = db.scalar(same_type.where(Reading.date < data.date).order_by(Reading.date.desc()).limit(1))
    if before and data.value < before.value:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail=f"Ko'rsatkich {before.date} dagi {before.value:g} dan kichik bo'lmasin",
        )

    after = db.scalar(same_type.where(Reading.date > data.date).order_by(Reading.date).limit(1))
    if after and data.value > after.value:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail=f"Ko'rsatkich {after.date} dagi {after.value:g} dan katta bo'lmasin",
        )


@router.get("", response_model=list[ReadingOut])
def list_readings(user: CurrentUser, db: DB, type: MeterType | None = None):
    readings = readings_with_consumption(user_readings(db, user.id, type))
    return sorted(readings, key=lambda r: r.date, reverse=True)


def find_own_reading(db: Session, user_id: int, reading_id: int) -> Reading:
    reading = db.get(Reading, reading_id)
    if reading is None or reading.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Ko'rsatkich topilmadi")
    return reading


def reading_out(db: Session, reading: Reading) -> ReadingOut:
    all_of_type = readings_with_consumption(user_readings(db, reading.user_id, reading.type))
    return next(r for r in all_of_type if r.id == reading.id)


@router.post("", response_model=ReadingOut, status_code=status.HTTP_201_CREATED)
def add_reading(data: ReadingIn, user: CurrentUser, db: DB):
    check_reading(db, user.id, data)
    reading = Reading(user_id=user.id, type=data.type, value=data.value, date=data.date)
    db.add(reading)
    db.commit()
    return reading_out(db, reading)


@router.put("/{reading_id}", response_model=ReadingOut)
def edit_reading(reading_id: int, data: ReadingIn, user: CurrentUser, db: DB):
    reading = find_own_reading(db, user.id, reading_id)
    check_reading(db, user.id, data, skip_id=reading.id)
    reading.type = data.type
    reading.value = data.value
    reading.date = data.date
    db.commit()
    return reading_out(db, reading)


@router.delete("/{reading_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_reading(reading_id: int, user: CurrentUser, db: DB):
    reading = find_own_reading(db, user.id, reading_id)
    db.delete(reading)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
