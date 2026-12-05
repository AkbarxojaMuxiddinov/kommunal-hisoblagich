from fastapi import APIRouter, HTTPException, UploadFile, status

from .. import scanner
from ..deps import CurrentUser

router = APIRouter(prefix="/readings", tags=["readings"])

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_SIZE = 5 * 1024 * 1024


@router.post("/scan")
async def scan_meter(photo: UploadFile, user: CurrentUser):
    if photo.content_type not in ALLOWED_TYPES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Faqat JPG, PNG yoki WEBP rasm yuboring")

    image = await photo.read()
    if len(image) > MAX_SIZE:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Rasm 5 MB dan katta bo'lmasin")

    try:
        value = scanner.read_meter(image, photo.content_type)
    except scanner.ScannerNotConfigured:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Rasmdan o'qish hali sozlanmagan")
    except scanner.ScannerFailed:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "AI javob bermadi, qaytadan urinib ko'ring")

    if value is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Rasmdagi sonni o'qib bo'lmadi, aniqroq suratga oling")

    return {"value": value}
