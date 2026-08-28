"""
Face Detection module for VisionAid.
Uses the face_recognition library (dlib HOG + CNN) for robust multi-face detection.
Isolated interface allows future replacement with alternative detectors.
Gracefully handles missing dlib/face_recognition — backend starts cleanly.
"""
import logging
from typing import List, Optional, Tuple

import numpy as np

from models.schemas import BoundingBox
from vision.image_processor import bgr_to_rgb, resize_frame

logger = logging.getLogger(__name__)

# Type alias: (top, right, bottom, left) face location tuple
FaceLocation = Tuple[int, int, int, int]


class FaceDetector:
    """
    Real face detection using dlib-backed face_recognition library.
    Supports HOG (fast) and CNN (accurate) models.
    """

    def __init__(self, model: str = "hog", upsample: int = 1):
        """
        Args:
            model: "hog" for speed, "cnn" for accuracy.
            upsample: Number of times to upsample the image for detecting smaller faces.
        """
        self.model = model
        self.upsample = upsample
        self._loaded = False
        self._fr = None

    def load(self) -> bool:
        """Import face_recognition (loads dlib models on first import)."""
        try:
            import face_recognition
            self._fr = face_recognition
            # Quick smoke test
            dummy = np.zeros((100, 100, 3), dtype=np.uint8)
            self._fr.face_locations(dummy, model=self.model)
            self._loaded = True
            logger.info(f"FaceDetector: loaded with model='{self.model}'.")
            return True
        except ImportError:
            logger.warning("FaceDetector: face_recognition not installed. "
                           "Run: pip install face-recognition")
            self._loaded = False
            return False
        except Exception as e:
            logger.error(f"FaceDetector: failed to load — {e}")
            self._loaded = False
            return False

    @property
    def is_loaded(self) -> bool:
        return self._loaded

    def detect(self, frame: np.ndarray) -> List[BoundingBox]:
        """
        Detect faces in a BGR NumPy frame.
        Returns bounding boxes in pixel coordinates.
        """
        if not self._loaded or self._fr is None:
            logger.warning("FaceDetector: not loaded.")
            return []

        try:
            frame = resize_frame(frame, max_width=1280, max_height=720)
            rgb_frame = bgr_to_rgb(frame)

            locations: List[FaceLocation] = self._fr.face_locations(
                rgb_frame, number_of_times_to_upsample=self.upsample, model=self.model
            )

            bboxes = []
            for top, right, bottom, left in locations:
                bboxes.append(BoundingBox(x1=float(left), y1=float(top), x2=float(right), y2=float(bottom)))

            logger.debug(f"FaceDetector: found {len(bboxes)} faces.")
            return bboxes

        except Exception as e:
            logger.error(f"FaceDetector: detection error — {e}")
            return []

    def get_face_encodings(
        self, frame: np.ndarray, locations: Optional[List[FaceLocation]] = None
    ) -> List[np.ndarray]:
        """
        Compute 128-dimensional face encodings for all faces in the frame.
        Optionally pass known face locations to avoid re-detection.
        """
        if not self._loaded or self._fr is None:
            return []

        try:
            rgb_frame = bgr_to_rgb(frame)
            raw_locs = locations
            if raw_locs is None:
                raw_locs = self._fr.face_locations(rgb_frame, model=self.model)

            encodings = self._fr.face_encodings(rgb_frame, raw_locs)
            return encodings
        except Exception as e:
            logger.error(f"FaceDetector: encoding error — {e}")
            return []

    def face_locations_raw(self, frame: np.ndarray) -> List[FaceLocation]:
        """Return raw (top, right, bottom, left) tuples for use with encodings."""
        if not self._loaded or self._fr is None:
            return []
        try:
            rgb_frame = bgr_to_rgb(frame)
            return self._fr.face_locations(
                rgb_frame, number_of_times_to_upsample=self.upsample, model=self.model
            )
        except Exception as e:
            logger.error(f"FaceDetector: location error — {e}")
            return []


# Module-level singleton
_detector: Optional[FaceDetector] = None


def get_face_detector() -> FaceDetector:
    global _detector
    if _detector is None:
        _detector = FaceDetector(model="hog")
    return _detector
