"""
Object Detection module for VisionAid.
Uses YOLOv8n pretrained on COCO — real inference, no mocking.
The detector is isolated behind a clean interface so the model can be replaced.
"""
import logging
import time
from pathlib import Path
from typing import List, Optional

import numpy as np

from models.schemas import BoundingBox, ObjectDetection
from vision.image_processor import resize_frame, get_frame_dimensions

logger = logging.getLogger(__name__)


class ObjectDetector:
    """
    Real-time object detection using YOLOv8n (COCO-pretrained).
    Model is downloaded automatically on first use by ultralytics.
    """

    MODEL_NAME = "yolov8n.pt"

    def __init__(self, confidence_threshold: float = 0.4):
        self.confidence_threshold = confidence_threshold
        self._model = None
        self._loaded = False

    def load(self) -> bool:
        """Load the YOLOv8 model. Called once at startup."""
        try:
            from ultralytics import YOLO
            self._model = YOLO(self.MODEL_NAME)
            # Warm-up pass
            dummy = np.zeros((480, 640, 3), dtype=np.uint8)
            self._model.predict(dummy, verbose=False)
            self._loaded = True
            logger.info("ObjectDetector: YOLOv8n loaded successfully.")
            return True
        except Exception as e:
            logger.error(f"ObjectDetector: Failed to load model — {e}")
            self._loaded = False
            return False

    @property
    def is_loaded(self) -> bool:
        return self._loaded

    def detect(
        self,
        frame: np.ndarray,
        confidence_threshold: Optional[float] = None,
    ) -> List[ObjectDetection]:
        """
        Run YOLOv8 inference on a BGR NumPy frame.
        Returns a list of ObjectDetection results with real bounding boxes.
        """
        if not self._loaded or self._model is None:
            logger.warning("ObjectDetector: model not loaded.")
            return []

        threshold = confidence_threshold if confidence_threshold is not None else self.confidence_threshold

        try:
            orig_h, orig_w = frame.shape[:2]
            # YOLOv8 inference
            resized = resize_frame(frame, max_width=1280, max_height=720)
            res_h, res_w = resized.shape[:2]
            scale_x = orig_w / float(res_w) if res_w > 0 else 1.0
            scale_y = orig_h / float(res_h) if res_h > 0 else 1.0

            results = self._model.predict(
                resized,
                conf=threshold,
                verbose=False,
                iou=0.45,
            )

            detections: List[ObjectDetection] = []
            if not results or results[0].boxes is None:
                return detections

            boxes = results[0].boxes
            names = results[0].names  # {class_id: label}

            for box in boxes:
                cls_id = int(box.cls[0])
                conf = float(box.conf[0])
                xyxy = box.xyxy[0].cpu().numpy()
                x1 = float(xyxy[0]) * scale_x
                y1 = float(xyxy[1]) * scale_y
                x2 = float(xyxy[2]) * scale_x
                y2 = float(xyxy[3]) * scale_y

                detections.append(
                    ObjectDetection(
                        label=names[cls_id],
                        confidence=round(conf, 4),
                        bbox=BoundingBox(x1=x1, y1=y1, x2=x2, y2=y2),
                        class_id=cls_id,
                    )
                )

            logger.debug(f"ObjectDetector: detected {len(detections)} objects.")
            return detections

        except Exception as e:
            logger.error(f"ObjectDetector: inference error — {e}")
            return []


# Module-level singleton
_detector: Optional[ObjectDetector] = None


def get_object_detector() -> ObjectDetector:
    global _detector
    if _detector is None:
        _detector = ObjectDetector()
    return _detector
