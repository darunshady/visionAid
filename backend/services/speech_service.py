"""
Speech service placeholder for VisionAid.
Frontend uses Web Speech API for STT/TTS.
This module provides optional server-side transcription hooks
for future replacement with dedicated ASR services.
"""
import logging

logger = logging.getLogger(__name__)


class SpeechService:
    """
    Server-side speech utility.
    Current implementation delegates to frontend Web Speech API.
    Future: integrate Whisper or Google Cloud Speech-to-Text here.
    """

    def __init__(self):
        self._available = False

    def load(self) -> bool:
        # No server-side model needed for current implementation
        self._available = True
        return True

    @property
    def is_available(self) -> bool:
        return self._available

    def transcribe_audio(self, audio_bytes: bytes, language: str = "en-US") -> str:
        """
        Transcribe audio bytes to text.
        Placeholder for future Whisper integration.
        """
        logger.info("SpeechService: transcribe_audio called (not yet implemented server-side).")
        return ""


_service = SpeechService()


def get_speech_service() -> SpeechService:
    return _service
