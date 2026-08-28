"""
WebSocket real-time detection endpoint.
Clients stream base64 frames; server streams back detection JSON.
"""
import asyncio
import json
import logging
import time

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from models.schemas import DetectionMode
from vision.image_processor import base64_to_numpy, get_frame_dimensions
from vision.object_detector import get_object_detector
from vision.face_recognizer import get_face_recognizer
from vision.currency_detector import get_currency_detector

logger = logging.getLogger(__name__)
router = APIRouter(tags=["websocket"])


@router.websocket("/ws/detection")
async def detection_websocket(websocket: WebSocket):
    """
    WebSocket endpoint for real-time detection streaming.

    Client sends JSON: {"image": "<base64>", "mode": "all", "confidence": 0.4}
    Server responds JSON: detection results with bounding boxes.
    """
    await websocket.accept()
    logger.info("WebSocket: client connected.")

    obj_detector = get_object_detector()
    face_recognizer = get_face_recognizer()
    curr_detector = get_currency_detector()

    try:
        while True:
            try:
                raw = await asyncio.wait_for(websocket.receive_text(), timeout=30.0)
            except asyncio.TimeoutError:
                await websocket.send_text(json.dumps({"error": "timeout"}))
                continue

            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                await websocket.send_text(json.dumps({"error": "invalid JSON"}))
                continue

            image_b64 = data.get("image", "")
            mode_str = data.get("mode", "all")
            confidence = float(data.get("confidence", 0.4))

            if not image_b64:
                await websocket.send_text(json.dumps({"error": "no image provided"}))
                continue

            try:
                mode = DetectionMode(mode_str)
            except ValueError:
                mode = DetectionMode.ALL

            try:
                frame = base64_to_numpy(image_b64)
            except Exception as e:
                await websocket.send_text(json.dumps({"error": f"image decode error: {e}"}))
                continue

            t_start = time.perf_counter()
            frame_w, frame_h = get_frame_dimensions(frame)

            objects_raw, faces_raw, currency_raw = [], [], []

            if mode in (DetectionMode.OBJECTS, DetectionMode.ALL, DetectionMode.AUTO):
                if obj_detector.is_loaded:
                    detections = obj_detector.detect(frame, confidence_threshold=confidence)
                    objects_raw = [
                        {
                            "label": d.label,
                            "confidence": d.confidence,
                            "bbox": {"x1": d.bbox.x1, "y1": d.bbox.y1, "x2": d.bbox.x2, "y2": d.bbox.y2},
                            "class_id": d.class_id,
                        }
                        for d in detections
                    ]

            if mode in (DetectionMode.FACES, DetectionMode.ALL, DetectionMode.AUTO):
                if face_recognizer.is_loaded:
                    faces = face_recognizer.recognize(frame)
                    faces_raw = [
                        {
                            "name": f.name,
                            "confidence": f.confidence,
                            "is_known": f.is_known,
                            "bbox": {"x1": f.bbox.x1, "y1": f.bbox.y1, "x2": f.bbox.x2, "y2": f.bbox.y2},
                        }
                        for f in faces
                    ]

            if mode in (DetectionMode.CURRENCY, DetectionMode.ALL, DetectionMode.AUTO):
                if curr_detector.is_loaded:
                    currencies = curr_detector.detect(frame)
                    currency_raw = [
                        {
                            "denomination": c.denomination,
                            "currency_code": c.currency_code,
                            "currency_symbol": c.currency_symbol,
                            "confidence": c.confidence,
                            "raw_label": c.raw_label,
                            "bbox": {"x1": c.bbox.x1, "y1": c.bbox.y1, "x2": c.bbox.x2, "y2": c.bbox.y2}
                            if c.bbox else None,
                        }
                        for c in currencies
                    ]

            elapsed_ms = round((time.perf_counter() - t_start) * 1000, 1)

            response = {
                "mode": mode.value,
                "objects": objects_raw,
                "faces": faces_raw,
                "currency": currency_raw,
                "processing_time_ms": elapsed_ms,
                "frame_width": frame_w,
                "frame_height": frame_h,
            }

            await websocket.send_text(json.dumps(response))

    except WebSocketDisconnect:
        logger.info("WebSocket: client disconnected.")
    except Exception as e:
        logger.error(f"WebSocket: unexpected error — {e}")
        try:
            await websocket.close()
        except Exception:
            pass
