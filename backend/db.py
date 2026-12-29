import datetime
import json
import math
import os
import re
import sqlite3
import threading
import time
from typing import Any, Optional

MAX_DECK_WORDS = 40_000
MAX_WRITING_HISTORY = 50
DEFAULT_DAILY_GOAL = 15
MAX_DAILY_LOG_DAYS = 120
_DATE_KEY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
VALID_FREQUENCY_BANDS = frozenset({"ngsl", "bnc2000", "awl", "aswl", "other"})
VALID_DIRECTION_PROFILES = frozenset({"receptive", "balanced", "productive"})
DEFAULT_LEARNING_PREFS: dict[str, Any] = {
    "srsEngine": "fsrs",
    "desiredRetention": 0.9,
    "eveningAnchorEnabled": True,
    "eveningStartHour": 20,
    "eveningEndHour": 22,
    "directionProfile": "balanced",
}


def _clamp_float(val: Any, default: float = 0.0, lo: Optional[float] = None, hi: Optional[float] = None) -> float:
    if isinstance(val, bool):
        n = default
    else:
        try:
            n = float(val)
        except (TypeError, ValueError, OverflowError):
            n = default
        if not math.isfinite(n):
            n = default
    if lo is not None and n < lo:
        n = lo
    if hi is not None and n > hi:
        n = hi
    return round(n, 4)


def _legacy_fsrs_from_mastery(mastery: int, mastery_streak: int = 0) -> dict[str, Any]:
    m = max(0, min(5, int(mastery or 0)))
    st = max(0, int(mastery_streak or 0))
    if m == 0:
        return {"state": 0, "stability": 0.0, "difficulty": 5.0, "reps": 0, "lapses": 0, "step": 0}
    if m == 1:
        return {"state": 1, "stability": 0.5, "difficulty": 5.5, "reps": 1, "lapses": 0, "step": 0}
    if m == 2:
        return {"state": 1, "stability": 1.5, "difficulty": 5.3, "reps": 2, "lapses": 0, "step": 1}
    if m == 3:
        return {"state": 2, "stability": 3.0, "difficulty": 5.0, "reps": 3, "lapses": 0, "step": 0}
    if m == 4:
        return {"state": 2, "stability": 7.0, "difficulty": 4.6, "reps": 4, "lapses": 0, "step": 0}
    return {
        "state": 2,
        "stability": float(min(180, 14 + st * 7)),
        "difficulty": 4.0,
        "reps": 5 + st,
        "lapses": 0,
        "step": 0,
    }


def _sanitize_fsrs_state(raw: Any, mastery: int = 0, mastery_streak: int = 0) -> dict[str, Any]:
    if not isinstance(raw, dict):
        return _legacy_fsrs_from_mastery(mastery, mastery_streak)
    return {
        "state": _clamp_int(raw.get("state"), default=0, lo=0, hi=3),
        "stability": _clamp_float(raw.get("stability"), default=0.0, lo=0.0, hi=36500.0),
        "difficulty": _clamp_float(raw.get("difficulty"), default=5.0, lo=1.0, hi=10.0),
        "reps": _clamp_int(raw.get("reps"), default=0, lo=0, hi=100000),
        "lapses": _clamp_int(raw.get("lapses"), default=0, lo=0, hi=100000),
        "step": _clamp_int(raw.get("step"), default=0, lo=0, hi=10),
    }


