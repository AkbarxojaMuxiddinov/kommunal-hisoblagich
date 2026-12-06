from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..deps import DB, CurrentUser
from ..models import MeterType, Tariff
from ..schemas import Forecast, MonthStat
from .readings import readings_with_consumption, user_readings

router = APIRouter(prefix="/stats", tags=["stats"])

WARNING_PERCENT = 30


def monthly_totals(db: Session, user_id: int, meter_type: MeterType) -> dict[str, Decimal]:
    totals = {}
    for reading in readings_with_consumption(user_readings(db, user_id, meter_type)):
        if reading.consumption is None:
            continue
        month = reading.date.strftime("%Y-%m")
        totals[month] = totals.get(month, Decimal(0)) + reading.consumption
    return dict(sorted(totals.items()))


def tariff_price(db: Session, user_id: int, meter_type: MeterType) -> Decimal | None:
    return db.scalar(select(Tariff.price).where(Tariff.user_id == user_id, Tariff.type == meter_type))


def money(amount: Decimal) -> Decimal:
    return amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def average(numbers: list[Decimal]) -> Decimal:
    return sum(numbers) / len(numbers)


@router.get("/monthly", response_model=list[MonthStat])
def monthly_stats(
    user: CurrentUser,
    db: DB,
    type: MeterType,
    months: Annotated[int, Query(ge=1, le=60)] = 12,
):
    totals = monthly_totals(db, user.id, type)
    price = tariff_price(db, user.id, type)

    return [
        MonthStat(month=month, consumption=used, cost=None if price is None else money(used * price))
        for month, used in list(totals.items())[-months:]
    ]


@router.get("/forecast", response_model=Forecast)
def forecast(user: CurrentUser, db: DB, type: MeterType):
    usage = list(monthly_totals(db, user.id, type).values())
    if not usage:
        return Forecast()

    price = tariff_price(db, user.id, type)
    next_month = average(usage[-3:]).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    result = Forecast(
        next_consumption=next_month,
        next_cost=None if price is None else money(next_month * price),
    )

    earlier = usage[-4:-1]
    if earlier and average(earlier) > 0:
        change = (usage[-1] - average(earlier)) / average(earlier) * 100
        result.change_percent = int(change.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        result.warning = result.change_percent >= WARNING_PERCENT

    return result
