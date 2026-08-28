"""
Deterministic response generator for VisionAid.
Converts structured CV detection results into natural-language descriptions.
Always available as fallback when LLM is unavailable.
No hallucination possible — only references actual detection data.
"""
from typing import Dict, List, Any
from models.schemas import DetectionResult, DetectionMode


def _count_objects(objects) -> Dict[str, int]:
    counts: Dict[str, int] = {}
    for obj in objects:
        label = obj.label.lower()
        counts[label] = counts.get(label, 0) + 1
    return counts


def _object_list_str(counts: Dict[str, int]) -> str:
    parts = []
    for label, count in counts.items():
        if count == 1:
            article = "an" if label[0] in "aeiou" else "a"
            parts.append(f"{article} {label}")
        else:
            parts.append(f"{count} {label}s")
    if not parts:
        return ""
    if len(parts) == 1:
        return parts[0]
    return ", ".join(parts[:-1]) + " and " + parts[-1]


def generate_response(result: DetectionResult, query: str = "") -> str:
    """
    Generate a natural, grounded response from CV detection results.
    """
    mode = result.mode
    objects = result.objects
    faces = result.faces
    currency = result.currency

    # Face mode response
    if mode == DetectionMode.FACES:
        if not faces:
            return "No faces were detected in the frame."
        known = [f for f in faces if f.is_known]
        unknown = [f for f in faces if not f.is_known]
        parts = []
        if known:
            names = ", ".join(f.name for f in known)
            parts.append(names)
        if unknown:
            count = len(unknown)
            parts.append(f"{count} unknown {'person' if count == 1 else 'people'}")
        total = len(faces)
        subject = f"{total} {'person' if total == 1 else 'people'}"
        return f"I can see {subject}: {', '.join(parts)}."

    # Currency mode response
    if mode == DetectionMode.CURRENCY:
        if not currency:
            return "No currency note was detected in the frame."
        c = currency[0]
        return (
            f"I detected a {c.currency_symbol}{c.denomination} {c.currency_code} note "
            f"with {int(c.confidence * 100)}% confidence."
        )

    # Object mode response
    if mode == DetectionMode.OBJECTS:
        if not objects:
            return "No objects were detected in the frame."
        counts = _count_objects(objects)
        obj_str = _object_list_str(counts)
        return f"I can see {obj_str}."

    # AUTO / ALL mode — combine everything
    if not objects and not faces and not currency:
        return "I don't see anything significant in the frame right now."

    parts = []

    if faces:
        known = [f for f in faces if f.is_known]
        unknown_count = sum(1 for f in faces if not f.is_known)
        face_parts = [f.name for f in known]
        if unknown_count:
            face_parts.append(f"{unknown_count} unknown {'person' if unknown_count == 1 else 'people'}")
        parts.append(", ".join(face_parts))

    if objects:
        # Exclude "person" class from objects if faces already mentioned people
        obj_to_show = objects
        if faces:
            obj_to_show = [o for o in objects if o.label.lower() not in ("person",)]
        if obj_to_show:
            counts = _count_objects(obj_to_show)
            parts.append(_object_list_str(counts))

    if currency:
        c = currency[0]
        parts.append(f"a {c.currency_symbol}{c.denomination} {c.currency_code} note")

    if not parts:
        return "I can see something, but cannot determine what it is clearly."

    return "I can see " + ", ".join(parts) + "."


def generate_count_response(result: DetectionResult, query: str = "") -> str:
    """Generate a count-focused response for 'how many' queries."""
    query_lower = query.lower()

    if "people" in query_lower or "person" in query_lower or "face" in query_lower:
        count = len(result.faces)
        # Also check objects for 'person' label
        person_objs = sum(1 for o in result.objects if o.label.lower() == "person")
        count = max(count, person_objs)
        if count == 0:
            return "I don't see any people in the frame."
        elif count == 1:
            return "There is one person in front of you."
        else:
            return f"There are {count} people in front of you."

    if "object" in query_lower or "thing" in query_lower:
        count = len(result.objects)
        if count == 0:
            return "I don't see any objects in the frame."
        return f"I can see {count} {'object' if count == 1 else 'objects'} in the frame."

    return generate_response(result, query)
