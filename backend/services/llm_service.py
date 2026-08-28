"""
LLM Service for VisionAid — Gemini API integration.
STRICT GROUNDING: The LLM is only given structured CV detection results.
It cannot hallucinate objects/people not detected by the CV pipeline.
Falls back to deterministic response_service when Gemini is unavailable.
"""
import json
import logging
import os
from typing import Optional

from models.schemas import DetectionResult
from services.response_service import generate_response, generate_count_response

logger = logging.getLogger(__name__)

GEMINI_MODELS = ["gemini-3.6-flash", "gemini-3.7-flash", "gemini-flash-latest", "gemini-2.5-flash"]

SYSTEM_PROMPT = """You are VisionAid, an assistive AI that helps users understand their surroundings.

CRITICAL RULES:
1. You MUST ONLY describe what is present in the provided structured detection data.
2. Do NOT invent, guess, or hallucinate any objects, people, or items not in the detection data.
3. Be concise, warm, and helpful — like a reliable assistive technology.
4. Respond in 1-3 sentences maximum.
5. If the detection data is empty, say so clearly.
6. Always ground your response in the detection data provided.

The user's query will be given along with structured CV detection results.
Only describe what the detections show."""


def _build_detection_context(result: DetectionResult) -> str:
    """Convert detection results to a structured JSON context string."""
    ctx = {
        "detected_objects": [
            {"label": o.label, "confidence": round(o.confidence, 2)}
            for o in result.objects
        ],
        "detected_faces": [
            {"name": f.name, "confidence": round(f.confidence, 2), "known": f.is_known}
            for f in result.faces
        ],
        "detected_currency": [
            {"denomination": c.denomination, "currency": c.currency_code,
             "symbol": c.currency_symbol, "confidence": round(c.confidence, 2)}
            for c in result.currency
        ],
    }
    return json.dumps(ctx, indent=2)


class LLMService:
    """Gemini API wrapper with strict anti-hallucination system prompt."""

    def __init__(self, api_key: Optional[str] = None):
        self._api_key = api_key or os.environ.get("GEMINI_API_KEY", "")
        self._client = None
        self._available = False

    def configure(self, api_key: str):
        """Update API key and reinitialize client."""
        self._api_key = api_key
        self._client = None
        self._available = False
        self._init_client()

    def _init_client(self) -> bool:
        if not self._api_key:
            # Try to read from settings.json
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
            for model_name in GEMINI_MODELS:
                try:
                    self._client = genai.GenerativeModel(
                        model_name=model_name,
                        system_instruction=SYSTEM_PROMPT,
                    )
                    self._available = True
                    logger.info(f"LLMService: Gemini client initialized with '{model_name}'.")
                    return True
                except Exception as me:
                    logger.warning(f"LLMService: model '{model_name}' init failed ({me}), trying next...")
            return False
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
    ) -> tuple[str, bool]:
        """
        Generate a natural-language response grounded in detection results.
        Returns (response_text, used_llm).
        """
        # Try to init if not done yet
        if not self._available and self._api_key:
            self._init_client()

        if self._available and self._client:
            try:
                detection_context = _build_detection_context(result)
                prompt = (
                    f"Detection data:\n{detection_context}\n\n"
                    f"User query: \"{query}\"\n\n"
                    f"Respond naturally based ONLY on the detection data above."
                )
                response = self._client.generate_content(prompt)
                text = response.text.strip()
                if text:
                    logger.debug("LLMService: Gemini response generated.")
                    return text, True
            except Exception as e:
                logger.warning(f"LLMService: Gemini generation failed — {e}. Falling back.")

        # Deterministic fallback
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
