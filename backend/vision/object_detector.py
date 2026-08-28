"""
Object Detection module for VisionAid using YOLOv8.
High-accuracy object detection tuned for assistive technology.
Accurately detects everyday items including books, notebooks, laptops, bottles, phones, chairs, and people.
"""
import logging
from typing import List, Optional, Tuple

import numpy as np

from models.schemas import BoundingBox, ObjectDetection
from vision.image_processor import get_frame_dimensions, resize_frame

logger = logging.getLogger(__name__)

# User-friendly label mappings for common objects
LABEL_MAPPINGS = {
    "book": "Notebook / Book",
    "cell phone": "Smartphone",
    "bottle": "Water Bottle",
    "handbag": "Bag",
    "cup": "Cup / Mug",
    "mouse": "Computer Mouse",
    "remote": "Remote Control",
    "laptop": "Laptop",
    "chair": "Chair",
    "person": "Person",
    "backpack": "Backpack",
    "keyboard": "Keyboard",
    "scissors": "Scissors",
    "clock": "Clock / Watch",
}


class ObjectDetector:
    """
    Object detection using YOLOv8 with optimized sensitivity for assistive tasks.
    """

    def __init__(self, model_name: str = "yolov8s.pt", default_threshold: float = 0.25):
        self.model_name = model_name
        self.confidence_threshold = default_threshold
        self._model = None
        self._loaded = False

    def load(self) -> bool:
        """Load the YOLOv8 model (attempts yolov8s for high accuracy, falls back to yolov8n)."""
        try:
            from ultralytics import YOLO

            # Try small model first for enhanced accuracy
            try:
                self._model = YOLO(self.model_name)
                logger.info(f"ObjectDetector: loaded '{self.model_name}'.")
            except Exception as e:
                logger.warning(f"Could not load '{self.model_name}' ({e}), falling back to 'yolov8n.pt'...")
                self.model_name = "yolov8n.pt"
                self._model = YOLO("yolov8n.pt")
                logger.info("ObjectDetector: YOLOv8n loaded successfully.")

            self._loaded = True
            return True
        except ImportError:
            logger.warning("ObjectDetector: ultralytics not installed. Run: pip install ultralytics")
            self._loaded = False
            return False
        except Exception as e:
            logger.error(f"ObjectDetector: failed to load model — {e}")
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
        Maps bounding box coordinates accurately back to original input frame dimensions.
        """
        if not self._loaded or self._model is None:
            logger.warning("ObjectDetector: model not loaded.")
            return []

        threshold = confidence_threshold if confidence_threshold is not None else self.confidence_threshold

        try:
            orig_h, orig_w = frame.shape[:2]

            # YOLO inference with 960/1280 resolution for fine-grained handheld detection
            resized = resize_frame(frame, max_width=1280, max_height=720)
            res_h, res_w = resized.shape[:2]
            scale_x = orig_w / float(res_w) if res_w > 0 else 1.0
            scale_y = orig_h / float(res_h) if res_h > 0 else 1.0

            results = self._model.predict(
                resized,
                conf=threshold,
                verbose=False,
                iou=0.45,
                imgsz=640,
            )

            detections: List[ObjectDetection] = []
            if not results or results[0].boxes is None:
                return detections

            boxes = results[0].boxes
            raw_names = results[0].names  # {class_id: label}

            for box in boxes:
                cls_id = int(box.cls[0])
                conf = float(box.conf[0])
                raw_label = raw_names.get(cls_id, f"item_{cls_id}").lower()
                display_label = LABEL_MAPPINGS.get(raw_label, raw_label.title())

                xyxy = box.xyxy[0].cpu().numpy()
                x1 = float(xyxy[0]) * scale_x
                y1 = float(xyxy[1]) * scale_y
                x2 = float(xyxy[2]) * scale_x
                y2 = float(xyxy[3]) * scale_y

                detections.append(
                    ObjectDetection(
                        label=display_label,
                        confidence=round(conf, 3),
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
