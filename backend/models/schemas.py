from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from enum import Enum


class DetectionMode(str, Enum):
    AUTO = "auto"
    OBJECTS = "objects"
    FACES = "faces"
    CURRENCY = "currency"
    ALL = "all"


class BoundingBox(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float


class ObjectDetection(BaseModel):
    label: str
    confidence: float
    bbox: BoundingBox
    class_id: int


class FaceDetection(BaseModel):
    name: str
    confidence: float
    bbox: BoundingBox
    is_known: bool = False


class CurrencyDetection(BaseModel):
    denomination: str
    currency_code: str
    currency_symbol: str
    confidence: float
    bbox: Optional[BoundingBox] = None
    raw_label: str = ""


class DetectionResult(BaseModel):
    mode: DetectionMode
    objects: List[ObjectDetection] = []
    faces: List[FaceDetection] = []
    currency: List[CurrencyDetection] = []
    processing_time_ms: float = 0.0
    frame_width: int = 0
    frame_height: int = 0
    error: Optional[str] = None


class DetectRequest(BaseModel):
    image: str  # base64-encoded JPEG/PNG
    mode: DetectionMode = DetectionMode.ALL
    confidence_threshold: float = Field(default=0.4, ge=0.1, le=1.0)


class EnrollRequest(BaseModel):
    name: str
    images: List[str]  # list of base64 images


class EnrollResponse(BaseModel):
    success: bool
    name: str
    embeddings_stored: int
    message: str


class KnownPerson(BaseModel):
    name: str
    embedding_count: int


class QueryRequest(BaseModel):
    image: str  # base64 image
    query: str
    mode: Optional[DetectionMode] = DetectionMode.AUTO
    confidence_threshold: float = 0.4


class QueryResponse(BaseModel):
    query: str
    detections: DetectionResult
    response_text: str
    mode_used: DetectionMode
    used_llm: bool


class HealthResponse(BaseModel):
    status: str
    models_loaded: Dict[str, bool]
    version: str = "1.0.0"


class AppSettings(BaseModel):
    voice_output: bool = True
    auto_scan: bool = False
    confidence_threshold: float = 0.4
    speech_speed: float = 1.0
    theme: str = "visionaid-dark"
    camera_id: int = 0
    language: str = "en-US"
    output_language: str = "en"  # "en" (English), "auto" (Match Input), "ta" (Tamil), "hi" (Hindi)
    gemini_api_key: str = ""

