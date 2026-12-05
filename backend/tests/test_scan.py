import pytest

from app import scanner
from app.scanner import parse_number

PHOTO = ("meter.jpg", b"fake-image-bytes", "image/jpeg")


def fake_reader(result):
    def read(image, mime_type):
        if isinstance(result, type) and issubclass(result, Exception):
            raise result
        return result

    return read


def scan(client, headers, photo=PHOTO):
    return client.post("/api/readings/scan", files={"photo": photo}, headers=headers)


def test_scan_returns_value(client, auth_headers, monkeypatch):
    monkeypatch.setattr(scanner, "read_meter", fake_reader(1250.75))
    response = scan(client, auth_headers)
    assert response.status_code == 200
    assert response.json() == {"value": 1250.75}


def test_scan_requires_login(client):
    assert scan(client, {}).status_code == 401


def test_scan_rejects_non_image(client, auth_headers):
    response = scan(client, auth_headers, ("notes.txt", b"hello", "text/plain"))
    assert response.status_code == 400


def test_scan_rejects_big_file(client, auth_headers):
    big = ("meter.jpg", b"0" * (5 * 1024 * 1024 + 1), "image/jpeg")
    assert scan(client, auth_headers, big).status_code == 400


def test_scan_without_key(client, auth_headers, monkeypatch):
    monkeypatch.setattr(scanner, "read_meter", fake_reader(scanner.ScannerNotConfigured))
    assert scan(client, auth_headers).status_code == 503


def test_scan_when_ai_fails(client, auth_headers, monkeypatch):
    monkeypatch.setattr(scanner, "read_meter", fake_reader(scanner.ScannerFailed))
    assert scan(client, auth_headers).status_code == 502


def test_scan_unreadable_photo(client, auth_headers, monkeypatch):
    monkeypatch.setattr(scanner, "read_meter", fake_reader(None))
    assert scan(client, auth_headers).status_code == 422


@pytest.mark.parametrize(
    ("text", "expected"),
    [("1250.75", 1250.75), ("01250,7\n", 1250.7), ("Reading: 3 456", 3456.0), ("NONE", None)],
)
def test_parse_number(text, expected):
    assert parse_number(text) == expected
