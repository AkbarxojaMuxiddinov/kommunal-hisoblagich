from datetime import date, timedelta


def add(client, headers, value, day, meter_type="gas"):
    payload = {"type": meter_type, "value": value, "date": day}
    return client.post("/api/readings", json=payload, headers=headers)


def other_user_headers(client):
    client.post("/api/auth/register", json={"username": "vali", "password": "parol1234"})
    response = client.post("/api/auth/login", data={"username": "vali", "password": "parol1234"})
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_tariff_is_created_then_updated(client, auth_headers):
    client.put("/api/tariffs/gas", json={"price": 1000}, headers=auth_headers)
    client.put("/api/tariffs/gas", json={"price": 1500.5}, headers=auth_headers)

    response = client.get("/api/tariffs", headers=auth_headers)

    assert response.json() == [{"type": "gas", "price": 1500.5}]


def test_tariff_rejects_bad_input(client, auth_headers):
    assert client.put("/api/tariffs/gas", json={"price": 0}, headers=auth_headers).status_code == 422
    assert client.put("/api/tariffs/suv", json={"price": 10}, headers=auth_headers).status_code == 422


def test_tariffs_require_token(client):
    assert client.get("/api/tariffs").status_code == 401


def test_first_reading_has_no_consumption(client, auth_headers):
    response = add(client, auth_headers, 1000, "2026-10-01")

    assert response.status_code == 201
    assert response.json()["consumption"] is None
    assert response.json()["value"] == 1000
    assert response.json()["date"] == "2026-10-01"


def test_consumption_is_difference_from_previous(client, auth_headers):
    add(client, auth_headers, 1000, "2026-10-01")

    response = add(client, auth_headers, 1042.5, "2026-11-01")

    assert response.json()["consumption"] == 42.5


def test_list_is_newest_first_and_types_are_separate(client, auth_headers):
    add(client, auth_headers, 100, "2026-10-01")
    add(client, auth_headers, 5000, "2026-10-15", "electricity")
    add(client, auth_headers, 130, "2026-11-01")

    everything = client.get("/api/readings", headers=auth_headers).json()
    gas_only = client.get("/api/readings?type=gas", headers=auth_headers).json()

    assert [r["date"] for r in everything] == ["2026-11-01", "2026-10-15", "2026-10-01"]
    assert [r["consumption"] for r in gas_only] == [30, None]
    assert everything[1]["consumption"] is None


def test_reading_smaller_than_previous_is_rejected(client, auth_headers):
    add(client, auth_headers, 100, "2026-10-01")

    response = add(client, auth_headers, 90, "2026-11-01")

    assert response.status_code == 400
    assert "kichik" in response.json()["detail"]


def test_reading_bigger_than_next_is_rejected(client, auth_headers):
    add(client, auth_headers, 100, "2026-11-01")

    response = add(client, auth_headers, 150, "2026-10-01")

    assert response.status_code == 400
    assert "katta" in response.json()["detail"]


def test_one_reading_per_day(client, auth_headers):
    add(client, auth_headers, 100, "2026-10-01")

    assert add(client, auth_headers, 101, "2026-10-01").status_code == 409


def test_future_date_is_rejected(client, auth_headers):
    tomorrow = (date.today() + timedelta(days=1)).isoformat()

    assert add(client, auth_headers, 100, tomorrow).status_code == 400


def test_negative_value_is_rejected(client, auth_headers):
    assert add(client, auth_headers, -1, "2026-10-01").status_code == 422


def test_delete_own_reading(client, auth_headers):
    reading_id = add(client, auth_headers, 100, "2026-10-01").json()["id"]

    response = client.delete(f"/api/readings/{reading_id}", headers=auth_headers)

    assert response.status_code == 204
    assert client.get("/api/readings", headers=auth_headers).json() == []


def test_other_users_data_is_hidden(client, auth_headers):
    reading_id = add(client, auth_headers, 100, "2026-10-01").json()["id"]
    stranger = other_user_headers(client)

    assert client.get("/api/readings", headers=stranger).json() == []
    assert client.delete(f"/api/readings/{reading_id}", headers=stranger).status_code == 404
    assert add(client, stranger, 5, "2026-10-01").status_code == 201


def edit(client, headers, reading_id, value, day, meter_type="gas"):
    payload = {"type": meter_type, "value": value, "date": day}
    return client.put(f"/api/readings/{reading_id}", json=payload, headers=headers)


def test_edit_reading_recalculates_consumption(client, auth_headers):
    add(client, auth_headers, 100, "2026-10-01")
    second = add(client, auth_headers, 150, "2026-11-01").json()

    response = edit(client, auth_headers, second["id"], 170, "2026-11-02")

    assert response.status_code == 200
    assert response.json()["value"] == 170
    assert response.json()["date"] == "2026-11-02"
    assert response.json()["consumption"] == 70


def test_edit_keeps_own_date(client, auth_headers):
    reading = add(client, auth_headers, 100, "2026-10-01").json()

    assert edit(client, auth_headers, reading["id"], 105, "2026-10-01").status_code == 200


def test_edit_checks_neighbours(client, auth_headers):
    add(client, auth_headers, 100, "2026-09-01")
    middle = add(client, auth_headers, 150, "2026-10-01").json()
    add(client, auth_headers, 200, "2026-11-01")

    assert edit(client, auth_headers, middle["id"], 90, "2026-10-01").status_code == 400
    assert edit(client, auth_headers, middle["id"], 210, "2026-10-01").status_code == 400
    assert edit(client, auth_headers, middle["id"], 150, "2026-11-01").status_code == 409


def test_cannot_edit_someone_elses_reading(client, auth_headers):
    reading = add(client, auth_headers, 100, "2026-10-01").json()

    response = edit(client, other_user_headers(client), reading["id"], 120, "2026-10-01")

    assert response.status_code == 404
