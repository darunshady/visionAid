"""
Face enrollment and management API routes.
"""
import logging
from typing import List
from fastapi import APIRouter, HTTPException, Body

from models.schemas import EnrollRequest, EnrollResponse, KnownPerson
from vision.image_processor import base64_to_numpy
from vision.face_recognizer import get_face_recognizer

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/face", tags=["face"])


@router.post("/enroll", response_model=EnrollResponse)
async def enroll_face(request: EnrollRequest = Body(...)):
    """Enroll a named person using one or more base64-encoded images."""
    if not request.name.strip():
        raise HTTPException(status_code=400, detail="Name must not be empty.")
    if not request.images:
        raise HTTPException(status_code=400, detail="At least one image is required.")

    recognizer = get_face_recognizer()
    if not recognizer.is_loaded:
        raise HTTPException(status_code=503, detail="Face recognizer not loaded.")

    frames = []
    for img_b64 in request.images:
        try:
            frames.append(base64_to_numpy(img_b64))
        except Exception as e:
            logger.warning(f"Face enroll: skipping invalid image — {e}")

    if not frames:
        raise HTTPException(status_code=400, detail="No valid images provided.")

    count = recognizer.enroll(request.name.strip(), frames)

    if count == 0:
        return EnrollResponse(
            success=False,
            name=request.name,
            embeddings_stored=0,
            message="No faces detected in the provided images. Please use clearer photos.",
        )

    return EnrollResponse(
        success=True,
        name=request.name,
        embeddings_stored=count,
        message=f"Successfully enrolled {request.name} with {count} face embeddings.",
    )


@router.get("/known", response_model=List[KnownPerson])
async def list_known():
    """Return all enrolled people with embedding counts."""
    recognizer = get_face_recognizer()
    if not recognizer.is_loaded:
        raise HTTPException(status_code=503, detail="Face recognizer not loaded.")
    people = recognizer.get_known_people()
    return [KnownPerson(name=p["name"], embedding_count=p["embedding_count"]) for p in people]


@router.delete("/known/{name}")
async def delete_known(name: str):
    """Remove an enrolled person by name."""
    recognizer = get_face_recognizer()
    if not recognizer.is_loaded:
        raise HTTPException(status_code=503, detail="Face recognizer not loaded.")
    success = recognizer.delete_person(name)
    if not success:
        raise HTTPException(status_code=404, detail=f"Person '{name}' not found.")
    return {"success": True, "message": f"Removed '{name}' from known faces."}
