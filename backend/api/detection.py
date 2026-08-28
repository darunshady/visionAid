"""
Detection API routes for VisionAid.
All detection results originate from real CV model inference.
"""
import time
import logging
from fastapi import APIRouter, HTTPException, Body

from models.schemas import (
    DetectRequest, DetectionResult, DetectionMode
)
from vision.image_processor import base64_to_numpy, get_frame_dimensions
from vision.object_detector import get_object_detector
from vision.face_recognizer import get_face_recognizer
from vision.currency_detector import get_currency_detector

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/detect", tags=["detection"])


def _run_all_detections(
    frame,
    mode: DetectionMode,
    confidence_threshold: float,
) -> DetectionResult:
    """Run the appropriate CV pipeline(s) and return merged results."""
    t_start = time.perf_counter()
    frame_w, frame_h = get_frame_dimensions(frame)

    objects = []
    faces = []
    currency = []

    if mode in (DetectionMode.OBJECTS, DetectionMode.ALL, DetectionMode.AUTO):
        detector = get_object_detector()
        if detector.is_loaded:
            objects = detector.detect(frame, confidence_threshold=confidence_threshold)

    if mode in (DetectionMode.FACES, DetectionMode.ALL, DetectionMode.AUTO):
        recognizer = get_face_recognizer()
        if recognizer.is_loaded:
            faces = recognizer.recognize(frame)

    if mode in (DetectionMode.CURRENCY, DetectionMode.ALL, DetectionMode.AUTO):
        curr_detector = get_currency_detector()
        if curr_detector.is_loaded:
            currency = curr_detector.detect(frame)

    elapsed_ms = (time.perf_counter() - t_start) * 1000

    return DetectionResult(
        mode=mode,
        objects=objects,
        faces=faces,
        currency=currency,
        processing_time_ms=round(elapsed_ms, 1),
        frame_width=frame_w,
        frame_height=frame_h,
    )


@router.post("/objects", response_model=DetectionResult)
async def detect_objects(request: DetectRequest = Body(...)):
    """Run YOLO object detection on the provided frame."""
    try:
        frame = base64_to_numpy(request.image)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image: {e}")

    result = _run_all_detections(frame, DetectionMode.OBJECTS, request.confidence_threshold)
    return result


@router.post("/faces", response_model=DetectionResult)
async def detect_faces(request: DetectRequest = Body(...)):
    """Run face detection + recognition on the provided frame."""
    try:
        frame = base64_to_numpy(request.image)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image: {e}")

    result = _run_all_detections(frame, DetectionMode.FACES, request.confidence_threshold)
    return result


@router.post("/currency", response_model=DetectionResult)
async def detect_currency(request: DetectRequest = Body(...)):
    """Run currency detection on the provided frame."""
    try:
        frame = base64_to_numpy(request.image)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image: {e}")

    result = _run_all_detections(frame, DetectionMode.CURRENCY, request.confidence_threshold)
    return result


@router.post("/all", response_model=DetectionResult)
async def detect_all(request: DetectRequest = Body(...)):
    """Run all detection pipelines simultaneously."""
    try:
        frame = base64_to_numpy(request.image)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image: {e}")

    result = _run_all_detections(frame, DetectionMode.ALL, request.confidence_threshold)
    return result
