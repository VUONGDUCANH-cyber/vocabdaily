"""Server-side IELTS Vocabulary Course Catalog & Daily Batch Engine (Band 4.5, 6.0, 7.0, 8.0+)."""

import json
import math
import os
import threading
from typing import Any, Optional

VALID_COURSE_IDS = frozenset({"b45", "b6", "b7", "b8"})

_CACHE_LOCK = threading.RLock()
_CATALOG_CACHE: dict[str, dict[str, Any]] = {}
_WORDS_CACHE: dict[tuple[str, str], list[dict[str, Any]]] = {}


def _courses_dir(base_dir: Optional[str] = None) -> str:
    root = base_dir or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(root, "backend", "courses")


def load_courses_catalog(base_dir: Optional[str] = None) -> dict[str, Any]:
    cdir = _courses_dir(base_dir)
    with _CACHE_LOCK:
        if cdir in _CATALOG_CACHE:
            return _CATALOG_CACHE[cdir]
        path = os.path.join(cdir, "catalog.json")
        if not os.path.isfile(path):
            return {"version": 1, "courses": []}
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        _CATALOG_CACHE[cdir] = data
        return data


def load_course_words(course_id: str, base_dir: Optional[str] = None) -> list[dict[str, Any]]:
    cid = (course_id or "").strip().lower()
    if cid not in VALID_COURSE_IDS:
        return []
    cdir = _courses_dir(base_dir)
    key = (cdir, cid)
    with _CACHE_LOCK:
        if key in _WORDS_CACHE:
            return _WORDS_CACHE[key]
        path = os.path.join(cdir, f"{cid}.json")
        if not os.path.isfile(path):
            return []
        with open(path, "r", encoding="utf-8") as f:
            words = json.load(f)
        _WORDS_CACHE[key] = words
        return words


def evaluate_pace(words_per_day: int) -> dict[str, Any]:
    wpd = max(1, int(words_per_day or 1))
    est_min = max(5, round(wpd * 0.6))
    if wpd <= 25:
        return {
            "paceLevel": "comfortable",
            "paceLabel": "Vừa sức — Dễ duy trì mỗi ngày",
            "estMinutes": est_min,
        }
    if wpd <= 50:
        return {
            "paceLevel": "intensive",
            "paceLabel": "Tăng tốc — Cần học đều mỗi ngày",
            "estMinutes": est_min,
        }
    return {
        "paceLevel": "overload",
        "paceLabel": "Quá tải — Nên tăng số ngày hoặc chọn ít chủ đề hơn",
        "estMinutes": est_min,
    }


def _safe_int(val: Any, default: int) -> int:
    if isinstance(val, bool) or val is None:
        return default
    try:
        return int(val)
    except (TypeError, ValueError, OverflowError):
        return default


def get_course_batch(
    course_id: str,
    mode: str = "full",
    topics: Optional[list[str]] = None,
    total_days: int = 120,
    day: int = 1,
    base_dir: Optional[str] = None,
) -> Optional[dict[str, Any]]:
    cid = (course_id or "").strip().lower()
    if cid not in VALID_COURSE_IDS:
        return None
    catalog = load_courses_catalog(base_dir)
    meta = next((c for c in catalog.get("courses", []) if c.get("id") == cid), None)
    if not meta:
        return None

    all_words = load_course_words(cid, base_dir)
    clean_mode = "topics" if str(mode or "").strip().lower() == "topics" else "full"
    selected_topics = [str(t).strip() for t in (topics or []) if str(t).strip()]
    if clean_mode == "topics" and selected_topics:
        allowed = set(selected_topics)
        pool = [w for w in all_words if w.get("t") in allowed]
    else:
        clean_mode = "full"
        pool = all_words

    total_words = len(pool)
    default_days = _safe_int(meta.get("recommendedDays"), 120)
    raw_days = _safe_int(total_days, default_days)
    safe_days = max(1, min(365, raw_days if raw_days > 0 else default_days))
    safe_day = max(1, min(safe_days, _safe_int(day, 1)))

    if total_words == 0:
        batch = []
        wpd = 0
        pace = {
            "paceLevel": "empty",
            "paceLabel": "Không có từ phù hợp với chủ đề đã chọn",
            "estMinutes": 0,
        }
    elif total_words < safe_days:
        batch = [pool[safe_day - 1]] if safe_day <= total_words else []
        wpd = 1
        pace = evaluate_pace(wpd)
    else:
        start = ((safe_day - 1) * total_words) // safe_days
        end = (safe_day * total_words) // safe_days
        batch = pool[start:end]
        wpd = math.ceil(total_words / safe_days)
        pace = evaluate_pace(wpd)

    return {
        "ok": True,
        "courseId": cid,
        "band": meta["band"],
        "title": meta["title"],
        "mode": clean_mode,
        "selectedTopics": selected_topics if clean_mode == "topics" else [],
        "totalDays": safe_days,
        "day": safe_day,
        "totalWords": total_words,
        "wordsPerDay": wpd,
        "batchCount": len(batch),
        "recommendedDays": meta["recommendedDays"],
        **pace,
        "words": batch,
    }
