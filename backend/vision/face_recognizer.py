"""
Face Recognition module for VisionAid.
Compares real 128-d face embeddings against enrolled embeddings using cosine distance.
Enrolled embeddings are persisted in data/embeddings.json.
No hardcoded identities — recognition is purely embedding-based.
"""
import json
import logging
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
from scipy.spatial.distance import cosine

from models.schemas import BoundingBox, FaceDetection
from vision.face_detector import FaceDetector, get_face_detector
from vision.image_processor import bgr_to_rgb, crop_region, resize_frame

logger = logging.getLogger(__name__)

EMBEDDINGS_PATH = Path(__file__).parent.parent / "data" / "embeddings.json"
UNKNOWN_LABEL = "Unknown Person"
RECOGNITION_THRESHOLD = 0.4  # Cosine distance below this = match


class FaceRecognizer:
    """
    Face recognition using stored 128-d embeddings.
    Each enrolled person can have multiple embeddings (averaged for matching).
    """

    def __init__(self, detector: Optional[FaceDetector] = None):
        self._detector = detector or get_face_detector()
        self._known_embeddings: Dict[str, List[np.ndarray]] = {}
        self._loaded = False

    def load(self) -> bool:
        """Load persisted embeddings from disk."""
        try:
            import face_recognition  # noqa — verify availability
            self._load_embeddings()
            self._loaded = True
            logger.info(f"FaceRecognizer: loaded {len(self._known_embeddings)} known persons.")
            return True
        except ImportError:
            logger.warning("FaceRecognizer: face_recognition not installed. "
                           "Run: pip install face-recognition  (requires cmake)")
            self._loaded = False
            return False
        except Exception as e:
            logger.error(f"FaceRecognizer: failed to load — {e}")
            self._loaded = False
            return False

    @property
    def is_loaded(self) -> bool:
        return self._loaded

    def _load_embeddings(self):
        """Load embeddings from JSON file."""
        if EMBEDDINGS_PATH.exists():
            with open(EMBEDDINGS_PATH, "r") as f:
                raw = json.load(f)
            self._known_embeddings = {
                name: [np.array(emb) for emb in embs]
                for name, embs in raw.items()
            }
        else:
            self._known_embeddings = {}

    def _save_embeddings(self):
        """Persist embeddings to JSON file."""
        EMBEDDINGS_PATH.parent.mkdir(parents=True, exist_ok=True)
        serializable = {
            name: [emb.tolist() for emb in embs]
            for name, embs in self._known_embeddings.items()
        }
        with open(EMBEDDINGS_PATH, "w") as f:
            json.dump(serializable, f)

    def enroll(self, name: str, frames: List[np.ndarray]) -> int:
        """
        Enroll a person from a list of frames.
        Computes embeddings for each frame and appends to the person's profile.
        Returns the number of new embeddings stored.
        """
        import face_recognition

        new_embeddings = []
        for frame in frames:
            rgb = bgr_to_rgb(resize_frame(frame))
            locs = face_recognition.face_locations(rgb, model="hog")
            if not locs:
                continue
            encs = face_recognition.face_encodings(rgb, locs)
            if encs:
                new_embeddings.append(encs[0])

        if not new_embeddings:
            logger.warning(f"FaceRecognizer: no faces found in enrollment frames for '{name}'.")
            return 0

        if name not in self._known_embeddings:
            self._known_embeddings[name] = []
        self._known_embeddings[name].extend(new_embeddings)
        self._save_embeddings()
        logger.info(f"FaceRecognizer: enrolled {len(new_embeddings)} embeddings for '{name}'.")
        return len(new_embeddings)

    def delete_person(self, name: str) -> bool:
        """Remove a person from the known embeddings."""
        if name in self._known_embeddings:
            del self._known_embeddings[name]
            self._save_embeddings()
            return True
        return False

    def get_known_people(self) -> List[Dict[str, int]]:
        """Return list of enrolled people with their embedding counts."""
        return [
            {"name": name, "embedding_count": len(embs)}
            for name, embs in self._known_embeddings.items()
        ]

    def _match_embedding(self, query_embedding: np.ndarray) -> Tuple[str, float]:
        """
        Find the closest match for a query embedding using cosine distance.
        Returns (name, confidence) where confidence = 1 - distance.
        """
        best_name = UNKNOWN_LABEL
        best_distance = float("inf")

        for name, stored_embs in self._known_embeddings.items():
            for stored_emb in stored_embs:
                dist = cosine(query_embedding, stored_emb)
                if dist < best_distance:
                    best_distance = dist
                    best_name = name

        if best_distance > RECOGNITION_THRESHOLD:
            return UNKNOWN_LABEL, round(1.0 - best_distance, 3)

        confidence = round(max(0.0, 1.0 - best_distance), 3)
        return best_name, confidence

    def recognize(self, frame: np.ndarray) -> List[FaceDetection]:
        """
        Detect all faces in the frame and attempt recognition on each.
        Returns FaceDetection list with real names and confidence scores.
        """
        if not self._loaded:
            logger.warning("FaceRecognizer: not loaded.")
            return []

        try:
            import face_recognition

            orig_h, orig_w = frame.shape[:2]
            resized = resize_frame(frame, max_width=1280, max_height=720)
            res_h, res_w = resized.shape[:2]
            scale_x = orig_w / float(res_w) if res_w > 0 else 1.0
            scale_y = orig_h / float(res_h) if res_h > 0 else 1.0

            rgb = bgr_to_rgb(resized)

            locations = face_recognition.face_locations(rgb, model="hog")
            if not locations:
                return []

            encodings = face_recognition.face_encodings(rgb, locations)
            results: List[FaceDetection] = []

            for (top, right, bottom, left), encoding in zip(locations, encodings):
                name, confidence = self._match_embedding(encoding)
                is_known = name != UNKNOWN_LABEL
                results.append(
                    FaceDetection(
                        name=name,
                        confidence=confidence,
                        bbox=BoundingBox(
                            x1=float(left) * scale_x,
                            y1=float(top) * scale_y,
                            x2=float(right) * scale_x,
                            y2=float(bottom) * scale_y
                        ),
                        is_known=is_known,
                    )
                )

            logger.debug(f"FaceRecognizer: recognized {len(results)} faces.")
            return results

        except Exception as e:
            logger.error(f"FaceRecognizer: recognition error — {e}")
            return []


# Module-level singleton
_recognizer: Optional[FaceRecognizer] = None


def get_face_recognizer() -> FaceRecognizer:
    global _recognizer
    if _recognizer is None:
        _recognizer = FaceRecognizer()
    return _recognizer
