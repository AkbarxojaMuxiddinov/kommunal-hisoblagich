from fastapi import APIRouter
from sqlalchemy import select

from ..deps import DB, CurrentUser
from ..models import MeterType, Tariff
from ..schemas import TariffIn, TariffOut

router = APIRouter(prefix="/tariffs", tags=["tariffs"])


@router.get("", response_model=list[TariffOut])
def list_tariffs(user: CurrentUser, db: DB):
    return db.scalars(select(Tariff).where(Tariff.user_id == user.id).order_by(Tariff.type)).all()


@router.put("/{meter_type}", response_model=TariffOut)
def set_tariff(meter_type: MeterType, data: TariffIn, user: CurrentUser, db: DB):
    tariff = db.scalar(select(Tariff).where(Tariff.user_id == user.id, Tariff.type == meter_type))
    if tariff is None:
        tariff = Tariff(user_id=user.id, type=meter_type)
        db.add(tariff)
    tariff.price = data.price
    db.commit()
    return tariff
