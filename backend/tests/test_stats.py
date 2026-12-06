from .test_readings import add


def stats(client, headers, query="type=gas"):
    return client.get(f"/api/stats/monthly?{query}", headers=headers)


def test_monthly_totals_and_cost(client, auth_headers):
    client.put("/api/tariffs/gas", json={"price": 1000}, headers=auth_headers)
    add(client, auth_headers, 100, "2026-09-01")
    add(client, auth_headers, 130, "2026-10-01")
    add(client, auth_headers, 142.5, "2026-10-20")
    add(client, auth_headers, 200, "2026-11-01")

    response = stats(client, auth_headers)

    assert response.json() == [
        {"month": "2026-10", "consumption": 42.5, "cost": 42500},
        {"month": "2026-11", "consumption": 57.5, "cost": 57500},
    ]


def test_cost_is_empty_without_tariff(client, auth_headers):
    add(client, auth_headers, 100, "2026-09-01")
    add(client, auth_headers, 130, "2026-10-01")

    assert stats(client, auth_headers).json()[0]["cost"] is None


def test_months_limit_keeps_the_latest(client, auth_headers):
    for month, value in enumerate([10, 20, 30, 40], start=6):
        add(client, auth_headers, value, f"2026-{month:02d}-01")

    response = stats(client, auth_headers, "type=gas&months=2")

    assert [row["month"] for row in response.json()] == ["2026-08", "2026-09"]


def test_types_do_not_mix(client, auth_headers):
    add(client, auth_headers, 100, "2026-09-01")
    add(client, auth_headers, 130, "2026-10-01")

    assert stats(client, auth_headers, "type=electricity").json() == []


def test_type_is_required_and_months_is_bounded(client, auth_headers):
    assert stats(client, auth_headers, "months=3").status_code == 422
    assert stats(client, auth_headers, "type=gas&months=0").status_code == 422


def test_stats_require_token(client):
    assert client.get("/api/stats/monthly?type=gas").status_code == 401


def forecast(client, headers, meter_type="gas"):
    return client.get(f"/api/stats/forecast?type={meter_type}", headers=headers).json()


def test_forecast_is_empty_without_data(client, auth_headers):
    add(client, auth_headers, 100, "2026-09-01")

    assert forecast(client, auth_headers) == {
        "next_consumption": None,
        "next_cost": None,
        "change_percent": None,
        "warning": False,
    }


def test_forecast_uses_last_three_months(client, auth_headers):
    client.put("/api/tariffs/gas", json={"price": 1000}, headers=auth_headers)
    for day, value in [("06-01", 0), ("07-01", 100), ("08-01", 200), ("09-01", 300), ("10-01", 430)]:
        add(client, auth_headers, value, f"2026-{day}")

    result = forecast(client, auth_headers)

    assert result["next_consumption"] == 110
    assert result["next_cost"] == 110000
    assert result["change_percent"] == 30
    assert result["warning"] is True


def test_normal_month_has_no_warning(client, auth_headers):
    for day, value in [("07-01", 0), ("08-01", 100), ("09-01", 200), ("10-01", 310)]:
        add(client, auth_headers, value, f"2026-{day}")

    result = forecast(client, auth_headers)

    assert result["change_percent"] == 10
    assert result["warning"] is False
    assert result["next_cost"] is None
