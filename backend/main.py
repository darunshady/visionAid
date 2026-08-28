"""
VisionAid FastAPI Backend — main entry point.
Loads all CV models at startup, registers all routers, configures CORS.
"""
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.detection import router as detection_router
from api.face import router as face_router
from api.voice import router as voice_router
from api.settings import router as settings_router
from api.websocket import router as ws_router

from vision.object_detector import get_object_detector
from vision.face_recognizer import get_face_recognizer
from vision.currency_detector import get_currency_detector
from services.llm_service import get_llm_service

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load all models at startup."""
    logger.info("=== VisionAid Backend Starting ===")

    # Object detector (YOLOv8)
    obj_det = get_object_detector()
    if obj_det.load():
        logger.info("✓ Object detector ready")
    else:
        logger.warning("✗ Object detector failed to load")

    # Face recognizer (dlib)
    face_rec = get_face_recognizer()
    if face_rec.load():
        logger.info("✓ Face recognizer ready")
    else:
        logger.warning("✗ Face recognizer failed to load")

    # Currency detector
    curr_det = get_currency_detector()
    if curr_det.load():
        logger.info("✓ Currency detector ready")
    else:
        logger.warning("✗ Currency detector failed to load")

    # LLM service (Gemini)
    from api.settings import _current_settings
    api_key = _current_settings.gemini_api_key or os.environ.get("GEMINI_API_KEY", "")
    if api_key:
        llm = get_llm_service()
        llm.configure(api_key)
        logger.info("✓ LLM service ready (Gemini)")
    else:
        logger.info("ℹ  LLM service: no GEMINI_API_KEY — deterministic fallback active")

    logger.info("=== VisionAid Backend Ready ===")
    yield
    logger.info("=== VisionAid Backend Shutting Down ===")


app = FastAPI(
    title="VisionAid API",
    description="Multimodal computer-vision assistant backend",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS — allow all local origins and network addresses
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(detection_router)
app.include_router(face_router)
app.include_router(voice_router)
app.include_router(settings_router)
app.include_router(ws_router)


@app.get("/")
async def root():
    return {"app": "VisionAid", "version": "1.0.0", "status": "running"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
