"""
Settings and health API routes.
"""
import json
import logging
from pathlib import Path
from fastapi import APIRouter, Body

from models.schemas import AppSettings, HealthResponse
from vision.object_detector import get_object_detector
from vision.face_recognizer import get_face_recognizer
from vision.currency_detector import get_currency_detector
from services.llm_service import get_llm_service

logger = logging.getLogger(__name__)
router = APIRouter(tags=["settings"])

SETTINGS_PATH = Path(__file__).parent.parent / "data" / "settings.json"
_current_settings = AppSettings()


def _load_settings():
    global _current_settings
    if SETTINGS_PATH.exists():
        try:
            with open(SETTINGS_PATH) as f:
                data = json.load(f)
            _current_settings = AppSettings(**data)
        except Exception as e:
            logger.warning(f"Settings load error: {e}")


def _save_settings(settings: AppSettings):
    global _current_settings
    _current_settings = settings
    SETTINGS_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(SETTINGS_PATH, "w") as f:
        json.dump(settings.model_dump(), f, indent=2)


_load_settings()


@router.get("/api/health", response_model=HealthResponse)
async def health():
    """Health check — reports loaded model status."""
    obj_det = get_object_detector()
    face_rec = get_face_recognizer()
    curr_det = get_currency_detector()
    llm = get_llm_service()

    return HealthResponse(
        status="ok",
        models_loaded={
            "object_detector": obj_det.is_loaded,
            "face_recognizer": face_rec.is_loaded,
            "currency_detector": curr_det.is_loaded,
            "llm": llm.is_available,
        },
    )


@router.get("/api/settings", response_model=AppSettings)
async def get_settings():
    return _current_settings


@router.post("/api/settings", response_model=AppSettings)
async def update_settings(settings: AppSettings = Body(...)):
    # If Gemini key changed, reconfigure LLM
    if settings.gemini_api_key and settings.gemini_api_key != _current_settings.gemini_api_key:
        llm = get_llm_service()
        llm.configure(settings.gemini_api_key)
    _save_settings(settings)
    return _current_settings
