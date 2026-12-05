from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import select

from ..deps import DB, CurrentUser
from ..models import MeterType, Tariff
from ..schemas import MonthStat
from .readings import readings_with_consumption, user_readings

router = APIRouter(prefix="/stats", tags=["stats"])


@router.get("/monthly", response_model=list[MonthStat])
def monthly_stats(
    user: CurrentUser,
    db: DB,
    type: MeterType,
    months: Annotated[int, Query(ge=1, le=60)] = 12,
):
    totals = {}
    for reading in readings_with_consumption(user_readings(db, user.id, type)):
        if reading.consumption is None:
            continue
        month = reading.date.strftime("%Y-%m")
        totals[month] = totals.get(month, Decimal(0)) + reading.consumption

    price = db.scalar(select(Tariff.price).where(Tariff.user_id == user.id, Tariff.type == type))

    result = []
    for month in sorted(totals)[-months:]:
        cost = None
        if price is not None:
            cost = (totals[month] * price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        result.append(MonthStat(month=month, consumption=totals[month], cost=cost))
    return result
