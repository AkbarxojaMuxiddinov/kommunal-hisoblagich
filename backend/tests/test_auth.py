def test_register_creates_user(client):
    response = client.post("/api/auth/register", json={"username": "Vali", "password": "parol1234"})

    assert response.status_code == 201
    assert response.json()["username"] == "vali"
    assert "password" not in response.text


def test_register_rejects_taken_username(client):
    client.post("/api/auth/register", json={"username": "ali", "password": "parol1234"})

    response = client.post("/api/auth/register", json={"username": "ALI", "password": "boshqa1234"})

    assert response.status_code == 409


def test_register_validates_input(client):
    response = client.post("/api/auth/register", json={"username": "a", "password": "123"})

    assert response.status_code == 422


def test_login_returns_token(client):
    client.post("/api/auth/register", json={"username": "ali", "password": "parol1234"})

    response = client.post("/api/auth/login", data={"username": "ali", "password": "parol1234"})

    assert response.status_code == 200
    assert response.json()["token_type"] == "bearer"


def test_login_with_wrong_password(client):
    client.post("/api/auth/register", json={"username": "ali", "password": "parol1234"})

    response = client.post("/api/auth/login", data={"username": "ali", "password": "notogri123"})

    assert response.status_code == 401


def test_me_requires_token(client):
    assert client.get("/api/auth/me").status_code == 401


def test_me_with_bad_token(client):
    response = client.get("/api/auth/me", headers={"Authorization": "Bearer abc"})

    assert response.status_code == 401


def test_me_returns_current_user(client, auth_headers):
    response = client.get("/api/auth/me", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["username"] == "ali"
