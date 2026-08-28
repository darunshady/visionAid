"""
Image processing utilities for VisionAid.
Handles base64 ↔ NumPy conversions and pre-processing.
"""
import base64
import io
import logging
from typing import Tuple, Optional

import cv2
import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)


def base64_to_numpy(b64_string: str) -> np.ndarray:
    """Convert a base64-encoded image string to a BGR NumPy array (OpenCV format)."""
    # Strip data URL prefix if present
    if "," in b64_string:
        b64_string = b64_string.split(",", 1)[1]

    image_bytes = base64.b64decode(b64_string)
    pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    frame = np.array(pil_img)
    # PIL gives RGB, OpenCV expects BGR
    bgr_frame = cv2.cvtColor(frame, cv2.COLOR_RGB2BGR)
    return bgr_frame


def numpy_to_base64(frame: np.ndarray, quality: int = 85) -> str:
    """Convert a BGR NumPy array to a base64-encoded JPEG string."""
    _, buffer = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, quality])
    return base64.b64encode(buffer).decode("utf-8")


def bgr_to_rgb(frame: np.ndarray) -> np.ndarray:
    """Convert BGR to RGB."""
    return cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)


def resize_frame(
    frame: np.ndarray,
    max_width: int = 1280,
    max_height: int = 720,
) -> np.ndarray:
    """Resize a frame while maintaining aspect ratio if it exceeds max dimensions."""
    h, w = frame.shape[:2]
    if w <= max_width and h <= max_height:
        return frame

    scale = min(max_width / w, max_height / h)
    new_w = int(w * scale)
    new_h = int(h * scale)
    return cv2.resize(frame, (new_w, new_h), interpolation=cv2.INTER_AREA)


def get_frame_dimensions(frame: np.ndarray) -> Tuple[int, int]:
    """Return (width, height) of a frame."""
    h, w = frame.shape[:2]
    return w, h


def normalize_bbox(
    x1: int, y1: int, x2: int, y2: int, frame_w: int, frame_h: int
) -> Tuple[float, float, float, float]:
    """Normalize bounding box coordinates to [0, 1] range."""
    return (
        max(0.0, x1 / frame_w),
        max(0.0, y1 / frame_h),
        min(1.0, x2 / frame_w),
        min(1.0, y2 / frame_h),
    )


def crop_region(frame: np.ndarray, bbox: Tuple[int, int, int, int]) -> Optional[np.ndarray]:
    """Crop a region from the frame given (x1, y1, x2, y2) pixel coordinates."""
    x1, y1, x2, y2 = bbox
    h, w = frame.shape[:2]
    x1, y1 = max(0, x1), max(0, y1)
    x2, y2 = min(w, x2), min(h, y2)
    if x2 <= x1 or y2 <= y1:
        return None
    return frame[y1:y2, x1:x2]
