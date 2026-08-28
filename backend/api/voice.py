"""
Voice and natural-language query API routes.
Runs all CV pipelines (Objects, Faces, Currency) in parallel/sequence (<100ms)
and feeds verified spatial identity grounding into Gemini Multimodal Vision.
"""
import logging
from fastapi import APIRouter, HTTPException, Body

from models.schemas import QueryRequest, QueryResponse, DetectionMode
from vision.image_processor import base64_to_numpy, get_frame_dimensions
from vision.object_detector import get_object_detector
from vision.face_recognizer import get_face_recognizer
from vision.currency_detector import get_currency_detector
from models.schemas import DetectionResult
from services.llm_service import get_llm_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["voice"])


@router.post("/query", response_model=QueryResponse)
async def query(request: QueryRequest = Body(...)):
    """
    Main query endpoint: accepts a frame + natural language query,
    runs full CV pipeline (objects, faces, currency), and generates
    grounded multimodal natural language response.
    """
    try:
        frame = base64_to_numpy(request.image)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image: {e}")

    frame_w, frame_h = get_frame_dimensions(frame)
    objects, faces, currency = [], [], []
    conf = request.confidence_threshold or 0.25

    # 1. Detect Objects (YOLOv8)
    try:
        det = get_object_detector()
        if det.is_loaded:
            objects = det.detect(frame, confidence_threshold=conf)
    except Exception as e:
        logger.warning(f"Object detector error in query: {e}")

    # 2. Recognize Faces & Identify Persons (Darun, Akaash, Unknown)
    try:
        rec = get_face_recognizer()
        if rec.is_loaded:
            faces = rec.recognize(frame)
    except Exception as e:
        logger.warning(f"Face recognizer error in query: {e}")

    # 3. Detect Currency (INR & USD)
    try:
        curr = get_currency_detector()
        if curr.is_loaded:
            currency = curr.detect(frame)
    except Exception as e:
        logger.warning(f"Currency detector error in query: {e}")

    result = DetectionResult(
        mode=DetectionMode.ALL,
        objects=objects,
        faces=faces,
        currency=currency,
        frame_width=frame_w,
        frame_height=frame_h,
    )

    # 4. Generate Multimodal Vision Response with verified identities & image
    llm = get_llm_service()
    response_text, used_llm = llm.generate(request.query, result, frame=frame)

    return QueryResponse(
        query=request.query,
        detections=result,
        response_text=response_text,
        mode_used=DetectionMode.ALL,
        used_llm=used_llm,
    )


@router.post("/voice/transcribe")
async def transcribe(audio_data: dict = Body(...)):
    """
    Placeholder for server-side audio transcription.
    Frontend uses Web Speech API; this endpoint is for future Whisper integration.
    """
    return {"transcription": "", "message": "Use Web Speech API on the frontend for transcription."}
