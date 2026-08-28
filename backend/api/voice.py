"""
Voice and natural-language query API routes.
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


def _infer_mode_from_query(query: str) -> DetectionMode:
    """
    Classify the user's natural-language query into a detection mode.
    Pure keyword-based routing — replaced by LLM intent classification in future.
    """
    q = query.lower()

    face_keywords = ["who", "person", "face", "recognize", "identify", "name"]
    currency_keywords = ["currency", "money", "cash", "dollar", "rupee", "note", "bill", "denomination", "worth", "much"]
    object_keywords = ["what", "object", "thing", "see", "around", "front", "detect"]
    count_keywords = ["how many", "count", "number"]

    if any(k in q for k in currency_keywords):
        return DetectionMode.CURRENCY
    if any(k in q for k in face_keywords):
        return DetectionMode.FACES
    if any(k in q for k in count_keywords):
        return DetectionMode.ALL
    if any(k in q for k in object_keywords):
        return DetectionMode.OBJECTS

    return DetectionMode.ALL


@router.post("/query", response_model=QueryResponse)
async def query(request: QueryRequest = Body(...)):
    """
    Main query endpoint: accepts a frame + natural language query,
    runs appropriate CV pipeline, generates natural language response.
    """
    try:
        frame = base64_to_numpy(request.image)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image: {e}")

    # Determine mode
    mode = request.mode if request.mode and request.mode != DetectionMode.AUTO else _infer_mode_from_query(request.query)

    frame_w, frame_h = get_frame_dimensions(frame)
    objects, faces, currency = [], [], []
    conf = request.confidence_threshold

    if mode in (DetectionMode.OBJECTS, DetectionMode.ALL):
        try:
            det = get_object_detector()
            if det.is_loaded:
                objects = det.detect(frame, confidence_threshold=conf)
        except Exception as e:
            logger.warning(f"Object detector error in query: {e}")

    if mode in (DetectionMode.FACES, DetectionMode.ALL):
        try:
            rec = get_face_recognizer()
            if rec.is_loaded:
                faces = rec.recognize(frame)
        except Exception as e:
            logger.warning(f"Face recognizer error in query: {e}")

    if mode in (DetectionMode.CURRENCY, DetectionMode.ALL):
        try:
            curr = get_currency_detector()
            if curr.is_loaded:
                currency = curr.detect(frame)
        except Exception as e:
            logger.warning(f"Currency detector error in query: {e}")

    result = DetectionResult(
        mode=mode,
        objects=objects,
        faces=faces,
        currency=currency,
        frame_width=frame_w,
        frame_height=frame_h,
    )

    llm = get_llm_service()
    response_text, used_llm = llm.generate(request.query, result)

    return QueryResponse(
        query=request.query,
        detections=result,
        response_text=response_text,
        mode_used=mode,
        used_llm=used_llm,
    )


@router.post("/voice/transcribe")
async def transcribe(audio_data: dict = Body(...)):
    """
    Placeholder for server-side audio transcription.
    Frontend uses Web Speech API; this endpoint is for future Whisper integration.
    """
    return {"transcription": "", "message": "Use Web Speech API on the frontend for transcription."}
