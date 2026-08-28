"""
Face Recognition module for VisionAid.
Uses official Euclidean distance on 128-d dlib face encodings.
Enrolled embeddings are persisted in data/embeddings.json.
Accurately discriminates known enrolled individuals (e.g. Darun, Akaash) from unknown people.
"""
import json
import logging
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

from models.schemas import BoundingBox, FaceDetection
from vision.face_detector import FaceDetector, get_face_detector
from vision.image_processor import bgr_to_rgb, crop_region, resize_frame

logger = logging.getLogger(__name__)

EMBEDDINGS_PATH = Path(__file__).parent.parent / "data" / "embeddings.json"
UNKNOWN_LABEL = "Unknown Person"

# Euclidean distance threshold:
# Same person: typically 0.10 - 0.42
# Different persons: typically 0.55 - 0.85+
# A distance <= 0.48 indicates a verified match.
RECOGNITION_THRESHOLD = 0.48


class FaceRecognizer:
    """
    Face recognition using stored 128-d dlib embeddings.
    Uses Euclidean distance for precise identity matching and unknown detection.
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
                           "Run: pip install face-recognition")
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
            try:
                with open(EMBEDDINGS_PATH, "r") as f:
                    raw = json.load(f)
                self._known_embeddings = {
                    name: [np.array(emb, dtype=np.float64) for emb in embs]
                    for name, embs in raw.items()
                }
            except Exception as e:
                logger.error(f"Failed to read embeddings.json: {e}")
                self._known_embeddings = {}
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
            json.dump(serializable, f, indent=2)

    def enroll(self, name: str, frames: List[np.ndarray]) -> int:
        """
        Enroll a person from a list of frames.
        Extracts face encodings (prioritizing the largest/primary face if multiple people in frame).
        """
        import face_recognition

        new_embeddings = []
        for frame in frames:
            orig_h, orig_w = frame.shape[:2]
            rgb = bgr_to_rgb(resize_frame(frame, max_width=1280, max_height=720))
            locs = face_recognition.face_locations(rgb, model="hog")
            if not locs:
                continue

            # If multiple faces appear in background, select the largest face box (the person enrolling)
            largest_loc = max(locs, key=lambda box: (box[2] - box[0]) * (box[1] - box[3]))
            encs = face_recognition.face_encodings(rgb, [largest_loc], num_jitters=2)
            if encs:
                new_embeddings.append(encs[0])

        if not new_embeddings:
            logger.warning(f"FaceRecognizer: no faces found in enrollment frames for '{name}'.")
            return 0

        clean_name = name.strip()
        if clean_name not in self._known_embeddings:
            self._known_embeddings[clean_name] = []
        self._known_embeddings[clean_name].extend(new_embeddings)
        self._save_embeddings()
        logger.info(f"FaceRecognizer: enrolled {len(new_embeddings)} samples for '{clean_name}'.")
        return len(new_embeddings)

    def delete_person(self, name: str) -> bool:
        """Remove a person from the known embeddings."""
        clean_name = name.strip()
        if clean_name in self._known_embeddings:
            del self._known_embeddings[clean_name]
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
        Find the matching person using Euclidean face distance.
        Strict threshold prevents misidentifying other people or strangers.
        """
        import face_recognition

        if not self._known_embeddings:
            return UNKNOWN_LABEL, 0.50

        best_person = UNKNOWN_LABEL
        min_overall_distance = float("inf")

        for name, stored_embs in self._known_embeddings.items():
            if not stored_embs:
                continue
            # Compute Euclidean distances to all samples of this person
            distances = face_recognition.face_distance(stored_embs, query_embedding)
            person_min_dist = float(np.min(distances))

            if person_min_dist < min_overall_distance:
                min_overall_distance = person_min_dist
                best_person = name

        # Strict threshold check (Euclidean <= 0.48)
        if min_overall_distance <= RECOGNITION_THRESHOLD:
            # Map distance to confidence percentage:
            # d=0.10 -> ~93%, d=0.30 -> ~80%, d=0.48 -> ~65%
            conf = max(0.60, min(0.98, 1.0 - (min_overall_distance * 0.75)))
            return best_person, round(conf, 3)

        # Distance > 0.48 => UNKNOWN PERSON
        unknown_conf = max(0.40, min(0.85, 1.0 - (min_overall_distance * 0.5)))
        return UNKNOWN_LABEL, round(unknown_conf, 3)

    def recognize(self, frame: np.ndarray) -> List[FaceDetection]:
        """
        Detect all faces in the frame and accurately identify each individual.
        Unknown individuals are labeled 'Unknown Person'.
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
                            y2=float(bottom) * scale_y,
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