def _sanitize_learning_prefs(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        return dict(DEFAULT_LEARNING_PREFS)
    srs_engine = str(raw.get("srsEngine") or "fsrs").strip().lower()
    if srs_engine not in ("fsrs", "legacy"):
        srs_engine = "fsrs"
    direction = str(raw.get("directionProfile") or "balanced").strip().lower()
    if direction not in VALID_DIRECTION_PROFILES:
        direction = "balanced"
    start_hour = _clamp_int(raw.get("eveningStartHour"), default=20, lo=17, hi=23)
    end_hour = _clamp_int(raw.get("eveningEndHour"), default=22, lo=start_hour, hi=23)
    return {
        "srsEngine": srs_engine,
        "desiredRetention": _clamp_float(raw.get("desiredRetention"), default=0.9, lo=0.75, hi=0.98),
        "eveningAnchorEnabled": bool(raw.get("eveningAnchorEnabled", True)),
        "eveningStartHour": start_hour,
        "eveningEndHour": end_hour,
        "directionProfile": direction,
    }


def _clamp_int(val: Any, default: int = 0, lo: Optional[int] = None, hi: Optional[int] = None) -> int:
    if isinstance(val, bool):
        n = default
    elif isinstance(val, float) and not math.isfinite(val):
        n = default
    else:
        try:
            n = int(val)
        except (TypeError, ValueError, OverflowError):
            n = default
    if lo is not None and n < lo:
        n = lo
    if hi is not None and n > hi:
        n = hi
    return n


def normalize_word_item(raw: Any, fallback_id: int = 1) -> Optional[dict]:
    if not isinstance(raw, dict):
        return None
    word = str(raw.get("word") or "").strip()
    if not word or len(word) > 160:
        return None
    now_ms = int(time.time() * 1000)
    mastery = _clamp_int(raw.get("mastery"), default=0, lo=0, hi=5)
    mastery_streak = _clamp_int(raw.get("masteryStreak"), default=0, lo=0, hi=100)
    freq_band = str(raw.get("frequencyBand") or "other").strip().lower()
    if freq_band not in VALID_FREQUENCY_BANDS:
        freq_band = "other"
    return {
        "id": _clamp_int(raw.get("id"), default=fallback_id, lo=1),
        "word": word,
        "pos": str(raw.get("pos") or "n").strip()[:32] or "n",
        "phonetic": str(raw.get("phonetic") or "").strip()[:120],
        "meaning": str(raw.get("meaning") or "").strip()[:400],
        "example": str(raw.get("example") or "").strip()[:600],
        "exampleVi": str(raw.get("exampleVi") or "").strip()[:800],
        "topic": str(raw.get("topic") or "Chưa phân loại").strip()[:120] or "Chưa phân loại",
        "collocation": str(raw.get("collocation") or "").strip()[:180],
        "semanticCluster": str(raw.get("semanticCluster") or "").strip()[:120],
        "frequencyBand": freq_band,
        "stressPattern": str(raw.get("stressPattern") or "").strip()[:120],
        "mastery": mastery,
        "masteryStreak": mastery_streak,
        "fsrs": _sanitize_fsrs_state(raw.get("fsrs"), mastery=mastery, mastery_streak=mastery_streak),
        "lastReviewedAt": _clamp_int(raw.get("lastReviewedAt"), default=0, lo=0),
        "nextReviewAt": _clamp_int(raw.get("nextReviewAt"), default=0, lo=0),
        "wrongCount": _clamp_int(raw.get("wrongCount"), default=0, lo=0),
        "reviewCount": _clamp_int(raw.get("reviewCount"), default=0, lo=0),
        "dormant": bool(raw.get("dormant", False)),
        "addedAt": _clamp_int(raw.get("addedAt"), default=now_ms, lo=0),
    }


def normalize_writing_entry(raw: Any) -> Optional[dict]:
    if not isinstance(raw, dict):
        return None
    entry_id = _clamp_int(raw.get("id"), default=0, lo=1)
    vi_text = str(raw.get("viText") or "").strip()
    if not entry_id or not vi_text:
        return None
    return {
        "id": entry_id,
        "createdAt": _clamp_int(raw.get("createdAt"), default=entry_id, lo=0),
        "topic": str(raw.get("topic") or "Tổng hợp").strip()[:120],
        "targetWords": raw.get("targetWords") if isinstance(raw.get("targetWords"), list) else [],
        "viText": vi_text[:4000],
        "userAnswer": str(raw.get("userAnswer") or "")[:6000],
        "score": _clamp_int(raw.get("score"), default=0, lo=0, hi=100),
        "summary": str(raw.get("summary") or "")[:1500],
        "gradeResult": raw.get("gradeResult") if isinstance(raw.get("gradeResult"), dict) else None,
    }


def _sanitize_daily_goal(val: Any) -> int:
    if isinstance(val, bool):
        return DEFAULT_DAILY_GOAL
    if isinstance(val, float) and not math.isfinite(val):
        return DEFAULT_DAILY_GOAL
    try:
        n = int(val)
    except (TypeError, ValueError, OverflowError):
        return DEFAULT_DAILY_GOAL
    if 1 <= n <= 200:
        return n
    return DEFAULT_DAILY_GOAL


def _sanitize_daily_log(raw_log: Any) -> dict[str, dict[str, int]]:
    if not isinstance(raw_log, dict):
        return {}
    max_year = datetime.date.today().year + 1
    cleaned: dict[str, dict[str, int]] = {}
    for k, v in raw_log.items():
        if not isinstance(k, str) or not _DATE_KEY_RE.match(k) or not isinstance(v, dict):
            continue
        try:
            parsed_date = datetime.date.fromisoformat(k)
        except ValueError:
            continue
        if parsed_date.year > max_year:
            continue
        reviewed = _clamp_int(v.get("reviewed"), default=0, lo=0, hi=100_000)
        correct = _clamp_int(v.get("correct"), default=0, lo=0, hi=reviewed)
        cleaned[k] = {"reviewed": reviewed, "correct": correct}
    if len(cleaned) > MAX_DAILY_LOG_DAYS:
        keep_keys = sorted(cleaned.keys(), reverse=True)[:MAX_DAILY_LOG_DAYS]
        cleaned = {k: cleaned[k] for k in keep_keys}
    return cleaned


def _sanitize_course_progress(raw: Any) -> dict[str, dict]:
    if not isinstance(raw, dict):
        return {}
    cleaned: dict[str, dict] = {}
    for cid, entry in raw.items():
        cid_clean = str(cid or "").strip()[:40]
        if not cid_clean or not isinstance(entry, dict):
            continue
        mode = "topics" if str(entry.get("mode") or "").strip().lower() == "topics" else "full"
        raw_topics = entry.get("topics") if isinstance(entry.get("topics"), list) else []
        topics: list[str] = []
        seen_t: set[str] = set()
        for t in raw_topics:
            ts = str(t or "").strip()[:80]
            if ts and ts not in seen_t:
                seen_t.add(ts)
                topics.append(ts)
                if len(topics) >= 100:
                    break
        total_days = _clamp_int(entry.get("totalDays"), default=30, lo=1, hi=365)
        current_day = _clamp_int(entry.get("currentDay"), default=1, lo=1, hi=total_days)
        raw_completed = entry.get("completedDays") if isinstance(entry.get("completedDays"), list) else []
        completed_days = sorted({
            d for d in (_clamp_int(x, default=0, lo=0, hi=total_days) for x in raw_completed)
            if 1 <= d <= total_days
        })
        raw_upd = entry.get("updatedAt")
        if isinstance(raw_upd, str) and raw_upd.strip():
            try:
                dt = datetime.datetime.fromisoformat(raw_upd.strip().replace("Z", "+00:00"))
                updated_at = max(0, int(dt.timestamp() * 1000))
            except ValueError:
                updated_at = _clamp_int(raw_upd, default=0, lo=0)
        else:
            updated_at = _clamp_int(raw_upd, default=0, lo=0)
        cleaned[cid_clean] = {
            "mode": mode,
            "topics": topics,
            "totalDays": total_days,
            "currentDay": current_day,
            "completedDays": completed_days,
            "updatedAt": updated_at,
        }
        if len(cleaned) >= 20:
            break
    return cleaned


def sanitize_vocab_state(state: Any) -> dict:
    if not isinstance(state, dict):
        state = {}
    raw_deck = state.get("deck") if isinstance(state.get("deck"), list) else []
    deck = []
    seen_words = set()
    used_ids = set()
    next_id = 1
    for item in raw_deck:
        norm = normalize_word_item(item, fallback_id=next_id)
        if not norm:
            continue
        key = norm["word"].lower()
        if key in seen_words:
            continue
        seen_words.add(key)
        if norm["id"] in used_ids:
            while next_id in used_ids:
                next_id += 1
            norm["id"] = next_id
        used_ids.add(norm["id"])
        next_id = max(next_id, norm["id"] + 1)
        deck.append(norm)
        if len(deck) >= MAX_DECK_WORDS:
            break

    raw_hist = state.get("writingHistory") if isinstance(state.get("writingHistory"), list) else []
    hist_by_id = {}
    for entry in raw_hist:
        nh = normalize_writing_entry(entry)
        if nh and nh["id"] not in hist_by_id:
            hist_by_id[nh["id"]] = nh
    history = sorted(hist_by_id.values(), key=lambda h: h["createdAt"], reverse=True)[:MAX_WRITING_HISTORY]

    return {
        "deck": deck,
        "streakCount": _clamp_int(state.get("streakCount"), default=0, lo=0),
        "writingHistory": history,
        "dailyGoal": _sanitize_daily_goal(state.get("dailyGoal")),
        "dailyLog": _sanitize_daily_log(state.get("dailyLog")),
        "courseProgress": _sanitize_course_progress(state.get("courseProgress")),
        "learningPrefs": _sanitize_learning_prefs(state.get("learningPrefs")),
        "updatedAt": state.get("updatedAt") if isinstance(state.get("updatedAt"), str) else None,
    }


def merge_vocab_states(cloud_state: dict, local_state: dict) -> dict:
    cloud = sanitize_vocab_state(cloud_state)
    local = sanitize_vocab_state(local_state)

    merged_by_key: dict[str, dict] = {}
    order: list[str] = []

    for w in cloud["deck"]:
        k = w["word"].lower()
        merged_by_key[k] = dict(w)
        order.append(k)

    for w in local["deck"]:
        k = w["word"].lower()
        if k not in merged_by_key:
            merged_by_key[k] = dict(w)
            order.append(k)
        else:
            c = merged_by_key[k]
            c_mastery = c["mastery"]
            w_mastery = w["mastery"]
            c_streak = c.get("masteryStreak", 0)
            w_streak = w.get("masteryStreak", 0)
            if w_mastery > c_mastery:
                c["masteryStreak"] = w_streak
            elif c_mastery > w_mastery:
                c["masteryStreak"] = c_streak
            else:
                c["masteryStreak"] = max(c_streak, w_streak)
            c_last = c["lastReviewedAt"]
            w_last = w["lastReviewedAt"]
            c_fsrs = c.get("fsrs") or _legacy_fsrs_from_mastery(c_mastery, c_streak)
            w_fsrs = w.get("fsrs") or _legacy_fsrs_from_mastery(w_mastery, w_streak)
            if w_last > c_last:
                c["fsrs"] = dict(w_fsrs)
            elif c_last > w_last:
                c["fsrs"] = dict(c_fsrs)
            elif (w_fsrs.get("reps", 0), w_fsrs.get("stability", 0.0)) > (c_fsrs.get("reps", 0), c_fsrs.get("stability", 0.0)):
                c["fsrs"] = dict(w_fsrs)
            else:
                c["fsrs"] = dict(c_fsrs)
            c["mastery"] = max(c_mastery, w_mastery)
            c["lastReviewedAt"] = max(c_last, w_last)
            c["nextReviewAt"] = max(c["nextReviewAt"], w["nextReviewAt"])
            c["reviewCount"] = max(c["reviewCount"], w["reviewCount"])
            c["wrongCount"] = max(c["wrongCount"], w["wrongCount"])
            if not c["phonetic"] and w["phonetic"]:
                c["phonetic"] = w["phonetic"]
            if not c["example"] and w["example"]:
                c["example"] = w["example"]
            if not c.get("exampleVi") and w.get("exampleVi"):
                c["exampleVi"] = w["exampleVi"]
            if not c["meaning"] and w["meaning"]:
                c["meaning"] = w["meaning"]
            if w_last > c_last:
                c["dormant"] = bool(w.get("dormant", False))
            elif c_last > w_last:
                c["dormant"] = bool(c.get("dormant", False))
            else:
                c["dormant"] = bool(c.get("dormant", False) or w.get("dormant", False))
            if not c.get("collocation") and w.get("collocation"):
                c["collocation"] = w["collocation"]
            if not c.get("semanticCluster") and w.get("semanticCluster"):
                c["semanticCluster"] = w["semanticCluster"]
            if (not c.get("frequencyBand") or c.get("frequencyBand") == "other") and w.get("frequencyBand") not in (None, "", "other"):
                c["frequencyBand"] = w["frequencyBand"]
            if not c.get("stressPattern") and w.get("stressPattern"):
                c["stressPattern"] = w["stressPattern"]
            if c["addedAt"] and w["addedAt"]:
                c["addedAt"] = min(c["addedAt"], w["addedAt"])

    used_ids = set()
    next_id = 1
    merged_deck = []
    for k in order[:MAX_DECK_WORDS]:
        item = merged_by_key[k]
        if item["id"] in used_ids:
            while next_id in used_ids:
                next_id += 1
            item["id"] = next_id
        used_ids.add(item["id"])
        next_id = max(next_id, item["id"] + 1)
        merged_deck.append(item)

    hist_map = {h["id"]: h for h in cloud["writingHistory"]}
    for h in local["writingHistory"]:
        if h["id"] not in hist_map:
            hist_map[h["id"]] = h
    merged_hist = sorted(hist_map.values(), key=lambda x: x["createdAt"], reverse=True)[:MAX_WRITING_HISTORY]

    merged_log: dict[str, dict[str, int]] = {}
    for dkey in set(cloud["dailyLog"].keys()) | set(local["dailyLog"].keys()):
        c_ent = cloud["dailyLog"].get(dkey, {"reviewed": 0, "correct": 0})
        l_ent = local["dailyLog"].get(dkey, {"reviewed": 0, "correct": 0})
        rev = max(c_ent["reviewed"], l_ent["reviewed"])
        cor = min(rev, max(c_ent["correct"], l_ent["correct"]))
        merged_log[dkey] = {"reviewed": rev, "correct": cor}
    if len(merged_log) > MAX_DAILY_LOG_DAYS:
        keep_keys = sorted(merged_log.keys(), reverse=True)[:MAX_DAILY_LOG_DAYS]
        merged_log = {k: merged_log[k] for k in keep_keys}

    has_cloud_goal = False
    if isinstance(cloud_state, dict) and cloud_state.get("updatedAt") is not None:
        raw_g = cloud_state.get("dailyGoal")
        if not isinstance(raw_g, bool) and isinstance(raw_g, (int, float)) and math.isfinite(raw_g):
            has_cloud_goal = 1 <= int(raw_g) <= 200
    merged_goal = cloud["dailyGoal"] if has_cloud_goal else local["dailyGoal"]

    cloud_cp = cloud.get("courseProgress") or {}
    local_cp = local.get("courseProgress") or {}
    merged_cp: dict[str, dict] = {}
    for cid in set(cloud_cp.keys()) | set(local_cp.keys()):
        c_p = cloud_cp.get(cid)
        l_p = local_cp.get(cid)
        if c_p and not l_p:
            merged_cp[cid] = dict(c_p)
        elif l_p and not c_p:
            merged_cp[cid] = dict(l_p)
        elif c_p and l_p:
            winner = l_p if (l_p["currentDay"], l_p["updatedAt"]) > (c_p["currentDay"], c_p["updatedAt"]) else c_p
            merged_done = sorted(set(c_p.get("completedDays") or []) | set(l_p.get("completedDays") or []))
            merged_done = [d for d in merged_done if 1 <= d <= winner["totalDays"]]
            merged_cp[cid] = {
                "mode": winner["mode"],
                "topics": list(winner["topics"]),
                "totalDays": winner["totalDays"],
                "currentDay": winner["currentDay"],
                "completedDays": merged_done,
                "updatedAt": max(c_p["updatedAt"], l_p["updatedAt"]),
            }

    merged_prefs = cloud.get("learningPrefs") or dict(DEFAULT_LEARNING_PREFS)
    if isinstance(local_state, dict) and isinstance(local_state.get("learningPrefs"), dict):
        merged_prefs = local.get("learningPrefs") or merged_prefs

    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    return {
        "deck": merged_deck,
        "streakCount": max(cloud["streakCount"], local["streakCount"]),
        "writingHistory": merged_hist,
        "dailyGoal": merged_goal,
        "dailyLog": merged_log,
        "courseProgress": merged_cp,
        "learningPrefs": merged_prefs,
        "updatedAt": now_iso,
    }


class DuplicateEmailError(ValueError):
    """Raised when attempting to create a user with an already registered email."""


class AccountConflictError(ValueError):
    """Raised when Google Sign-In collides with an unverified password account."""


class Database:
    def __init__(self, db_path: str):
        parent = os.path.dirname(os.path.abspath(db_path))
        if parent:
            os.makedirs(parent, exist_ok=True)
        self.db_path = db_path
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(db_path, check_same_thread=False, isolation_level=None)
        self._conn.row_factory = sqlite3.Row
        with self._lock:
            self._conn.execute("PRAGMA journal_mode=WAL;")
            self._conn.execute("PRAGMA synchronous=NORMAL;")
            self._conn.execute("PRAGMA foreign_keys=ON;")
            self._conn.execute("PRAGMA busy_timeout=5000;")
            self._init_schema()

    def _init_schema(self) -> None:
        self._conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT,
                display_name TEXT NOT NULL,
                google_sub TEXT UNIQUE,
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at INTEGER NOT NULL,
                created_at INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

            CREATE TABLE IF NOT EXISTS user_states (
                user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                deck_json TEXT NOT NULL,
                streak_count INTEGER NOT NULL DEFAULT 0,
                writing_history_json TEXT NOT NULL,
                daily_goal INTEGER NOT NULL DEFAULT 15,
                daily_log_json TEXT NOT NULL DEFAULT '{}',
                course_progress_json TEXT NOT NULL DEFAULT '{}',
                learning_prefs_json TEXT NOT NULL DEFAULT '{}',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ai_usage (
                actor_key TEXT NOT NULL,
                day_utc TEXT NOT NULL,
                used_count INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (actor_key, day_utc)
            );

            CREATE TABLE IF NOT EXISTS password_resets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                code_hash TEXT NOT NULL,
                expires_at INTEGER NOT NULL,
                used INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS support_tickets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                guest_key TEXT NOT NULL DEFAULT '',
                contact_email TEXT NOT NULL DEFAULT '',
                user_name TEXT NOT NULL DEFAULT '',
                category TEXT NOT NULL DEFAULT 'general',
                subject TEXT NOT NULL,
                message TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'open',
                admin_reply TEXT NOT NULL DEFAULT '',
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON support_tickets(user_id);
            CREATE INDEX IF NOT EXISTS idx_support_tickets_guest ON support_tickets(guest_key);
            CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status);

            CREATE TABLE IF NOT EXISTS ielts_rank_profiles (
                user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                rp INTEGER NOT NULL DEFAULT 0,
                band_estimate REAL NOT NULL DEFAULT 5.0,
                matches_played INTEGER NOT NULL DEFAULT 0,
                wins INTEGER NOT NULL DEFAULT 0,
                win_streak INTEGER NOT NULL DEFAULT 0,
                best_rp INTEGER NOT NULL DEFAULT 0,
                updated_at INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS friendships (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                addressee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                UNIQUE(requester_id, addressee_id)
            );
            CREATE INDEX IF NOT EXISTS idx_friendships_req ON friendships(requester_id);
            CREATE INDEX IF NOT EXISTS idx_friendships_add ON friendships(addressee_id);

            CREATE TABLE IF NOT EXISTS ielts_matches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                guest_key TEXT NOT NULL DEFAULT '',
                exam_id TEXT NOT NULL,
                exam_tier INTEGER NOT NULL DEFAULT 1,
                is_ranked INTEGER NOT NULL DEFAULT 0,
                started_at INTEGER NOT NULL,
                submitted_at INTEGER NOT NULL DEFAULT 0,
                duration_sec INTEGER NOT NULL DEFAULT 0,
                correct_count INTEGER NOT NULL DEFAULT 0,
                total_questions INTEGER NOT NULL DEFAULT 13,
                score_pct REAL NOT NULL DEFAULT 0,
                ghost_name TEXT NOT NULL DEFAULT '',
                ghost_correct INTEGER NOT NULL DEFAULT 0,
                ghost_duration_sec INTEGER NOT NULL DEFAULT 900,
                outcome TEXT NOT NULL DEFAULT '',
                rp_delta INTEGER NOT NULL DEFAULT 0,
                tab_switches INTEGER NOT NULL DEFAULT 0,
                answers_json TEXT NOT NULL DEFAULT '{}'
            );
            CREATE INDEX IF NOT EXISTS idx_ielts_matches_user ON ielts_matches(user_id, exam_id);
            CREATE INDEX IF NOT EXISTS idx_ielts_matches_exam ON ielts_matches(exam_id, submitted_at);
            """
        )
        cols = {row["name"] for row in self._conn.execute("PRAGMA table_info(user_states)").fetchall()}
        if "daily_goal" not in cols:
            self._conn.execute("ALTER TABLE user_states ADD COLUMN daily_goal INTEGER NOT NULL DEFAULT 15")
        if "daily_log_json" not in cols:
            self._conn.execute("ALTER TABLE user_states ADD COLUMN daily_log_json TEXT NOT NULL DEFAULT '{}'")
        if "course_progress_json" not in cols:
            self._conn.execute("ALTER TABLE user_states ADD COLUMN course_progress_json TEXT NOT NULL DEFAULT '{}'")
        if "learning_prefs_json" not in cols:
            self._conn.execute("ALTER TABLE user_states ADD COLUMN learning_prefs_json TEXT NOT NULL DEFAULT '{}'")
        user_cols = {row["name"] for row in self._conn.execute("PRAGMA table_info(users)").fetchall()}
        if "avatar_url" not in user_cols:
            self._conn.execute("ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''")
        if "role" not in user_cols:
            self._conn.execute("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'")
        if "plan" not in user_cols:
            self._conn.execute("ALTER TABLE users ADD COLUMN plan TEXT NOT NULL DEFAULT 'free'")
        if "is_banned" not in user_cols:
            self._conn.execute("ALTER TABLE users ADD COLUMN is_banned INTEGER NOT NULL DEFAULT 0")

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    @staticmethod
    def _row_to_user(row: Optional[sqlite3.Row]) -> Optional[dict]:
        if row is None:
            return None
        keys = set(row.keys())
        return {
            "id": int(row["id"]),
            "email": row["email"],
            "passwordHash": row["password_hash"],
            "displayName": row["display_name"],
            "googleSub": row["google_sub"],
            "avatarUrl": row["avatar_url"] if "avatar_url" in keys and row["avatar_url"] else "",
            "role": str(row["role"] or "user") if "role" in keys else "user",
            "plan": str(row["plan"] or "free") if "plan" in keys else "free",
            "isBanned": bool(int(row["is_banned"] or 0)) if "is_banned" in keys else False,
            "createdAt": int(row["created_at"]),
        }

    def create_user(
        self,
        email: str,
        password_hash: Optional[str],
        display_name: str,
        google_sub: Optional[str] = None,
    ) -> dict:
        norm_email = email.strip().lower()
        clean_name = (display_name or norm_email.split("@")[0]).strip()[:80]
        now_ts = int(time.time())
        with self._lock:
            try:
                cur = self._conn.execute(
                    """
                    INSERT INTO users (email, password_hash, display_name, google_sub, created_at)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (norm_email, password_hash, clean_name, google_sub, now_ts),
                )
                uid = int(cur.lastrowid)
                row = self._conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
                return self._row_to_user(row)
            except sqlite3.IntegrityError as exc:
                raise DuplicateEmailError("Email này đã được đăng ký.") from exc

    def get_user_by_email(self, email: str) -> Optional[dict]:
        norm_email = email.strip().lower()
        with self._lock:
            row = self._conn.execute("SELECT * FROM users WHERE email = ?", (norm_email,)).fetchone()
            return self._row_to_user(row)

    def get_user_by_id(self, user_id: int) -> Optional[dict]:
        with self._lock:
            row = self._conn.execute("SELECT * FROM users WHERE id = ?", (int(user_id),)).fetchone()
            return self._row_to_user(row)

    def create_password_reset_code(self, user_id: int, code_hash: str, ttl_sec: int = 900) -> None:
        now = int(time.time())
        with self._lock:
            self._conn.execute("DELETE FROM password_resets WHERE user_id = ? OR expires_at < ?", (int(user_id), now))
            self._conn.execute(
                "INSERT INTO password_resets (user_id, code_hash, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)",
                (int(user_id), str(code_hash), now + max(60, int(ttl_sec)), now),
            )

    def consume_password_reset_code(self, email: str, code_hash: str, new_password_hash: str) -> bool:
        now = int(time.time())
        norm_email = email.strip().lower()
        with self._lock:
            u = self._conn.execute("SELECT id FROM users WHERE email = ?", (norm_email,)).fetchone()
            if not u:
                return False
            uid = int(u["id"])
            row = self._conn.execute(
                """
                SELECT id FROM password_resets
                WHERE user_id = ? AND code_hash = ? AND used = 0 AND expires_at >= ?
                ORDER BY id DESC LIMIT 1
                """,
                (uid, str(code_hash), now),
            ).fetchone()
            if not row:
                return False
            self._conn.execute("UPDATE password_resets SET used = 1 WHERE id = ?", (int(row["id"]),))
            self._conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (str(new_password_hash), uid))
            self._conn.execute("DELETE FROM sessions WHERE user_id = ?", (uid,))
            return True

    def ensure_admin_user(
        self,
        email: str,
        password_hash: str,
        display_name: str = "Quản trị viên",
        force_password: bool = False,
    ) -> dict:
        norm_email = email.strip().lower()
        clean_name = (display_name or "Quản trị viên").strip()[:80] or "Quản trị viên"
        now_ts = int(time.time())
        with self._lock:
            row = self._conn.execute("SELECT * FROM users WHERE email = ?", (norm_email,)).fetchone()
            if row is not None:
                uid = int(row["id"])
                if password_hash and (force_password or not row["password_hash"]):
                    self._conn.execute(
                        "UPDATE users SET role = 'admin', plan = 'pro', is_banned = 0, password_hash = ? WHERE id = ?",
                        (password_hash, uid),
                    )
                else:
                    self._conn.execute(
                        "UPDATE users SET role = 'admin', plan = 'pro', is_banned = 0 WHERE id = ?",
                        (uid,),
                    )
                updated = self._conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
                return self._row_to_user(updated)
            cur = self._conn.execute(
                """
                INSERT INTO users (email, password_hash, display_name, google_sub, role, plan, is_banned, created_at)
                VALUES (?, ?, ?, NULL, 'admin', 'pro', 0, ?)
                """,
                (norm_email, password_hash, clean_name, now_ts),
            )
            uid = int(cur.lastrowid)
            created = self._conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
            return self._row_to_user(created)

    def list_users_for_admin(
        self,
        day_utc: str,
        search: str = "",
        plan_filter: str = "",
        status_filter: str = "",
    ) -> dict:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT
                    u.*,
                    us.deck_json,
                    us.updated_at AS last_active_at,
                    COALESCE(au.used_count, 0) AS ai_used_today
                FROM users u
                LEFT JOIN user_states us ON us.user_id = u.id
                LEFT JOIN ai_usage au ON au.actor_key = ('user:' || u.id) AND au.day_utc = ?
                ORDER BY (CASE WHEN u.role = 'admin' THEN 0 ELSE 1 END), u.created_at DESC, u.id DESC
                """,
                (day_utc,),
            ).fetchall()
            open_row = self._conn.execute(
                "SELECT COUNT(*) AS cnt FROM support_tickets WHERE status = 'open'"
            ).fetchone()
            open_tickets = int(open_row["cnt"]) if open_row else 0

        all_users: list[dict] = []
        total_pro = 0
        total_banned = 0
        total_words = 0
        total_ai = 0

        for row in rows:
            u = self._row_to_user(row)
            if not u:
                continue
            word_count = 0
            raw_deck = row["deck_json"]
            if raw_deck:
                try:
                    parsed_deck = json.loads(raw_deck)
                    if isinstance(parsed_deck, list):
                        word_count = len(parsed_deck)
                except (TypeError, ValueError):
                    word_count = 0
            ai_used = int(row["ai_used_today"] or 0)
            last_active = row["last_active_at"] if row["last_active_at"] else None

            if u["plan"] == "pro":
                total_pro += 1
            if u["isBanned"]:
                total_banned += 1
            total_words += word_count
            total_ai += ai_used

            all_users.append(
                {
                    "id": u["id"],
                    "email": u["email"],
                    "displayName": u["displayName"],
                    "avatarUrl": u["avatarUrl"],
                    "role": u["role"],
                    "plan": u["plan"],
                    "isBanned": u["isBanned"],
                    "createdAt": u["createdAt"],
                    "wordCount": word_count,
                    "lastActiveAt": last_active,
                    "aiUsedToday": ai_used,
                }
            )

        q = (search or "").strip().lower()
        pf = (plan_filter or "").strip().lower()
        sf = (status_filter or "").strip().lower()

        filtered: list[dict] = []
        for item in all_users:
            if q and q not in item["email"].lower() and q not in item["displayName"].lower():
                continue
            if pf in ("free", "pro") and item["plan"] != pf:
                continue
            if sf == "active" and item["isBanned"]:
                continue
            if sf == "banned" and not item["isBanned"]:
                continue
            filtered.append(item)

        return {
            "summary": {
                "totalUsers": len(all_users),
                "proUsers": total_pro,
                "bannedUsers": total_banned,
                "totalWords": total_words,
                "totalAiUsedToday": total_ai,
                "openTickets": open_tickets,
            },
            "users": filtered,
        }

    def set_user_plan(self, user_id: int, plan: str) -> Optional[dict]:
        clean_plan = (plan or "").strip().lower()
        if clean_plan not in ("free", "pro"):
            raise ValueError("Gói tài khoản không hợp lệ.")
        with self._lock:
            uid = int(user_id)
            row = self._conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
            if row is None:
                return None
            self._conn.execute("UPDATE users SET plan = ? WHERE id = ?", (clean_plan, uid))
            updated = self._conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
            return self._row_to_user(updated)

    def set_user_banned(self, user_id: int, is_banned: bool) -> Optional[dict]:
        banned_int = 1 if is_banned else 0
        with self._lock:
            uid = int(user_id)
            row = self._conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
            if row is None:
                return None
            self._conn.execute("UPDATE users SET is_banned = ? WHERE id = ?", (banned_int, uid))
            if is_banned:
                self._conn.execute("DELETE FROM sessions WHERE user_id = ?", (uid,))
            updated = self._conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
            return self._row_to_user(updated)

    def delete_user_account(self, user_id: int) -> bool:
        with self._lock:
            uid = int(user_id)
            self._conn.execute("DELETE FROM ai_usage WHERE actor_key = ?", (f"user:{uid}",))
            cur = self._conn.execute("DELETE FROM users WHERE id = ?", (uid,))
            return cur.rowcount > 0

    def update_user_profile(
        self,
        user_id: int,
        display_name: Optional[str] = None,
        avatar_url: Optional[str] = None,
    ) -> Optional[dict]:
        with self._lock:
            row = self._conn.execute("SELECT * FROM users WHERE id = ?", (int(user_id),)).fetchone()
            if row is None:
                return None
            new_name = row["display_name"]
            if display_name is not None:
                cleaned = str(display_name).strip()[:60]
                if cleaned:
                    new_name = cleaned
            new_avatar = row["avatar_url"] if "avatar_url" in row.keys() and row["avatar_url"] else ""
            if avatar_url is not None:
                av = str(avatar_url).strip()
                if av == "" or av.startswith("preset:") or (av.startswith("data:image/") and len(av) <= 65536):
                    new_avatar = av
            self._conn.execute(
                "UPDATE users SET display_name = ?, avatar_url = ? WHERE id = ?",
                (new_name, new_avatar, int(user_id)),
            )
            updated = self._conn.execute("SELECT * FROM users WHERE id = ?", (int(user_id),)).fetchone()
            return self._row_to_user(updated)

    def get_user_by_google_sub(self, google_sub: str) -> Optional[dict]:
        with self._lock:
            row = self._conn.execute("SELECT * FROM users WHERE google_sub = ?", (google_sub,)).fetchone()
            return self._row_to_user(row)

    def upsert_google_user(self, google_sub: str, email: str, display_name: str) -> dict:
        norm_email = email.strip().lower()
        clean_name = (display_name or norm_email.split("@")[0]).strip()[:80]
        with self._lock:
            by_sub = self.get_user_by_google_sub(google_sub)
            if by_sub:
                return by_sub
            by_email = self.get_user_by_email(norm_email)
            if by_email:
                existing_sub = (by_email.get("googleSub") or "").strip()
                if existing_sub and existing_sub != google_sub:
                    raise AccountConflictError(
                        "Email này đã được liên kết với một tài khoản Google khác."
                    )
                self._conn.execute(
                    "UPDATE users SET google_sub = ? WHERE id = ?",
                    (google_sub, by_email["id"]),
                )
                return self.get_user_by_id(by_email["id"])
            return self.create_user(norm_email, None, clean_name, google_sub=google_sub)

    def create_session(self, user_id: int, token_hash: str, expires_at: int) -> None:
        now_ts = int(time.time())
        with self._lock:
            self._conn.execute(
                "INSERT OR REPLACE INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
                (token_hash, user_id, int(expires_at), now_ts),
            )

    def get_user_by_session_hash(self, token_hash: str, now_ts: Optional[int] = None) -> Optional[dict]:
        if not token_hash:
            return None
        check_ts = int(time.time()) if now_ts is None else int(now_ts)
        with self._lock:
            row = self._conn.execute(
                """
                SELECT u.* FROM sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token_hash = ? AND s.expires_at > ?
                """,
                (token_hash, check_ts),
            ).fetchone()
            return self._row_to_user(row)

    def delete_session(self, token_hash: str) -> None:
        if not token_hash:
            return
        with self._lock:
            self._conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))

    def get_vocab_state(self, user_id: int) -> dict:
        with self._lock:
            row = self._conn.execute(
                "SELECT deck_json, streak_count, writing_history_json, daily_goal, daily_log_json, course_progress_json, learning_prefs_json, updated_at FROM user_states WHERE user_id = ?",
                (user_id,),
            ).fetchone()
            if row is None:
                return {
                    "deck": [],
                    "streakCount": 0,
                    "writingHistory": [],
                    "dailyGoal": DEFAULT_DAILY_GOAL,
                    "dailyLog": {},
                    "courseProgress": {},
                    "learningPrefs": dict(DEFAULT_LEARNING_PREFS),
                    "updatedAt": None,
                }
            return sanitize_vocab_state(
                {
                    "deck": json.loads(row["deck_json"]),
                    "streakCount": int(row["streak_count"]),
                    "writingHistory": json.loads(row["writing_history_json"]),
                    "dailyGoal": int(row["daily_goal"]) if row["daily_goal"] is not None else DEFAULT_DAILY_GOAL,
                    "dailyLog": json.loads(row["daily_log_json"] or "{}"),
                    "courseProgress": json.loads(row["course_progress_json"] or "{}"),
                    "learningPrefs": json.loads(row["learning_prefs_json"] or "{}"),
                    "updatedAt": row["updated_at"],
                }
            )

    def save_vocab_state(self, user_id: int, state: dict) -> dict:
        has_course_progress = isinstance(state, dict) and "courseProgress" in state and state.get("courseProgress") is not None
        has_learning_prefs = isinstance(state, dict) and "learningPrefs" in state and state.get("learningPrefs") is not None
        clean = sanitize_vocab_state(state)
        now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
        clean["updatedAt"] = now_iso
        with self._lock:
            if not has_course_progress or not has_learning_prefs:
                existing = self._conn.execute(
                    "SELECT course_progress_json, learning_prefs_json FROM user_states WHERE user_id = ?",
                    (user_id,),
                ).fetchone()
                if existing:
                    if not has_course_progress and existing["course_progress_json"]:
                        try:
                            clean["courseProgress"] = _sanitize_course_progress(json.loads(existing["course_progress_json"]))
                        except (TypeError, ValueError):
                            pass
                    if not has_learning_prefs and existing["learning_prefs_json"]:
                        try:
                            clean["learningPrefs"] = _sanitize_learning_prefs(json.loads(existing["learning_prefs_json"]))
                        except (TypeError, ValueError):
                            pass
            self._conn.execute(
                """
                INSERT INTO user_states (user_id, deck_json, streak_count, writing_history_json, daily_goal, daily_log_json, course_progress_json, learning_prefs_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id) DO UPDATE SET
                    deck_json = excluded.deck_json,
                    streak_count = excluded.streak_count,
                    writing_history_json = excluded.writing_history_json,
                    daily_goal = excluded.daily_goal,
                    daily_log_json = excluded.daily_log_json,
                    course_progress_json = excluded.course_progress_json,
                    learning_prefs_json = excluded.learning_prefs_json,
                    updated_at = excluded.updated_at
                """,
                (
                    user_id,
                    json.dumps(clean["deck"], ensure_ascii=False),
                    clean["streakCount"],
                    json.dumps(clean["writingHistory"], ensure_ascii=False),
                    clean["dailyGoal"],
                    json.dumps(clean["dailyLog"], ensure_ascii=False),
                    json.dumps(clean["courseProgress"], ensure_ascii=False),
                    json.dumps(clean["learningPrefs"], ensure_ascii=False),
                    now_iso,
                ),
            )
        return clean

    def get_ai_usage(self, actor_key: str, day_utc: str) -> int:
        with self._lock:
            row = self._conn.execute(
                "SELECT used_count FROM ai_usage WHERE actor_key = ? AND day_utc = ?",
                (actor_key, day_utc),
            ).fetchone()
            return int(row["used_count"]) if row else 0

    def try_reserve_ai_quota(self, actor_key: str, day_utc: str, limit: int) -> tuple[bool, int]:
        max_limit = max(0, int(limit))
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                self._conn.execute(
                    "INSERT OR IGNORE INTO ai_usage (actor_key, day_utc, used_count) VALUES (?, ?, 0)",
                    (actor_key, day_utc),
                )
                cur = self._conn.execute(
                    """
                    UPDATE ai_usage
                    SET used_count = used_count + 1
                    WHERE actor_key = ? AND day_utc = ? AND used_count < ?
                    """,
                    (actor_key, day_utc, max_limit),
                )
                updated = cur.rowcount == 1
                row = self._conn.execute(
                    "SELECT used_count FROM ai_usage WHERE actor_key = ? AND day_utc = ?",
                    (actor_key, day_utc),
                ).fetchone()
                used = int(row["used_count"]) if row else 0
                self._conn.execute("COMMIT")
                return updated, used
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def release_ai_quota(self, actor_key: str, day_utc: str) -> int:
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                self._conn.execute(
                    """
                    UPDATE ai_usage
                    SET used_count = CASE WHEN used_count > 0 THEN used_count - 1 ELSE 0 END
                    WHERE actor_key = ? AND day_utc = ?
                    """,
                    (actor_key, day_utc),
                )
                row = self._conn.execute(
                    "SELECT used_count FROM ai_usage WHERE actor_key = ? AND day_utc = ?",
                    (actor_key, day_utc),
                ).fetchone()
                used = int(row["used_count"]) if row else 0
                self._conn.execute("COMMIT")
                return used
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    @staticmethod
    def _row_to_ticket(row: sqlite3.Row) -> dict:
        return {
            "id": int(row["id"]),
            "userId": int(row["user_id"]) if row["user_id"] is not None else None,
            "contactEmail": str(row["contact_email"] or ""),
            "userName": str(row["user_name"] or ""),
            "category": str(row["category"] or "general"),
            "subject": str(row["subject"] or ""),
            "message": str(row["message"] or ""),
            "status": str(row["status"] or "open"),
            "adminReply": str(row["admin_reply"] or ""),
            "createdAt": int(row["created_at"] or 0),
            "updatedAt": int(row["updated_at"] or 0),
        }

    def create_support_ticket(
        self,
        *,
        user_id: Optional[int],
        guest_key: str,
        contact_email: str,
        user_name: str,
        category: str,
        subject: str,
        message: str,
    ) -> dict:
        now = int(time.time())
        clean_cat = category if category in ("bug", "account", "feature", "billing", "general") else "general"
        with self._lock:
            cur = self._conn.execute(
                """
                INSERT INTO support_tickets (
                    user_id, guest_key, contact_email, user_name, category,
                    subject, message, status, admin_reply, created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, 'open', '', ?, ?)
                """,
                (
                    user_id,
                    guest_key[:120],
                    contact_email[:160],
                    user_name[:80],
                    clean_cat,
                    subject[:160],
                    message[:3000],
                    now,
                    now,
                ),
            )
            row = self._conn.execute(
                "SELECT * FROM support_tickets WHERE id = ?",
                (cur.lastrowid,),
            ).fetchone()
            return self._row_to_ticket(row)

    def list_user_support_tickets(
        self,
        *,
        user_id: Optional[int],
        guest_key: str,
        status: Optional[str] = None,
    ) -> list[dict]:
        valid_status = status if status in ("open", "resolved", "closed") else None
        with self._lock:
            clauses: list[str] = []
            params: list[Any] = []
            if user_id is not None and guest_key:
                clauses.append("(user_id = ? OR guest_key = ?)")
                params.extend([user_id, guest_key])
            elif user_id is not None:
                clauses.append("user_id = ?")
                params.append(user_id)
            elif guest_key:
                clauses.append("guest_key = ?")
                params.append(guest_key)
            else:
                return []
            if valid_status:
                clauses.append("status = ?")
                params.append(valid_status)
            sql = f"SELECT * FROM support_tickets WHERE {' AND '.join(clauses)} ORDER BY created_at DESC, id DESC LIMIT 100"
            rows = self._conn.execute(sql, tuple(params)).fetchall()
            return [self._row_to_ticket(r) for r in rows]

    def list_all_support_tickets(self, status: Optional[str] = None, limit: int = 200) -> list[dict]:
        valid_status = status if status in ("open", "resolved", "closed") else None
        max_rows = max(1, min(500, int(limit)))
        with self._lock:
            if valid_status:
                rows = self._conn.execute(
                    "SELECT * FROM support_tickets WHERE status = ? ORDER BY created_at DESC, id DESC LIMIT ?",
                    (valid_status, max_rows),
                ).fetchall()
            else:
                rows = self._conn.execute(
                    "SELECT * FROM support_tickets ORDER BY created_at DESC, id DESC LIMIT ?",
                    (max_rows,),
                ).fetchall()
            return [self._row_to_ticket(r) for r in rows]

    def update_support_ticket_admin(
        self,
        ticket_id: int,
        *,
        status: Optional[str] = None,
        admin_reply: Optional[str] = None,
    ) -> Optional[dict]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM support_tickets WHERE id = ?",
                (int(ticket_id),),
            ).fetchone()
            if not row:
                return None
            new_status = status if status in ("open", "resolved", "closed") else str(row["status"])
            new_reply = str(admin_reply)[:3000] if admin_reply is not None else str(row["admin_reply"])
            now = int(time.time())
            self._conn.execute(
                """
                UPDATE support_tickets
                SET status = ?, admin_reply = ?, updated_at = ?
                WHERE id = ?
                """,
                (new_status, new_reply, now, int(ticket_id)),
            )
            updated = self._conn.execute(
                "SELECT * FROM support_tickets WHERE id = ?",
                (int(ticket_id),),
            ).fetchone()
            return self._row_to_ticket(updated) if updated else None

    # ---- IELTS Reading Solo Rank Arena ----

    def get_arena_global_rank(self, user_id: int) -> Optional[int]:
        with self._lock:
            row = self._conn.execute(
                "SELECT rp, band_estimate, wins FROM ielts_rank_profiles WHERE user_id = ?",
                (int(user_id),),
            ).fetchone()
            if not row:
                return None
            higher = self._conn.execute(
                """
                SELECT COUNT(*) AS cnt FROM ielts_rank_profiles p
                JOIN users u ON u.id = p.user_id
                WHERE u.is_banned = 0
                  AND (
                    p.rp > ?
                    OR (p.rp = ? AND p.band_estimate > ?)
                    OR (p.rp = ? AND p.band_estimate = ? AND p.wins > ?)
                  )
                """,
                (row["rp"], row["rp"], row["band_estimate"], row["rp"], row["band_estimate"], row["wins"]),
            ).fetchone()
            return int(higher["cnt"]) + 1 if higher else 1

    def get_arena_profile(self, user_id: int) -> dict:
        uid = int(user_id)
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM ielts_rank_profiles WHERE user_id = ?",
                (uid,),
            ).fetchone()
            played_rows = self._conn.execute(
                "SELECT DISTINCT exam_id FROM ielts_matches WHERE user_id = ? AND is_ranked = 1 AND submitted_at > 0",
                (uid,),
            ).fetchall()
            recent_rows = self._conn.execute(
                """
                SELECT id, exam_id, exam_tier, is_ranked, submitted_at, duration_sec,
                       correct_count, total_questions, score_pct, ghost_name,
                       ghost_correct, ghost_duration_sec, outcome, rp_delta
                FROM ielts_matches
                WHERE user_id = ? AND submitted_at > 0
                ORDER BY submitted_at DESC, id DESC
                LIMIT 25
                """,
                (uid,),
            ).fetchall()
        global_rank = self.get_arena_global_rank(uid) if row else None
        return {
            "rp": int(row["rp"]) if row else 0,
            "bandEstimate": float(row["band_estimate"]) if row else 5.0,
            "matchesPlayed": int(row["matches_played"]) if row else 0,
            "wins": int(row["wins"]) if row else 0,
            "winStreak": int(row["win_streak"]) if row else 0,
            "bestRp": int(row["best_rp"]) if row else 0,
            "globalRank": global_rank,
            "playedRankedIds": [str(r["exam_id"]) for r in played_rows],
            "recentMatches": [
                {
                    "id": int(r["id"]),
                    "examId": str(r["exam_id"]),
                    "examTier": int(r["exam_tier"]),
                    "isRanked": bool(r["is_ranked"]),
                    "submittedAt": int(r["submitted_at"]),
                    "durationSec": int(r["duration_sec"]),
                    "correctCount": int(r["correct_count"]),
                    "totalQuestions": int(r["total_questions"]),
                    "scorePct": float(r["score_pct"]),
                    "ghostName": str(r["ghost_name"] or ""),
                    "ghostCorrect": int(r["ghost_correct"]),
                    "ghostDurationSec": int(r["ghost_duration_sec"]),
                    "outcome": str(r["outcome"] or ""),
                    "rpDelta": int(r["rp_delta"]),
                }
                for r in recent_rows
            ],
        }

    def pick_real_ghost_match(self, exam_id: str, exclude_user_id: Optional[int] = None) -> Optional[dict]:
        with self._lock:
            if exclude_user_id is not None:
                row = self._conn.execute(
                    """
                    SELECT m.correct_count, m.duration_sec, u.display_name
                    FROM ielts_matches m
                    JOIN users u ON u.id = m.user_id
                    WHERE m.exam_id = ? AND m.submitted_at > 0 AND m.duration_sec >= 120
                      AND m.user_id != ? AND u.is_banned = 0
                    ORDER BY RANDOM()
                    LIMIT 1
                    """,
                    (exam_id, int(exclude_user_id)),
                ).fetchone()
            else:
                row = self._conn.execute(
                    """
                    SELECT m.correct_count, m.duration_sec, u.display_name
                    FROM ielts_matches m
                    JOIN users u ON u.id = m.user_id
                    WHERE m.exam_id = ? AND m.submitted_at > 0 AND m.duration_sec >= 120
                      AND u.is_banned = 0
                    ORDER BY RANDOM()
                    LIMIT 1
                    """,
                    (exam_id,),
                ).fetchone()
            if not row:
                return None
            return {
                "name": str(row["display_name"] or "Học viên"),
                "correct": int(row["correct_count"]),
                "durationSec": int(row["duration_sec"]),
                "isBenchmark": False,
            }

    def create_arena_match(
        self,
        *,
        user_id: Optional[int],
        guest_key: str,
        exam_id: str,
        exam_tier: int,
        is_ranked: bool,
        total_questions: int,
        ghost_name: str,
        ghost_correct: int,
        ghost_duration_sec: int,
    ) -> dict:
        now = int(time.time())
        with self._lock:
            cur = self._conn.execute(
                """
                INSERT INTO ielts_matches (
                    user_id, guest_key, exam_id, exam_tier, is_ranked, started_at,
                    submitted_at, total_questions, ghost_name, ghost_correct, ghost_duration_sec
                )
                VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    guest_key[:120],
                    exam_id[:40],
                    int(exam_tier),
                    1 if is_ranked else 0,
                    now,
                    int(total_questions),
                    ghost_name[:80],
                    int(ghost_correct),
                    int(ghost_duration_sec),
                ),
            )
            return self.get_arena_match(int(cur.lastrowid))

    def get_arena_match(self, match_id: int) -> Optional[dict]:
        with self._lock:
            row = self._conn.execute("SELECT * FROM ielts_matches WHERE id = ?", (int(match_id),)).fetchone()
            if not row:
                return None
            raw_answers_json = row["answers_json"] or "{}"
            try:
                parsed_answers = json.loads(raw_answers_json)
                if not isinstance(parsed_answers, dict):
                    parsed_answers = {}
            except Exception:
                parsed_answers = {}
            return {
                "id": int(row["id"]),
                "userId": int(row["user_id"]) if row["user_id"] is not None else None,
                "guestKey": str(row["guest_key"] or ""),
                "examId": str(row["exam_id"]),
                "examTier": int(row["exam_tier"]),
                "isRanked": bool(row["is_ranked"]),
                "startedAt": int(row["started_at"]),
                "submittedAt": int(row["submitted_at"]),
                "durationSec": int(row["duration_sec"]),
                "correctCount": int(row["correct_count"]),
                "totalQuestions": int(row["total_questions"]),
                "scorePct": float(row["score_pct"]),
                "ghostName": str(row["ghost_name"] or ""),
                "ghostCorrect": int(row["ghost_correct"]),
                "ghostDurationSec": int(row["ghost_duration_sec"]),
                "outcome": str(row["outcome"] or ""),
                "rpDelta": int(row["rp_delta"]),
                "tabSwitches": int(row["tab_switches"]),
                "answers": parsed_answers,
            }

    def complete_arena_match(
        self,
        match_id: int,
        *,
        duration_sec: int,
        correct_count: int,
        score_pct: float,
        outcome: str,
        rp_delta: int,
        match_band: float,
        tab_switches: int,
        answers_obj: dict,
    ) -> Optional[dict]:
        now = int(time.time())
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                cur = self._conn.execute(
                    """
                    UPDATE ielts_matches
                    SET submitted_at = ?, duration_sec = ?, correct_count = ?, score_pct = ?,
                        outcome = ?, rp_delta = ?, tab_switches = ?, answers_json = ?
                    WHERE id = ? AND submitted_at = 0
                    """,
                    (
                        now,
                        int(duration_sec),
                        int(correct_count),
                        float(score_pct),
                        str(outcome),
                        int(rp_delta),
                        int(tab_switches),
                        json.dumps(answers_obj, ensure_ascii=False)[:20000],
                        int(match_id),
                    ),
                )
                if cur.rowcount != 1:
                    self._conn.execute("ROLLBACK")
                    return None
                m_row = self._conn.execute("SELECT * FROM ielts_matches WHERE id = ?", (int(match_id),)).fetchone()
                uid = m_row["user_id"]
                is_ranked = bool(m_row["is_ranked"])
                if uid is not None and is_ranked:
                    prof = self._conn.execute(
                        "SELECT * FROM ielts_rank_profiles WHERE user_id = ?",
                        (int(uid),),
                    ).fetchone()
                    old_rp = int(prof["rp"]) if prof else 0
                    old_band = float(prof["band_estimate"]) if prof else 5.0
                    old_played = int(prof["matches_played"]) if prof else 0
                    old_wins = int(prof["wins"]) if prof else 0
                    old_streak = int(prof["win_streak"]) if prof else 0
                    old_best = int(prof["best_rp"]) if prof else 0

                    new_rp = max(0, old_rp + int(rp_delta))
                    new_played = old_played + 1
                    is_win = outcome in ("win", "tie_win")
                    new_wins = old_wins + (1 if is_win else 0)
                    new_streak = (old_streak + 1) if is_win else 0
                    new_best = max(old_best, new_rp)
                    # Smooth weighted Band estimate
                    new_band = float(match_band) if old_played == 0 else round(((old_band * 0.7 + float(match_band) * 0.3) * 2)) / 2

                    self._conn.execute(
                        """
                        INSERT INTO ielts_rank_profiles (
                            user_id, rp, band_estimate, matches_played, wins, win_streak, best_rp, updated_at
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(user_id) DO UPDATE SET
                            rp = excluded.rp,
                            band_estimate = excluded.band_estimate,
                            matches_played = excluded.matches_played,
                            wins = excluded.wins,
                            win_streak = excluded.win_streak,
                            best_rp = excluded.best_rp,
                            updated_at = excluded.updated_at
                        """,
                        (int(uid), new_rp, new_band, new_played, new_wins, new_streak, new_best, now),
                    )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.get_arena_match(match_id)

    def get_arena_leaderboard(self, limit: int = 100) -> list[dict]:
        max_rows = max(1, min(100, int(limit)))
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT p.user_id, u.display_name, p.rp, p.band_estimate, p.matches_played, p.wins, p.win_streak
                FROM ielts_rank_profiles p
                JOIN users u ON u.id = p.user_id
                WHERE u.is_banned = 0 AND p.matches_played > 0
                ORDER BY p.rp DESC, p.band_estimate DESC, p.wins DESC, p.updated_at ASC
                LIMIT ?
                """,
                (max_rows,),
            ).fetchall()
        out = []
        for idx, r in enumerate(rows, start=1):
            out.append({
                "rankPos": idx,
                "userId": int(r["user_id"]),
                "displayName": str(r["display_name"] or "Học viên"),
                "rp": int(r["rp"]),
                "bandEstimate": float(r["band_estimate"]),
                "matchesPlayed": int(r["matches_played"]),
                "wins": int(r["wins"]),
                "winStreak": int(r["win_streak"]),
            })
        return out

    def send_friend_request(self, requester_id: int, target_user_id: int) -> tuple[bool, str]:
        req_id = int(requester_id)
        tgt_id = int(target_user_id)
        if req_id == tgt_id:
            return False, "Bạn không thể tự kết bạn với chính mình."
        now = int(time.time())
        with self._lock:
            target = self._conn.execute(
                "SELECT id, display_name, is_banned FROM users WHERE id = ?",
                (tgt_id,),
            ).fetchone()
            if not target or int(target["is_banned"] or 0):
                return False, f"Không tìm thấy người chơi với mã ID #{tgt_id}."
            existing = self._conn.execute(
                """
                SELECT id, requester_id, addressee_id, status FROM friendships
                WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)
                """,
                (req_id, tgt_id, tgt_id, req_id),
            ).fetchone()
            if existing:
                if existing["status"] == "accepted":
                    return False, f"Bạn và {target['display_name']} đã là bạn bè."
                if int(existing["requester_id"]) == tgt_id:
                    self._conn.execute(
                        "UPDATE friendships SET status = 'accepted', updated_at = ? WHERE id = ?",
                        (now, existing["id"]),
                    )
                    self._conn.commit()
                    return True, f"Đã chấp nhận lời mời từ {target['display_name']}!"
                return False, f"Bạn đã gửi lời mời kết bạn tới #{tgt_id} trước đó."
            self._conn.execute(
                "INSERT INTO friendships (requester_id, addressee_id, status, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?)",
                (req_id, tgt_id, now, now),
            )
            self._conn.commit()
            return True, f"Đã gửi lời mời kết bạn tới {target['display_name']} (#{tgt_id})."

    def respond_friend_request(self, user_id: int, requester_id: int, accept: bool) -> tuple[bool, str]:
        uid = int(user_id)
        rid = int(requester_id)
        now = int(time.time())
        with self._lock:
            row = self._conn.execute(
                "SELECT id FROM friendships WHERE requester_id = ? AND addressee_id = ? AND status = 'pending'",
                (rid, uid),
            ).fetchone()
            if not row:
                return False, "Không tìm thấy lời mời kết bạn."
            if accept:
                self._conn.execute(
                    "UPDATE friendships SET status = 'accepted', updated_at = ? WHERE id = ?",
                    (now, row["id"]),
                )
                msg = "Đã chấp nhận lời mời kết bạn."
            else:
                self._conn.execute("DELETE FROM friendships WHERE id = ?", (row["id"],))
                msg = "Đã từ chối lời mời kết bạn."
            self._conn.commit()
            return True, msg

    def remove_friend(self, user_id: int, friend_id: int) -> bool:
        uid = int(user_id)
        fid = int(friend_id)
        with self._lock:
            cur = self._conn.execute(
                "DELETE FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)",
                (uid, fid, fid, uid),
            )
            self._conn.commit()
            return cur.rowcount > 0

    def list_friends_and_requests(self, user_id: int) -> dict:
        uid = int(user_id)
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT f.requester_id, f.addressee_id, f.status,
                       u.id AS peer_id, u.display_name,
                       COALESCE(p.rp, 0) AS rp,
                       COALESCE(p.band_estimate, 5.0) AS band_estimate,
                       COALESCE(p.wins, 0) AS wins
                FROM friendships f
                JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
                LEFT JOIN ielts_rank_profiles p ON p.user_id = u.id
                WHERE (f.requester_id = ? OR f.addressee_id = ?) AND u.is_banned = 0
                ORDER BY f.updated_at DESC
                """,
                (uid, uid, uid),
            ).fetchall()
        friends, incoming, outgoing = [], [], []
        for r in rows:
            item = {
                "userId": int(r["peer_id"]),
                "displayName": str(r["display_name"] or "Học viên"),
                "rp": int(r["rp"]),
                "bandEstimate": float(r["band_estimate"]),
                "wins": int(r["wins"]),
            }
            if r["status"] == "accepted":
                friends.append(item)
            elif int(r["addressee_id"]) == uid:
                incoming.append(item)
            else:
                outgoing.append(item)
        return {"friends": friends, "incoming": incoming, "outgoing": outgoing}


def open_database(data_dir: str, database_url: str = ""):
    """Open PostgreSQL if DATABASE_URL is configured, else local SQLite."""
    clean_url = (database_url or "").strip()
    if clean_url.startswith(("postgres://", "postgresql://")):
        from backend.pg_db import PostgresDatabase

        return PostgresDatabase(clean_url)
    return Database(os.path.join(data_dir, "vocabdaily.db"))
