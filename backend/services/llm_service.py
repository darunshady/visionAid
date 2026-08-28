"""
LLM Service for VisionAid — Gemini API Multimodal Vision Integration.
Fuses fast Multimodal Vision (recognizing notebooks, handheld items, text, fine-grained objects)
with locally verified face identities and currency detections.
Features multi-model auto-failover (gemini-3.5-flash, gemini-3.5-flash-lite, etc.) for zero quota downtime.
"""
import io
import json
import logging
import os
from typing import List, Optional

import cv2
import numpy as np
from PIL import Image

from models.schemas import DetectionResult
from services.response_service import generate_response, generate_count_response

logger = logging.getLogger(__name__)

# Ordered by speed, reliability, and quota headroom
GEMINI_MODELS = [
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
    "gemini-3.6-flash",
    "gemini-3.7-flash",
]

SYSTEM_PROMPT = """You are VisionAid, an advanced multimodal assistive AI designed to understand the user's surroundings.

CORE INSTRUCTIONS:
1. Speak naturally, warmly, and helpfully in 1 to 2 concise sentences.
2. Directly answer specific questions like "What is Darun holding?", "What do I have in my hand?", "Who is in front of me?", or "What is on the desk?".
3. You have access to BOTH the camera snapshot AND verified local facial recognitions (identifying people like Darun or Akaash).
4. When asked about a specific person (e.g. Darun):
   - Check where that person is in the image based on verified face data.
   - Look at what that person is holding in their hands (e.g. notebook, book, phone, bottle, cup, pen, document, card).
   - Answer specifically (e.g. "Darun is holding a blue notebook in his hand.").
5. If asked about money, mention the exact banknote denomination.
6. Be concise, direct, and accurate."""


def _build_verified_context(result: DetectionResult) -> str:
    """Build detailed verified local CV context with positions."""
    parts = []

    # Faces with locations
    if result.faces:
        face_items = []
        for f in result.faces:
            status = "Verified Identity" if f.is_known else "Unknown Person"
            pos = f"box [{int(f.bbox.x1)}, {int(f.bbox.y1)} to {int(f.bbox.x2)}, {int(f.bbox.y2)}]"
            face_items.append(f"{f.name} ({status} at {pos})")
        parts.append(f"Identified People: {'; '.join(face_items)}")

    # Objects
    if result.objects:
        obj_items = [f"{o.label} ({int(o.confidence*100)}%)" for o in result.objects]
        parts.append(f"Local Object Detections: {', '.join(obj_items)}")

    # Currency
    if result.currency:
        curr_items = [f"{c.currency_symbol}{c.denomination} {c.currency_code}" for c in result.currency]
        parts.append(f"Detected Currency: {', '.join(curr_items)}")

    return "\n".join(parts)


class LLMService:
    """Gemini Multimodal Vision API wrapper with multi-model auto-failover and local CV fusion."""

    def __init__(self, api_key: Optional[str] = None):
        self._api_key = api_key or os.environ.get("GEMINI_API_KEY", "")
        self._available = False

    def configure(self, api_key: str):
        """Update API key and reinitialize client."""
        self._api_key = api_key
        self._available = False
        self._init_client()

    def _init_client(self) -> bool:
        if not self._api_key:
            try:
                from api.settings import _current_settings
                if _current_settings.gemini_api_key:
                    self._api_key = _current_settings.gemini_api_key
            except Exception:
                pass

        if not self._api_key:
            return False

        try:
            import google.generativeai as genai
            genai.configure(api_key=self._api_key)
            self._available = True
            return True
        except Exception as e:
            logger.error(f"LLMService: Failed to configure Gemini — {e}")
            self._available = False
            return False

    @property
    def is_available(self) -> bool:
        return self._available

    def generate(
        self,
        query: str,
        result: DetectionResult,
        frame: Optional[np.ndarray] = None,
    ) -> tuple[str, bool]:
        """
        Generate natural language response using Gemini Multimodal Vision.
        Compresses image frame to small, fast JPEG for rapid network transfer.
        Iterates over GEMINI_MODELS to guarantee high availability.
        """
        if not self._available and self._api_key:
            self._init_client()

        if self._available:
            import google.generativeai as genai

            verified_ctx = _build_verified_context(result)
            prompt_parts = []

            prompt_text = f"User Question: \"{query}\"\n"
            if verified_ctx:
                prompt_text += f"\nVerified Local CV Metadata:\n{verified_ctx}\n"

            prompt_parts.append(prompt_text)

            # Compress image to lightweight 512px JPEG (~30-40KB) for ultra-fast network upload
            if frame is not None and frame.size > 0:
                h, w = frame.shape[:2]
                scale = min(512 / w, 512 / h, 1.0)
                if scale < 1.0:
                    small_bgr = cv2.resize(frame, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
                else:
                    small_bgr = frame

                _, buf = cv2.imencode(".jpg", small_bgr, [cv2.IMWRITE_JPEG_QUALITY, 70])
                pil_img = Image.open(io.BytesIO(buf))
                prompt_parts.append(pil_img)

            # Try available models in order of quota capacity
            for model_name in GEMINI_MODELS:
                try:
                    client = genai.GenerativeModel(
                        model_name=model_name,
                        system_instruction=SYSTEM_PROMPT,
                    )
                    response = client.generate_content(
                        prompt_parts,
                        request_options={"timeout": 8.0},
                    )
                    text = response.text.strip()
                    if text:
                        logger.info(f"LLMService: Gemini multimodal response generated using '{model_name}'.")
                        return text, True
                except Exception as e:
                    logger.warning(f"LLMService: model '{model_name}' failed ({e}), attempting failover...")

        # Instant deterministic fallback (takes < 1ms)
        query_lower = query.lower()
        if any(w in query_lower for w in ["how many", "count", "number of"]):
            text = generate_count_response(result, query)
        else:
            text = generate_response(result, query)

        return text, False


# Module-level singleton
_llm_service: Optional[LLMService] = None


def get_llm_service() -> LLMService:
    global _llm_service
    if _llm_service is None:
        _llm_service = LLMService()
    return _llm_service
