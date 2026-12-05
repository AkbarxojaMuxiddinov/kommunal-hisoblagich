import base64
import re

import httpx

from .config import settings

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

PROMPT = (
    "This is a photo of a utility meter (gas or electricity). "
    "Read the number shown on the counter wheels or display. "
    "Red digits or digits after a separator are the fractional part. "
    "Answer with only the number, using a dot as the decimal separator. "
    "If you cannot read it, answer NONE."
)


class ScannerNotConfigured(Exception):
    pass


class ScannerFailed(Exception):
    pass


def parse_number(text: str) -> float | None:
    match = re.search(r"\d+(?:[.,]\d+)?", text.replace(" ", ""))
    if not match:
        return None
    return float(match.group().replace(",", "."))


def read_meter(image: bytes, mime_type: str) -> float | None:
    if not settings.gemini_api_key:
        raise ScannerNotConfigured

    payload = {
        "contents": [
            {
                "parts": [
                    {"text": PROMPT},
                    {"inline_data": {"mime_type": mime_type, "data": base64.b64encode(image).decode()}},
                ]
            }
        ],
        "generationConfig": {"temperature": 0},
    }

    try:
        response = httpx.post(
            GEMINI_URL.format(model=settings.gemini_model),
            params={"key": settings.gemini_api_key},
            json=payload,
            timeout=30,
        )
        response.raise_for_status()
        text = response.json()["candidates"][0]["content"]["parts"][0]["text"]
    except (httpx.HTTPError, KeyError, IndexError, ValueError) as error:
        raise ScannerFailed from error

    return parse_number(text)
