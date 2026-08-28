# VisionAid

> Multimodal AI computer-vision assistant — point your camera at anything and ask what you see.

## Quick Start

### 1. Start Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Or simply:
```bash
./start_backend.sh
```

### 2. Start Frontend
```bash
cd frontend
npm install
npm run dev
```

Or simply:
```bash
./start_frontend.sh
```

Open **http://localhost:5173** in your browser.

---

## Features

| Mode | What it does |
|------|-------------|
| **Home (Auto)** | Voice/text query → automatic mode selection → NL response |
| **Face** | Real-time face detection + recognition; enroll people by name |
| **Currency** | Detects banknotes; identifies denomination and currency |
| **Objects** | YOLOv8 real-time object detection with bounding boxes |

---

## Configuration

### Gemini API Key (for natural-language responses)

1. Get a free key at [Google AI Studio](https://makersuite.google.com)
2. Go to **Settings** in VisionAid
3. Paste your key in the **Gemini API Key** field
4. Click **Save Settings**

Or set as environment variable:
```bash
export GEMINI_API_KEY=your_key_here
```

---

## Architecture

```
visionaid/
├── backend/
│   ├── main.py                    # FastAPI app, model loading
│   ├── api/
│   │   ├── detection.py           # /api/detect/* endpoints
│   │   ├── face.py                # /api/face/* endpoints
│   │   ├── voice.py               # /api/query endpoint
│   │   ├── settings.py            # /api/settings, /api/health
│   │   └── websocket.py           # /ws/detection WebSocket
│   ├── vision/
│   │   ├── image_processor.py     # Base64↔NumPy utilities
│   │   ├── object_detector.py     # YOLOv8n (COCO 80-class)
│   │   ├── face_detector.py       # dlib HOG face detection
│   │   ├── face_recognizer.py     # 128-d embedding recognition
│   │   └── currency_detector.py  # Contour + OCR denomination ID
│   ├── services/
│   │   ├── llm_service.py         # Gemini API (grounded, no hallucination)
│   │   ├── response_service.py    # Deterministic NL fallback
│   │   └── speech_service.py      # Server-side speech stub
│   ├── models/schemas.py          # Pydantic data models
│   └── data/
│       ├── embeddings.json        # Face embeddings (auto-created)
│       └── known_faces/           # Raw face images (optional)
│
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── Sidebar.jsx         # Fixed left nav
    │   │   ├── CameraView.jsx      # Live webcam + overlays
    │   │   ├── DetectionOverlay.jsx # Canvas bounding boxes
    │   │   ├── ResultPanel.jsx      # Detection result display
    │   │   ├── VoiceControl.jsx     # STT/TTS interface
    │   │   └── StatusIndicator.jsx  # IDLE/DETECTING/etc pill
    │   ├── pages/
    │   │   ├── Home.jsx, Face.jsx, Currency.jsx, Objects.jsx
    │   │   ├── Settings.jsx, Help.jsx
    │   ├── hooks/
    │   │   ├── useCamera.js        # getUserMedia + frame capture
    │   │   ├── useVoice.js         # Web Speech API STT+TTS
    │   │   └── useDetection.js     # WebSocket detection loop
    │   └── services/api.js         # Axios backend client
    └── index.css                   # Full VisionAid design system
```

---

## Computer Vision Models

| Pipeline | Model | Notes |
|----------|-------|-------|
| Object Detection | **YOLOv8n** (COCO) | Auto-downloaded by ultralytics |
| Face Detection | **dlib HOG** | Part of face_recognition lib |
| Face Recognition | **128-d dlib embeddings** | Cosine distance matching |
| Currency | **Contour + OCR** | pytesseract + OpenCV |
| NL Responses | **Gemini 1.5-flash** | Grounded in CV results only |

---

## Privacy & Security

- Camera data is processed locally — frames are only sent to the backend (running on your machine) 
- No footage is stored permanently
- Face recognition only identifies **enrolled** people — strangers are shown as "Unknown Person"
- Gemini API calls send only **structured JSON detection results**, never raw video frames

---

## Voice Commands

| Say this | Effect |
|----------|--------|
| "What do you see?" | Full auto scan |
| "Who is this?" | Face mode |
| "What currency is this?" | Currency mode |
| "What objects are around me?" | Object detection |
| "How many people are there?" | Person count |
