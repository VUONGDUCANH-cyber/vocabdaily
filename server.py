import dataclasses
import datetime
import email.message
import gzip
import hashlib
import hmac
import http.server
import json
import os
import re
import secrets
import smtplib
import threading
import time
import urllib.parse
from typing import Any, Callable, Optional

from backend.ai_proxy import (
    DEFAULT_ADMIN_AI_BASE_URL,
    DEFAULT_ADMIN_AI_MODEL,
    DEFAULT_CF_AI_MODELS,
    DEFAULT_GEMINI_MODEL,
    DEFAULT_GEMINI_MODELS,
    DEFAULT_GROQ_MODELS,
    DEFAULT_OPENROUTER_MODEL,
    FreePoolConfig,
    ProxyError,
    SqliteQuotaStore,
    execute_free_pool_ai,
    today_utc7,
)
from backend.auth import (
    GUEST_COOKIE_NAME,
    SESSION_COOKIE_NAME,
    AuthError,
    format_cookie,
    hash_password,
    hash_token,
    issue_session,
    parse_cookies,
    sign_guest_token,
    verify_google_id_token,
    verify_guest_token,
    verify_password,
)
from backend.arena import (
    MATCH_TIME_LIMIT_SEC,
    RANK_TIERS,
    SUBMIT_GRACE_SEC,
    admin_upsert_exam,
    build_benchmark_ghost,
    compute_match_outcome_and_rp,
    compute_rank_tier,
    estimate_match_band,
    get_exam_by_id,
    grade_exam_submission,
    list_exam_catalog,
    load_reading_bank,
    pick_recommended_exam,
    strip_answers_for_client,
)
from backend.courses import get_course_batch, load_courses_catalog
from backend.db import AccountConflictError, Database, DuplicateEmailError, merge_vocab_states, open_database
from backend.matchmaking import MatchmakingManager, ReadyRoom

MAX_BODY_BYTES = 32 * 1024 * 1024  # 32 MiB (accommodates full Course 7 & merged multi-course sync)
# Exact-match allowlist of extra static assets: URL path -> (relative file path, content type)
STATIC_FILES: dict[str, tuple[str, str]] = {
    "/static/app.css": ("static/app.css", "text/css; charset=utf-8"),
    "/static/fsrs_engine.js": ("static/fsrs_engine.js", "application/javascript; charset=utf-8"),
    "/static/app.js": ("static/app.js", "application/javascript; charset=utf-8"),
    "/static/audio_fallback.js": ("static/audio_fallback.js", "application/javascript; charset=utf-8"),
    "/static/manifest.json": ("static/manifest.json", "application/manifest+json; charset=utf-8"),
    "/static/sw.js": ("static/sw.js", "application/javascript; charset=utf-8"),
    "/static/arena.js": ("static/arena.js", "application/javascript; charset=utf-8"),
    "/static/arena.css": ("static/arena.css", "text/css; charset=utf-8"),
    "/static/rank_emblems.js": ("static/rank_emblems.js", "application/javascript; charset=utf-8"),
    "/static/courses.js": ("static/courses.js", "application/javascript; charset=utf-8"),
    "/static/queue_watcher.js": ("static/queue_watcher.js", "application/javascript; charset=utf-8"),
    "/static/starter_decks.json": ("static/starter_decks.json", "application/json; charset=utf-8"),
    "/static/mascot/mascot_logo.png": ("static/mascot/mascot_logo.png", "image/png"),
    "/static/mascot/mascot_study.jpg": ("static/mascot/mascot_study.jpg", "image/jpeg"),
    "/static/mascot/mascot_celebrate.jpg": ("static/mascot/mascot_celebrate.jpg", "image/jpeg"),
    "/static/mascot/mascot_write.jpg": ("static/mascot/mascot_write.jpg", "image/jpeg"),
    "/static/mascot/mascot_streak.jpg": ("static/mascot/mascot_streak.jpg", "image/jpeg"),
}
_CACHE_BUSTED_ASSETS: tuple[tuple[str, str], ...] = (
    ("/static/app.css", "static/app.css"),
    ("/static/fsrs_engine.js", "static/fsrs_engine.js"),
    ("/static/app.js", "static/app.js"),
    ("/static/audio_fallback.js", "static/audio_fallback.js"),
    ("/static/arena.js", "static/arena.js"),
    ("/static/arena.css", "static/arena.css"),
    ("/static/rank_emblems.js", "static/rank_emblems.js"),
    ("/static/courses.js", "static/courses.js"),
    ("/static/queue_watcher.js", "static/queue_watcher.js"),
)
_ASSET_HASH_CACHE: dict[str, tuple[int, int, str]] = {}
_TRANSLATE_LOCK = threading.RLock()
_TRANSLATE_CACHE: dict[str, str] = {}
_PRETRANSLATED_EX_CACHE: dict[str, dict[str, str]] = {}


def _norm_translate_key(text: str) -> str:
    return " ".join(str(text or "").strip().split()).lower()


def _load_pretranslated_examples(static_root: str = ".") -> dict[str, str]:
    root = os.path.abspath(static_root or os.path.dirname(os.path.abspath(__file__)))
    with _TRANSLATE_LOCK:
        existing = _PRETRANSLATED_EX_CACHE.get(root)
        if existing is not None:
            return existing
        mapping: dict[str, str] = {}
        # 1. Starter decks
        sd_path = os.path.join(root, "static", "starter_decks.json")
        if os.path.isfile(sd_path):
            try:
                with open(sd_path, "r", encoding="utf-8") as f:
                    sd = json.load(f)
                for deck in sd.get("decks", []):
                    for w in deck.get("words", []):
                        en = _norm_translate_key(w.get("example") or "")
                        vi = str(w.get("exampleVi") or "").strip()
                        if en and vi:
                            mapping[en] = vi
            except Exception:
                pass
        # 2. All 4 IELTS course banks (36,048 examples)
        courses_dir = os.path.join(root, "backend", "courses")
        if os.path.isdir(courses_dir):
            for fname in sorted(os.listdir(courses_dir)):
                if not (fname.startswith("b") and fname.endswith(".json")):
                    continue
                fpath = os.path.join(courses_dir, fname)
                try:
                    with open(fpath, "r", encoding="utf-8") as f:
                        items = json.load(f)
                    if isinstance(items, list):
                        for item in items:
                            en = _norm_translate_key(item.get("ex") or "")
                            vi = str(item.get("exVi") or "").strip()
                            if en and vi:
                                mapping[en] = vi
                except Exception:
                    continue
        _PRETRANSLATED_EX_CACHE[root] = mapping
        return mapping


def _cache_translation(key: str, translated: str) -> None:
    with _TRANSLATE_LOCK:
        if len(_TRANSLATE_CACHE) >= 2000 and key not in _TRANSLATE_CACHE:
            _TRANSLATE_CACHE.pop(next(iter(_TRANSLATE_CACHE)))
        _TRANSLATE_CACHE[key] = translated


def _translate_en_to_vi(text: str, static_root: str = ".") -> str:
    cleaned = " ".join(str(text or "").strip().split())[:600]
    if not cleaned:
        return ""
    key = cleaned.lower()

    # Tier 0: Instant O(1) lookup from pre-translated 36,138 examples + runtime cache
    pre_map = _load_pretranslated_examples(static_root)
    if key in pre_map:
        return pre_map[key]
    with _TRANSLATE_LOCK:
        cached = _TRANSLATE_CACHE.get(key)
    if cached:
        return cached

    import urllib.request

    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) VocabDaily/1.0"}
    last_err: Optional[Exception] = None

    # Tier 1: Google Translate gtx endpoint
    try:
        url = (
            "https://translate.googleapis.com/translate_a/single"
            "?client=gtx&sl=en&tl=vi&dt=t&q="
            + urllib.parse.quote(cleaned)
        )
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=5) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        parts = [seg[0] for seg in (raw[0] or []) if isinstance(seg, list) and seg and seg[0]]
        translated = "".join(parts).strip()
        if translated:
            _cache_translation(key, translated)
            return translated
    except Exception as exc:
        last_err = exc

    # Tier 2: MyMemory free translation fallback (works reliably from cloud IPs)
    try:
        mm_url = (
            "https://api.mymemory.translated.net/get?langpair=en|vi&q="
            + urllib.parse.quote(cleaned)
        )
        req = urllib.request.Request(mm_url, headers=headers)
        with urllib.request.urlopen(req, timeout=6) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        translated = str(((raw or {}).get("responseData") or {}).get("translatedText") or "").strip()
        if translated and translated.lower() != key and "MYMEMORY WARNING" not in translated.upper():
            _cache_translation(key, translated)
            return translated
    except Exception as exc:
        last_err = exc

    if last_err is not None:
        raise last_err
    return ""


def _asset_version_hash(static_root: str, rel_path: str) -> str:
    file_path = os.path.join(static_root, *rel_path.split("/"))
    try:
        st = os.stat(file_path)
    except OSError:
        return ""
    cached = _ASSET_HASH_CACHE.get(file_path)
    if cached and cached[0] == st.st_mtime_ns and cached[1] == st.st_size:
        return cached[2]
    try:
        with open(file_path, "rb") as f:
            digest = hashlib.sha256(f.read()).hexdigest()[:8]
    except OSError:
        return ""
    _ASSET_HASH_CACHE[file_path] = (st.st_mtime_ns, st.st_size, digest)
    return digest
SESSION_TTL_SECONDS = 30 * 24 * 3600
GUEST_TTL_SECONDS = 365 * 24 * 3600
DEFAULT_ADMIN_EMAIL = "thcsphqducanh28@gmail.com"
_EMAIL_RE = re.compile(r"^[^@\s]{1,80}@[^@\s]{1,120}\.[^@\s]{2,24}$")


def _parse_csv_models(raw: str, default: tuple[str, ...]) -> tuple[str, ...]:
    items = [x.strip() for x in (raw or "").split(",") if x.strip()]
    return tuple(items) if items else default


@dataclasses.dataclass
class AppConfig:
    host: str = "0.0.0.0"
    port: int = 8080
    data_dir: str = "./data"
    static_root: str = "."
    gemini_api_key: str = ""
    gemini_model: str = DEFAULT_GEMINI_MODEL
    gemini_models: tuple[str, ...] = DEFAULT_GEMINI_MODELS
    groq_api_key: str = ""
    groq_models: tuple[str, ...] = DEFAULT_GROQ_MODELS
    cf_account_id: str = ""
    cf_ai_token: str = ""
    cf_ai_models: tuple[str, ...] = DEFAULT_CF_AI_MODELS
    openrouter_api_key: str = ""
    openrouter_model: str = DEFAULT_OPENROUTER_MODEL
    admin_ai_api_key: str = ""
    admin_ai_base_url: str = DEFAULT_ADMIN_AI_BASE_URL
    admin_ai_model: str = DEFAULT_ADMIN_AI_MODEL
    daily_ai_limit: int = 5
    google_client_id: str = ""
    secret_salt: str = ""
    admin_email: str = DEFAULT_ADMIN_EMAIL
    admin_password_hash: str = ""
    admin_password_override: bool = False
    admin_support_key: str = ""
    database_url: str = ""
    trust_proxy: bool = False
    quiet_logs: bool = False

    def to_free_pool_config(self, is_admin: bool = False) -> FreePoolConfig:
        g_models = self.gemini_models or (self.gemini_model or DEFAULT_GEMINI_MODEL,)
        if self.gemini_model and self.gemini_model not in g_models:
            g_models = (self.gemini_model,) + tuple(g_models)
        return FreePoolConfig(
            gemini_api_key=self.gemini_api_key,
            gemini_models=g_models,
            groq_api_key=self.groq_api_key,
            groq_models=self.groq_models,
            cf_account_id=self.cf_account_id,
            cf_ai_token=self.cf_ai_token,
            cf_ai_models=self.cf_ai_models,
            openrouter_api_key=self.openrouter_api_key,
            openrouter_model=self.openrouter_model,
            admin_ai_api_key=self.admin_ai_api_key if is_admin else "",
            admin_ai_base_url=self.admin_ai_base_url,
            admin_ai_model=self.admin_ai_model,
            use_admin_priority=bool(is_admin),
        )


def _load_dotenv_file(dotenv_path: str) -> dict[str, str]:
    values: dict[str, str] = {}
    if not os.path.isfile(dotenv_path):
        return values
    with open(dotenv_path, "r", encoding="utf-8") as f:
        for raw_line in f:
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip()
            if len(val) >= 2 and ((val[0] == val[-1] == '"') or (val[0] == val[-1] == "'")):
                val = val[1:-1]
            if key:
                values[key] = val
    return values


def _ensure_secret_salt(data_dir: str, configured_salt: str) -> str:
    if configured_salt:
        return configured_salt
    os.makedirs(data_dir, exist_ok=True)
    salt_file = os.path.join(data_dir, ".secret_salt")
    if os.path.isfile(salt_file):
        existing = open(salt_file, "r", encoding="utf-8").read().strip()
        if existing:
            return existing
    generated = secrets.token_hex(32)
    with open(salt_file, "w", encoding="utf-8") as f:
        f.write(generated)
    return generated


def load_config_from_env(base_dir: Optional[str] = None) -> AppConfig:
    root = os.path.abspath(base_dir or os.path.dirname(os.path.abspath(__file__)))
    dotenv_vals = _load_dotenv_file(os.path.join(root, ".env"))

    def get_var(name: str, default: str = "") -> str:
        if name in os.environ and os.environ[name] != "":
            return os.environ[name]
        return dotenv_vals.get(name, default)

    data_dir = os.path.abspath(get_var("DATA_DIR", os.path.join(root, "data")))
    try:
        port = int(get_var("PORT", "8080"))
    except ValueError:
        port = 8080
    try:
        raw_limit = get_var("DAILY_FREE_SCAN_LIMIT", "") or get_var("DAILY_AI_LIMIT", "5")
        daily_limit = max(0, int(raw_limit))
    except ValueError:
        daily_limit = 5

    secret_salt = _ensure_secret_salt(data_dir, get_var("SECRET_SALT", ""))
    primary_gemini = get_var("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
    gemini_models = _parse_csv_models(get_var("GEMINI_MODELS", ""), (primary_gemini,) + tuple(m for m in DEFAULT_GEMINI_MODELS if m != primary_gemini))
    admin_email = get_var("ADMIN_EMAIL", DEFAULT_ADMIN_EMAIL).strip().lower() or DEFAULT_ADMIN_EMAIL
    raw_admin_password = get_var("ADMIN_PASSWORD", "").strip()
    if raw_admin_password:
        admin_password_hash = hash_password(raw_admin_password)
        admin_password_override = True
    else:
        admin_password_hash = ""
        admin_password_override = False
    return AppConfig(
        host=get_var("HOST", "0.0.0.0"),
        port=port,
        data_dir=data_dir,
        static_root=root,
        gemini_api_key=get_var("GEMINI_API_KEY", "").strip(),
        gemini_model=primary_gemini,
        gemini_models=gemini_models,
        groq_api_key=get_var("GROQ_API_KEY", "").strip(),
        groq_models=_parse_csv_models(get_var("GROQ_MODELS", ""), DEFAULT_GROQ_MODELS),
        cf_account_id=get_var("CF_ACCOUNT_ID", "").strip(),
        cf_ai_token=get_var("CF_AI_TOKEN", "").strip(),
        cf_ai_models=_parse_csv_models(get_var("CF_AI_MODELS", ""), DEFAULT_CF_AI_MODELS),
        openrouter_api_key=get_var("OPENROUTER_API_KEY", "").strip(),
        openrouter_model=get_var("OPENROUTER_MODEL", DEFAULT_OPENROUTER_MODEL).strip() or DEFAULT_OPENROUTER_MODEL,
        admin_ai_api_key=get_var("ADMIN_AI_API_KEY", "").strip(),
        admin_ai_base_url=get_var("ADMIN_AI_BASE_URL", DEFAULT_ADMIN_AI_BASE_URL).strip() or DEFAULT_ADMIN_AI_BASE_URL,
        admin_ai_model=get_var("ADMIN_AI_MODEL", DEFAULT_ADMIN_AI_MODEL).strip() or DEFAULT_ADMIN_AI_MODEL,
        daily_ai_limit=daily_limit,
        google_client_id=get_var("GOOGLE_CLIENT_ID", "").strip(),
        secret_salt=secret_salt,
        admin_email=admin_email,
        admin_password_hash=admin_password_hash,
        admin_password_override=admin_password_override,
        admin_support_key=get_var("ADMIN_SUPPORT_KEY", "").strip(),
        database_url=get_var("DATABASE_URL", "").strip(),
        trust_proxy=get_var("TRUST_PROXY", "").lower() in ("1", "true", "yes"),
        quiet_logs=get_var("QUIET_LOGS", "").lower() in ("1", "true", "yes"),
    )


def _public_user(user: dict) -> dict:
    return {
        "id": user["id"],
        "email": user["email"],
        "displayName": user["displayName"],
        "avatarUrl": user.get("avatarUrl") or "",
        "createdAt": int(user.get("createdAt") or 0),
        "plan": user.get("plan") or "free",
        "role": user.get("role") or "user",
        "isBanned": bool(user.get("isBanned")),
    }


class VocabHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True

    def __init__(
        self,
        server_address: tuple[str, int],
        handler_cls: type[http.server.BaseHTTPRequestHandler],
        config: AppConfig,
        ai_transport: Optional[Callable] = None,
        google_token_fetcher: Optional[Callable] = None,
    ):
        config.secret_salt = _ensure_secret_salt(config.data_dir, config.secret_salt)
        self.config = config
        self.db = open_database(config.data_dir, config.database_url)
        if config.admin_email and config.admin_password_hash:
            self.db.ensure_admin_user(
                config.admin_email,
                config.admin_password_hash,
                force_password=config.admin_password_override,
            )
        self.ai_transport = ai_transport
        self.google_token_fetcher = google_token_fetcher
        self.matchmaker = MatchmakingManager()
        super().__init__(server_address, handler_cls)

    def server_close(self) -> None:
        try:
            self.db.close()
        finally:
            super().server_close()


class VocabRequestHandler(http.server.BaseHTTPRequestHandler):
    server: VocabHTTPServer

    def log_message(self, fmt: str, *args: Any) -> None:
        if self.server.config.quiet_logs or self.server.config.port == 0:
            return
        super().log_message(fmt, *args)

    def _is_https(self) -> bool:
        proto = (self.headers.get("X-Forwarded-Proto") or "").split(",")[0].strip().lower()
        return proto == "https"

    def _client_ip_hash(self) -> str:
        raw_ip = self.client_address[0] if self.client_address else "unknown"
        if self.server.config.trust_proxy:
            xff = (self.headers.get("X-Forwarded-For") or "").strip()
            if xff:
                raw_ip = xff.split(",")[-1].strip() or raw_ip
        digest = hashlib.sha256(f"{self.server.config.secret_salt}:{raw_ip}".encode("utf-8")).hexdigest()
        return digest[:20]

    def _send_security_headers(self, is_api: bool = True) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        if is_api:
            self.send_header("Cache-Control", "no-store")

    def _maybe_gzip(self, content: bytes, content_type: str) -> tuple[bytes, bool]:
        accept_enc = (self.headers.get("Accept-Encoding") or "").lower()
        ct_base = (content_type or "").split(";", 1)[0].strip().lower()
        compressible = ct_base.startswith(
            ("text/", "application/javascript", "application/json", "application/manifest+json", "image/svg+xml")
        )
        if "gzip" in accept_enc and len(content) >= 512 and compressible:
            return gzip.compress(content, compresslevel=6), True
        return content, False

    def _send_json(
        self,
        status: int,
        payload: dict,
        cookies: Optional[list[str]] = None,
    ) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        content_type = "application/json; charset=utf-8"
        body, is_gzipped = self._maybe_gzip(raw, content_type)
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Vary", "Accept-Encoding")
        if is_gzipped:
            self.send_header("Content-Encoding", "gzip")
        self._send_security_headers(is_api=True)
        for c in cookies or []:
            self.send_header("Set-Cookie", c)
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> Optional[dict]:
        try:
            length = int(self.headers.get("Content-Length") or "0")
        except ValueError:
            self._send_json(400, {"error": "Content-Length không hợp lệ.", "code": "BAD_LENGTH"})
            return None

        if length > MAX_BODY_BYTES:
            # Drain up to 4 MiB so Windows TCP does not send RST before client reads 413 JSON response
            remaining = min(length, 4 * 1024 * 1024)
            while remaining > 0:
                chunk = self.rfile.read(min(remaining, 65536))
                if not chunk:
                    break
                remaining -= len(chunk)
            self.close_connection = True
            limit_mb = MAX_BODY_BYTES // (1024 * 1024)
            self._send_json(413, {"error": f"Dữ liệu gửi lên vượt quá giới hạn {limit_mb}MB.", "code": "PAYLOAD_TOO_LARGE"})
            return None

        raw = self.rfile.read(length).decode("utf-8", errors="replace") if length > 0 else "{}"

        def _reject_non_finite(const: str) -> None:
            raise ValueError(f"Non-finite JSON constant: {const}")

        try:
            parsed = json.loads(raw, parse_constant=_reject_non_finite) if raw.strip() else {}
        except ValueError:
            self._send_json(400, {"error": "Định dạng JSON không hợp lệ.", "code": "INVALID_JSON"})
            return None

        if not isinstance(parsed, dict):
            self._send_json(400, {"error": "Dữ liệu JSON phải là một đối tượng.", "code": "INVALID_OBJECT"})
            return None
        return parsed

    def _get_authenticated_user(self) -> tuple[Optional[dict], Optional[str]]:
        cookies = parse_cookies(self.headers.get("Cookie"))
        raw_tok = cookies.get(SESSION_COOKIE_NAME)
        if not raw_tok:
            return None, None
        tok_hash = hash_token(raw_tok)
        user = self.server.db.get_user_by_session_hash(tok_hash)
        if not user or user.get("isBanned"):
            return None, None
        return user, tok_hash

    def _effective_ai_limit(self, user: Optional[dict]) -> int:
        cfg = self.server.config
        if user and user.get("role") == "admin":
            return max(cfg.daily_ai_limit, 500)
        if user and user.get("plan") == "pro":
            return max(cfg.daily_ai_limit, 50)
        return cfg.daily_ai_limit

    def _resolve_arena_actor(self) -> tuple[str, Optional[dict], str, list[str]]:
        user, _ = self._get_authenticated_user()
        cookies_to_set: list[str] = []
        cookies = parse_cookies(self.headers.get("Cookie"))
        guest_id = verify_guest_token(cookies.get(GUEST_COOKIE_NAME), self.server.config.secret_salt)
        if not guest_id:
            guest_id = secrets.token_hex(12)
            signed = sign_guest_token(guest_id, self.server.config.secret_salt)
            cookies_to_set.append(
                format_cookie(GUEST_COOKIE_NAME, signed, max_age=GUEST_TTL_SECONDS, secure=self._is_https())
            )
        actor_key = f"user:{user['id']}" if user else f"guest:{guest_id}"
        return actor_key, user, guest_id, cookies_to_set

    def _launch_matchmaking_room(self, room: ReadyRoom) -> dict[str, dict[str, Any]]:
        exam = get_exam_by_id(room.exam_id, base_dir=self.server.config.static_root)
        if not exam:
            exam = pick_recommended_exam(room.exam_tier, set(), base_dir=self.server.config.static_root)
        client_exam = strip_answers_for_client(exam)
        total_q = int(exam.get("totalQuestions") or 13)
        launched: dict[str, dict[str, Any]] = {}

        if room.is_bot and room.bot_profile:
            bot = room.bot_profile
            for akey, p in room.players.items():
                uid = p["userId"]
                is_ranked = bool(uid is not None)
                if uid is not None:
                    played = set(self.server.db.get_arena_profile(uid).get("playedRankedIds") or [])
                    if exam["id"] in played:
                        is_ranked = False
                m = self.server.db.create_arena_match(
                    user_id=uid,
                    guest_key=p["guestKey"],
                    exam_id=exam["id"],
                    exam_tier=int(exam["rankTier"]),
                    is_ranked=is_ranked,
                    total_questions=total_q,
                    ghost_name=str(bot["name"]),
                    ghost_correct=int(bot["correctCount"]),
                    ghost_duration_sec=int(bot["durationSec"]),
                )
                launched[akey] = {
                    "ok": True,
                    "matchId": m["id"],
                    "isRanked": is_ranked,
                    "timeLimitSec": MATCH_TIME_LIMIT_SEC,
                    "opponentName": str(bot["name"]),
                    "isLivePvp": False,
                    "exam": client_exam,
                }
            return launched

        # Real 2-player Human PvP room
        p_items = list(room.players.items())
        for idx, (akey, p) in enumerate(p_items):
            _, opp = p_items[1 - idx]
            uid = p["userId"]
            is_ranked = bool(uid is not None)
            if uid is not None:
                played = set(self.server.db.get_arena_profile(uid).get("playedRankedIds") or [])
                if exam["id"] in played:
                    is_ranked = False
            m = self.server.db.create_arena_match(
                user_id=uid,
                guest_key=p["guestKey"],
                exam_id=exam["id"],
                exam_tier=int(exam["rankTier"]),
                is_ranked=is_ranked,
                total_questions=total_q,
                ghost_name=str(opp["displayName"]),
                ghost_correct=0,
                ghost_duration_sec=MATCH_TIME_LIMIT_SEC,
            )
            launched[akey] = {
                "ok": True,
                "matchId": m["id"],
                "isRanked": is_ranked,
                "timeLimitSec": MATCH_TIME_LIMIT_SEC,
                "opponentName": str(opp["displayName"]),
                "isLivePvp": True,
                "exam": client_exam,
            }
        return launched

    def _finalize_pvp_room(self, lroom: Any, exam: dict) -> dict[str, dict[str, Any]]:
        """Finalize a 2-player Live PvP room head-to-head (including forfeit fallback)."""
        exam_public = {
            "id": exam["id"],
            "number": exam.get("number"),
            "title": exam.get("title"),
            "topic": exam.get("topic"),
            "rankLabel": exam.get("rankLabel"),
            "bandTarget": exam.get("bandTarget"),
            "totalQuestions": exam.get("totalQuestions"),
            "paragraphs": exam.get("paragraphs") or [],
        }
        p_list = list(lroom.players.values())
        for p in p_list:
            if not p.get("submitted"):
                graded_f = p.get("graded") or grade_exam_submission(exam, p.get("answers") or {})
                p["graded"] = graded_f
                p["correctCount"] = int(graded_f["correctCount"])
                p["durationSec"] = MATCH_TIME_LIMIT_SEC
                p["matchBand"] = estimate_match_band(p["correctCount"], lroom.total_questions, exam["rankTier"])
                p["forfeited"] = True

        results_by_actor: dict[str, dict[str, Any]] = {}
        for idx_p, p_me in enumerate(p_list):
            p_opp = p_list[1 - idx_p]
            m_me = self.server.db.get_arena_match(p_me["matchId"])
            if not m_me:
                continue
            if p_me["userId"]:
                pb = self.server.db.get_arena_profile(p_me["userId"])
                pt = compute_rank_tier(pb["rp"], pb.get("globalRank"))["tier"]
                ws = pb["winStreak"]
            else:
                pt, ws = 1, 0
            out_me = compute_match_outcome_and_rp(
                correct_count=p_me["correctCount"],
                total_questions=lroom.total_questions,
                duration_sec=p_me["durationSec"],
                ghost_correct=p_opp["correctCount"],
                ghost_duration_sec=p_opp["durationSec"],
                exam_tier=exam["rankTier"],
                player_tier=pt,
                current_win_streak=ws,
                is_ranked=m_me["isRanked"],
                tab_switches=p_me["tabSwitches"],
            )
            comp_me = self.server.db.complete_arena_match(
                p_me["matchId"],
                duration_sec=p_me["durationSec"],
                correct_count=p_me["correctCount"],
                score_pct=p_me["graded"]["scorePct"],
                outcome=out_me["outcome"],
                rp_delta=out_me["rpDelta"],
                match_band=p_me["matchBand"],
                tab_switches=p_me["tabSwitches"],
                answers_obj=p_me["answers"],
            )
            pa = self.server.db.get_arena_profile(p_me["userId"]) if p_me["userId"] else None
            ra = compute_rank_tier(pa["rp"], pa.get("globalRank")) if pa else compute_rank_tier(0, None)
            results_by_actor[p_me["actorKey"]] = {
                "ok": True,
                "pendingOpponent": False,
                "match": comp_me or m_me,
                "exam": exam_public,
                "grading": p_me["graded"],
                "matchBand": p_me["matchBand"],
                "outcome": out_me,
                "opponent": {
                    "name": p_opp["displayName"],
                    "correctCount": p_opp["correctCount"],
                    "durationSec": p_opp["durationSec"],
                    "submitted": True,
                    "forfeited": bool(p_opp.get("forfeited")),
                },
                "profile": pa,
                "rank": ra,
            }
        self.server.matchmaker.mark_pvp_finalized(lroom.room_id, results_by_actor)
        return results_by_actor

    def _resolve_actor_and_guest_cookie(self, user: Optional[dict]) -> tuple[str, Optional[str]]:
        if user:
            return f"user:{user['id']}", None
        cookies = parse_cookies(self.headers.get("Cookie"))
        guest_id = verify_guest_token(cookies.get(GUEST_COOKIE_NAME), self.server.config.secret_salt)
        if guest_id:
            return f"guest:{guest_id}", None
        new_guest_id = secrets.token_hex(12)
        signed = sign_guest_token(new_guest_id, self.server.config.secret_salt)
        set_cookie = format_cookie(GUEST_COOKIE_NAME, signed, max_age=GUEST_TTL_SECONDS, secure=self._is_https())
        # When request arrived without a valid guest cookie, key quota by IP hash so cookie-less bots cannot bypass limits
        return f"ip:{self._client_ip_hash()}", set_cookie

    def _is_valid_admin_request(self) -> bool:
        user, _ = self._get_authenticated_user()
        if user and user.get("role") == "admin" and not user.get("isBanned"):
            return True
        expected = (self.server.config.admin_support_key or "").strip()
        provided = (self.headers.get("X-Admin-Key") or "").strip()
        return bool(expected and provided and hmac.compare_digest(provided, expected))

    def _serve_html_file(self, filename: str, transform: Optional[Callable[[bytes], bytes]] = None) -> None:
        html_path = os.path.join(self.server.config.static_root, filename)
        if not os.path.isfile(html_path):
            self._send_json(404, {"error": "Không tìm thấy trang yêu cầu."})
            return
        with open(html_path, "rb") as f:
            content = f.read()
        if transform is not None:
            content = transform(content)
        content_type = "text/html; charset=utf-8"
        body, is_gzipped = self._maybe_gzip(content, content_type)
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Vary", "Accept-Encoding")
        if is_gzipped:
            self.send_header("Content-Encoding", "gzip")
        self._send_security_headers(is_api=False)
        self.end_headers()
        self.wfile.write(body)

    def _inject_cache_busting(self, raw_html: bytes) -> bytes:
        html_text = raw_html.decode("utf-8")
        static_root = self.server.config.static_root
        for url_path, rel_path in _CACHE_BUSTED_ASSETS:
            ver = _asset_version_hash(static_root, rel_path)
            if not ver:
                continue
            html_text = html_text.replace(f'"{url_path}"', f'"{url_path}?v={ver}"')
            html_text = html_text.replace(f"'{url_path}'", f"'{url_path}?v={ver}'")
        return html_text.encode("utf-8")

    def _serve_index_html(self) -> None:
        self._serve_html_file("vocab_quiz.html", transform=self._inject_cache_busting)

    def _serve_static_asset(self, url_path: str, query_string: str = "") -> bool:
        entry = STATIC_FILES.get(url_path)
        if not entry:
            return False
        rel_path, content_type = entry
        file_path = os.path.join(self.server.config.static_root, *rel_path.split("/"))
        if not os.path.isfile(file_path):
            return False
        with open(file_path, "rb") as f:
            content = f.read()
        body, is_gzipped = self._maybe_gzip(content, content_type)
        qs = urllib.parse.parse_qs(query_string)
        has_version = "v" in qs and any(v.strip() for v in qs["v"])
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        if url_path == "/static/sw.js":
            self.send_header("Service-Worker-Allowed", "/")
            self.send_header("Cache-Control", "no-cache")
        elif has_version:
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")
        self.send_header("Vary", "Accept-Encoding")
        if is_gzipped:
            self.send_header("Content-Encoding", "gzip")
        self._send_security_headers(is_api=False)
        self.end_headers()
        self.wfile.write(body)
        return True

    def do_GET(self) -> None:
        parsed_url = urllib.parse.urlsplit(self.path)
        parsed_path = parsed_url.path

        if parsed_path in STATIC_FILES and self._serve_static_asset(parsed_path, parsed_url.query):
            return

        if parsed_path in ("/", "/vocab_quiz.html"):
            self._serve_index_html()
            return

        if parsed_path in ("/arena", "/arena/", "/arena.html"):
            self._serve_html_file("arena.html", transform=self._inject_cache_busting)
            return

        if parsed_path in ("/pricing", "/pricing/", "/goi-hoc", "/pricing.html"):
            self._serve_html_file("pricing.html", transform=self._inject_cache_busting)
            return

        if parsed_path in ("/admin", "/admin/"):
            self._serve_html_file("admin.html")
            return

        if parsed_path in ("/admin/support", "/admin/support/"):
            self._serve_html_file("admin_support.html")
            return

        if parsed_path == "/healthz":
            self._send_json(200, {"ok": True})
            return

        if parsed_path == "/robots.txt":
            scheme = "https" if self._is_https() else "http"
            host = (self.headers.get("Host") or "localhost:8080").strip()
            body = (
                "User-agent: *\n"
                "Allow: /\n"
                "Allow: /arena\n"
                "Disallow: /admin\n"
                "Disallow: /api/\n"
                f"Sitemap: {scheme}://{host}/sitemap.xml\n"
            ).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "public, max-age=3600")
            self.end_headers()
            self.wfile.write(body)
            return

        if parsed_path == "/sitemap.xml":
            scheme = "https" if self._is_https() else "http"
            host = (self.headers.get("Host") or "localhost:8080").strip()
            base_url = f"{scheme}://{host}"
            body = (
                '<?xml version="1.0" encoding="UTF-8"?>\n'
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                f'  <url><loc>{base_url}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>\n'
                f'  <url><loc>{base_url}/arena</loc><changefreq>daily</changefreq><priority>0.9</priority></url>\n'
                "</urlset>\n"
            ).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/xml; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "public, max-age=3600")
            self.end_headers()
            self.wfile.write(body)
            return

        if parsed_path == "/api/config":
            cfg = self.server.config
            user, _ = self._get_authenticated_user()
            cookies_to_set: list[str] = []
            cookies = parse_cookies(self.headers.get("Cookie"))
            guest_id = verify_guest_token(cookies.get(GUEST_COOKIE_NAME), cfg.secret_salt)
            if not guest_id:
                guest_id = secrets.token_hex(12)
                signed = sign_guest_token(guest_id, cfg.secret_salt)
                cookies_to_set.append(
                    format_cookie(GUEST_COOKIE_NAME, signed, max_age=GUEST_TTL_SECONDS, secure=self._is_https())
                )
            actor_key = f"user:{user['id']}" if user else f"guest:{guest_id}"
            day_key = today_utc7()
            used = self.server.db.get_ai_usage(actor_key, day_key)
            limit = self._effective_ai_limit(user)
            is_admin = bool(user and user.get("role") == "admin")
            self._send_json(
                200,
                {
                    "googleClientId": cfg.google_client_id,
                    "aiServerAvailable": cfg.to_free_pool_config(is_admin=is_admin).has_any_provider(),
                    "dailyAiLimit": limit,
                    "model": cfg.gemini_model,
                    "quota": {
                        "used": used,
                        "limit": limit,
                        "remaining": max(0, limit - used),
                    },
                    "user": _public_user(user) if user else None,
                },
                cookies=cookies_to_set,
            )
            return

        if parsed_path == "/api/vocab/state":
            user, _ = self._get_authenticated_user()
            if not user:
                self._send_json(401, {"error": "Vui lòng đăng nhập để đồng bộ sổ tay.", "code": "UNAUTHORIZED"})
                return
            state = self.server.db.get_vocab_state(user["id"])
            self._send_json(200, {"user": _public_user(user), "state": state})
            return

        if parsed_path == "/api/support/tickets":
            user, _ = self._get_authenticated_user()
            qs = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            status_filter = (qs.get("status") or [""])[0].strip().lower()
            cookies = parse_cookies(self.headers.get("Cookie"))
            guest_id = verify_guest_token(cookies.get(GUEST_COOKIE_NAME), self.server.config.secret_salt) or ""
            tickets = self.server.db.list_user_support_tickets(
                user_id=user["id"] if user else None,
                guest_key=guest_id,
                status=status_filter or None,
            )
            self._send_json(200, {"ok": True, "tickets": tickets})
            return

        if parsed_path == "/api/arena/profile":
            user, _ = self._get_authenticated_user()
            if user:
                prof = self.server.db.get_arena_profile(user["id"])
                rank_info = compute_rank_tier(prof["rp"], prof.get("globalRank"))
                played_set = set(prof.get("playedRankedIds") or [])
                enriched_recent = []
                for rm in (prof.get("recentMatches") or []):
                    ex = get_exam_by_id(rm.get("examId", ""), base_dir=self.server.config.static_root)
                    enriched_recent.append({
                        **rm,
                        "examTitle": str(ex.get("title") or rm.get("examId") or "") if ex else str(rm.get("examId") or ""),
                        "examNumber": int(ex.get("number") or 0) if ex else 0,
                        "rankLabel": str(ex.get("rankLabel") or "") if ex else "",
                        "bandTarget": str(ex.get("bandTarget") or "") if ex else "",
                    })
                prof["recentMatches"] = enriched_recent
            else:
                prof = {
                    "rp": 0,
                    "bandEstimate": 5.0,
                    "matchesPlayed": 0,
                    "wins": 0,
                    "winStreak": 0,
                    "bestRp": 0,
                    "globalRank": None,
                    "playedRankedIds": [],
                    "recentMatches": [],
                }
                rank_info = compute_rank_tier(0, None)
                played_set = set()
            is_admin = bool(user and user.get("role") == "admin")
            self._send_json(
                200,
                {
                    "ok": True,
                    "loggedIn": bool(user),
                    "isAdmin": is_admin,
                    "userId": int(user["id"]) if user else None,
                    "displayName": str(user.get("displayName") or "") if user else "",
                    "profile": prof,
                    "rank": rank_info,
                    "tiers": RANK_TIERS,
                    "exams": list_exam_catalog(played_set, base_dir=self.server.config.static_root) if is_admin else [],
                },
            )
            return

        if parsed_path == "/api/arena/queue/status":
            actor_key, user, guest_id, cookies_to_set = self._resolve_arena_actor()
            def _pick_exam(target_tier: int, uid: Optional[int]) -> dict[str, Any]:
                played = set()
                if uid:
                    played = set(self.server.db.get_arena_profile(uid).get("playedRankedIds") or [])
                return pick_recommended_exam(target_tier, played, base_dir=self.server.config.static_root)

            launched = self.server.matchmaker.maybe_launch_on_poll(
                actor_key,
                launch_callback=self._launch_matchmaking_room,
            )
            if launched is not None:
                self._send_json(200, launched, cookies=cookies_to_set)
                return
            status = self.server.matchmaker.poll_status(actor_key, exam_picker=_pick_exam)
            self._send_json(200, status, cookies=cookies_to_set)
            return

        if parsed_path.startswith("/api/arena/history/"):
            match_id_str = parsed_path[len("/api/arena/history/"):].strip("/")
            try:
                match_id = int(match_id_str)
            except (TypeError, ValueError):
                self._send_json(400, {"error": "Mã trận đấu không hợp lệ.", "code": "INVALID_MATCH_ID"})
                return
            match = self.server.db.get_arena_match(match_id)
            if not match or match.get("submittedAt", 0) <= 0:
                self._send_json(404, {"error": "Không tìm thấy trận đấu đã hoàn thành.", "code": "MATCH_NOT_FOUND"})
                return
            user, _ = self._get_authenticated_user()
            cookies = parse_cookies(self.headers.get("Cookie"))
            guest_id = verify_guest_token(cookies.get(GUEST_COOKIE_NAME), self.server.config.secret_salt) or ""
            is_admin = bool(user and user.get("role") == "admin")
            if not is_admin:
                if match["userId"] is not None:
                    if not user or user["id"] != match["userId"]:
                        self._send_json(403, {"error": "Bạn không có quyền xem lại trận đấu này.", "code": "FORBIDDEN"})
                        return
                elif match["guestKey"] and match["guestKey"] != guest_id:
                    self._send_json(403, {"error": "Phiên trận đấu không khớp.", "code": "FORBIDDEN"})
                    return
            exam = get_exam_by_id(match["examId"], base_dir=self.server.config.static_root)
            if not exam:
                self._send_json(404, {"error": "Không tìm thấy đề thi của trận này.", "code": "EXAM_NOT_FOUND"})
                return
            graded = grade_exam_submission(exam, match.get("answers") or {})
            match_band = estimate_match_band(graded["correctCount"], graded["totalQuestions"], exam["rankTier"])
            prof_after = self.server.db.get_arena_profile(user["id"]) if user else None
            rank_after = compute_rank_tier(prof_after["rp"], prof_after.get("globalRank")) if prof_after else compute_rank_tier(0, None)
            self._send_json(
                200,
                {
                    "ok": True,
                    "match": match,
                    "exam": {
                        "id": exam["id"],
                        "number": exam.get("number"),
                        "title": exam.get("title"),
                        "topic": exam.get("topic"),
                        "rankLabel": exam.get("rankLabel"),
                        "bandTarget": exam.get("bandTarget"),
                        "totalQuestions": exam.get("totalQuestions"),
                        "paragraphs": exam.get("paragraphs") or [],
                    },
                    "grading": graded,
                    "matchBand": match_band,
                    "outcome": {
                        "outcome": match.get("outcome") or "draw",
                        "rpDelta": int(match.get("rpDelta") or 0),
                        "speedBonus": 0,
                        "streakBonus": 0,
                    },
                    "opponent": {
                        "name": match.get("ghostName") or "Đối thủ",
                        "correctCount": int(match.get("ghostCorrect") or 0),
                        "durationSec": int(match.get("ghostDurationSec") or 0),
                    },
                    "profile": prof_after,
                    "rank": rank_after,
                },
            )
            return

        if parsed_path == "/api/arena/friends":
            user, _ = self._get_authenticated_user()
            if not user:
                self._send_json(200, {"ok": True, "loggedIn": False, "myUserId": None, "friends": [], "incoming": [], "outgoing": []})
                return
            data = self.server.db.list_friends_and_requests(user["id"])
            def _enrich_peer(p):
                ri = compute_rank_tier(p["rp"], None)
                return {**p, "rankKey": ri["key"], "divisionLabel": ri.get("divisionLabel") or ri["label"], "rankColor": ri["color"]}
            self._send_json(
                200,
                {
                    "ok": True,
                    "loggedIn": True,
                    "myUserId": int(user["id"]),
                    "friends": [_enrich_peer(x) for x in data["friends"]],
                    "incoming": [_enrich_peer(x) for x in data["incoming"]],
                    "outgoing": [_enrich_peer(x) for x in data["outgoing"]],
                },
            )
            return

        if parsed_path == "/api/admin/arena/exams":
            user, _ = self._get_authenticated_user()
            if not user or user.get("role") != "admin":
                self._send_json(403, {"error": "Chỉ quản trị viên mới có quyền xem và sửa kho đề.", "code": "FORBIDDEN"})
                return
            bank = load_reading_bank(base_dir=self.server.config.static_root)
            self._send_json(200, {"ok": True, "exams": bank.get("exams", [])})
            return

        if parsed_path == "/api/courses":
            cat = load_courses_catalog(base_dir=self.server.config.static_root)
            self._send_json(200, {"ok": True, **cat})
            return

        if parsed_path == "/api/arena/leaderboard":
            user, _ = self._get_authenticated_user()
            my_tier_key = "bronze"
            if user:
                my_prof = self.server.db.get_arena_profile(user["id"])
                my_tier_key = compute_rank_tier(my_prof["rp"], my_prof.get("globalRank"))["key"]
            rows = self.server.db.get_arena_leaderboard(limit=100)
            enriched = []
            for r in rows:
                r_info = compute_rank_tier(r["rp"], r["rankPos"])
                enriched.append({
                    **r,
                    "rankKey": r_info["key"],
                    "rankLabel": r_info["label"],
                    "divisionLabel": r_info.get("divisionLabel") or r_info["label"],
                    "rankColor": r_info["color"],
                })
            tier_rows = [x for x in enriched if x["rankKey"] == my_tier_key]
            self._send_json(
                200,
                {
                    "ok": True,
                    "myRankKey": my_tier_key,
                    "leaderboard": enriched,
                    "tierLeaderboard": tier_rows,
                },
            )
            return

        if parsed_path == "/api/admin/me":
            user, _ = self._get_authenticated_user()
            if not user or user.get("role") != "admin" or user.get("isBanned"):
                self._send_json(401, {"error": "Chưa đăng nhập tài khoản quản trị.", "code": "ADMIN_UNAUTHORIZED"})
                return
            self._send_json(200, {"ok": True, "user": _public_user(user)})
            return

        if parsed_path == "/api/admin/overview":
            if not self._is_valid_admin_request():
                self._send_json(401, {"error": "Bạn không có quyền truy cập trang quản trị.", "code": "ADMIN_UNAUTHORIZED"})
                return
            qs = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            search = (qs.get("search") or [""])[0].strip()
            plan_filter = (qs.get("plan") or [""])[0].strip().lower()
            status_filter = (qs.get("status") or [""])[0].strip().lower()
            cfg = self.server.config
            overview = self.server.db.list_users_for_admin(
                today_utc7(),
                search=search,
                plan_filter=plan_filter,
                status_filter=status_filter,
            )
            self._send_json(
                200,
                {
                    "ok": True,
                    "summary": overview["summary"],
                    "users": overview["users"],
                    "dailyLimits": {
                        "free": cfg.daily_ai_limit,
                        "pro": max(cfg.daily_ai_limit, 50),
                        "admin": max(cfg.daily_ai_limit, 500),
                    },
                },
            )
            return

        if parsed_path == "/api/admin/support/tickets":
            if not self._is_valid_admin_request():
                self._send_json(401, {"error": "Mã xác thực quản trị viên không chính xác.", "code": "ADMIN_UNAUTHORIZED"})
                return
            qs = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            status_filter = (qs.get("status") or [""])[0].strip().lower()
            all_tickets = self.server.db.list_all_support_tickets(status=None, limit=300)
            counts = {"all": len(all_tickets), "open": 0, "resolved": 0, "closed": 0}
            for t in all_tickets:
                st = t.get("status", "open")
                if st in counts:
                    counts[st] += 1
            filtered = [t for t in all_tickets if t.get("status") == status_filter] if status_filter in ("open", "resolved", "closed") else all_tickets
            self._send_json(200, {"ok": True, "tickets": filtered, "counts": counts})
            return

        self._send_json(404, {"error": "Không tìm thấy đường dẫn này.", "code": "NOT_FOUND"})

    def do_POST(self) -> None:
        parsed_path = urllib.parse.urlsplit(self.path).path

        if parsed_path == "/api/translate":
            body = self._read_json_body()
            if body is None:
                return
            text = str(body.get("text") or "").strip()
            if not text:
                self._send_json(400, {"error": "Thiếu câu cần dịch."})
                return
            try:
                vi = _translate_en_to_vi(text, static_root=self.server.config.static_root)
            except Exception:
                self._send_json(503, {"error": "Tạm thời không dịch được câu ví dụ. Thử lại sau nhé."})
                return
            self._send_json(200, {"ok": True, "vi": vi})
            return

        if parsed_path == "/api/auth/register":
            body = self._read_json_body()
            if body is None:
                return
            email = str(body.get("email") or "").strip().lower()
            password = str(body.get("password") or "")
            display_name = str(body.get("displayName") or "").strip()

            if not _EMAIL_RE.match(email):
                self._send_json(400, {"error": "Địa chỉ email không hợp lệ.", "code": "INVALID_EMAIL"})
                return
            if len(password) < 6 or len(password) > 128:
                self._send_json(400, {"error": "Mật khẩu cần từ 6 đến 128 ký tự.", "code": "WEAK_PASSWORD"})
                return

            try:
                user = self.server.db.create_user(email, hash_password(password), display_name)
            except DuplicateEmailError as exc:
                self._send_json(409, {"error": str(exc), "code": "EMAIL_EXISTS"})
                return

            local_state = body.get("localState") if isinstance(body.get("localState"), dict) else {}
            saved_state = self.server.db.save_vocab_state(user["id"], local_state)
            raw_token = issue_session(self.server.db, user["id"], ttl_seconds=SESSION_TTL_SECONDS)
            cookie = format_cookie(SESSION_COOKIE_NAME, raw_token, max_age=SESSION_TTL_SECONDS, secure=self._is_https())
            self._send_json(200, {"user": _public_user(user), "state": saved_state}, cookies=[cookie])
            return

        if parsed_path == "/api/auth/login":
            body = self._read_json_body()
            if body is None:
                return
            email = str(body.get("email") or "").strip().lower()
            password = str(body.get("password") or "")
            user = self.server.db.get_user_by_email(email)
            if not user or not verify_password(password, user.get("passwordHash")):
                self._send_json(401, {"error": "Email hoặc mật khẩu chưa chính xác.", "code": "INVALID_CREDENTIALS"})
                return
            if user.get("isBanned"):
                self._send_json(
                    403,
                    {
                        "error": "Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ quản trị viên.",
                        "code": "ACCOUNT_BANNED",
                    },
                )
                return

            cloud_state = self.server.db.get_vocab_state(user["id"])
            local_state = body.get("localState") if isinstance(body.get("localState"), dict) else None
            if local_state:
                merged = merge_vocab_states(cloud_state, local_state)
                final_state = self.server.db.save_vocab_state(user["id"], merged)
            else:
                final_state = cloud_state

            raw_token = issue_session(self.server.db, user["id"], ttl_seconds=SESSION_TTL_SECONDS)
            cookie = format_cookie(SESSION_COOKIE_NAME, raw_token, max_age=SESSION_TTL_SECONDS, secure=self._is_https())
            self._send_json(200, {"user": _public_user(user), "state": final_state}, cookies=[cookie])
            return

        if parsed_path == "/api/auth/forgot-password":
            body = self._read_json_body()
            if body is None:
                return
            email_addr = str(body.get("email") or "").strip().lower()
            if not email_addr or "@" not in email_addr:
                self._send_json(400, {"error": "Vui lòng nhập địa chỉ email hợp lệ."})
                return
            smtp_host = (os.environ.get("SMTP_HOST") or "").strip()
            smtp_user = (os.environ.get("SMTP_USER") or "").strip()
            smtp_pass = (os.environ.get("SMTP_PASS") or "").strip()
            if not (smtp_host and smtp_user and smtp_pass):
                self._send_json(
                    503,
                    {
                        "error": "Hệ thống gửi email khôi phục chưa được cấu hình SMTP. Bạn có thể đăng nhập bằng Google hoặc gửi yêu cầu qua mục Hỗ trợ.",
                        "code": "SMTP_NOT_CONFIGURED",
                    },
                )
                return
            user = self.server.db.get_user_by_email(email_addr)
            if user and not user.get("isBanned"):
                code = f"{secrets.randbelow(900000) + 100000}"
                self.server.db.create_password_reset_code(user["id"], hash_token(code), ttl_sec=900)
                try:
                    msg = email.message.EmailMessage()
                    msg["Subject"] = "VocabDaily — Mã khôi phục mật khẩu"
                    msg["From"] = (os.environ.get("SMTP_FROM") or smtp_user).strip()
                    msg["To"] = email_addr
                    msg.set_content(
                        f"Xin chào {user.get('displayName') or 'bạn'},\n\n"
                        f"Mã xác nhận đặt lại mật khẩu VocabDaily của bạn là: {code}\n"
                        f"Mã có hiệu lực trong 15 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này."
                    )
                    smtp_port = int(os.environ.get("SMTP_PORT") or "587")
                    with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as srv:
                        srv.starttls()
                        srv.login(smtp_user, smtp_pass)
                        srv.send_message(msg)
                except Exception:
                    self._send_json(502, {"error": "Không thể gửi email lúc này. Vui lòng thử lại sau ít phút."})
                    return
            self._send_json(200, {"ok": True, "message": "Nếu email tồn tại trong hệ thống, mã 6 số đã được gửi tới hộp thư của bạn (hiệu lực 15 phút)."})
            return

        if parsed_path == "/api/auth/reset-password":
            body = self._read_json_body()
            if body is None:
                return
            email_addr = str(body.get("email") or "").strip().lower()
            code = str(body.get("code") or "").strip()
            new_pw = str(body.get("newPassword") or "")
            if not email_addr or not code or len(new_pw) < 6:
                self._send_json(400, {"error": "Vui lòng nhập đầy đủ email, mã 6 số và mật khẩu mới (từ 6 ký tự)."})
                return
            ok = self.server.db.consume_password_reset_code(email_addr, hash_token(code), hash_password(new_pw))
            if not ok:
                self._send_json(400, {"error": "Mã xác nhận không đúng hoặc đã hết hạn."})
                return
            self._send_json(200, {"ok": True, "message": "Đã đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới."})
            return

        if parsed_path == "/api/auth/google":
            body = self._read_json_body()
            if body is None:
                return
            credential = str(body.get("credential") or "").strip()
            try:
                ginfo = verify_google_id_token(
                    credential,
                    self.server.config.google_client_id,
                    fetcher=self.server.google_token_fetcher,
                )
            except AuthError as exc:
                self._send_json(exc.status_code, {"error": str(exc), "code": "GOOGLE_AUTH_FAILED"})
                return

            try:
                user = self.server.db.upsert_google_user(ginfo["sub"], ginfo["email"], ginfo["name"])
            except AccountConflictError as exc:
                self._send_json(409, {"error": str(exc), "code": "ACCOUNT_CONFLICT"})
                return
            if user.get("isBanned"):
                self._send_json(
                    403,
                    {
                        "error": "Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ quản trị viên.",
                        "code": "ACCOUNT_BANNED",
                    },
                )
                return
            cloud_state = self.server.db.get_vocab_state(user["id"])
            local_state = body.get("localState") if isinstance(body.get("localState"), dict) else None
            if local_state:
                merged = merge_vocab_states(cloud_state, local_state)
                final_state = self.server.db.save_vocab_state(user["id"], merged)
            else:
                final_state = cloud_state

            raw_token = issue_session(self.server.db, user["id"], ttl_seconds=SESSION_TTL_SECONDS)
            cookie = format_cookie(SESSION_COOKIE_NAME, raw_token, max_age=SESSION_TTL_SECONDS, secure=self._is_https())
            self._send_json(200, {"user": _public_user(user), "state": final_state}, cookies=[cookie])
            return

        if parsed_path == "/api/auth/logout":
            body = self._read_json_body()
            if body is None:
                return
            _, tok_hash = self._get_authenticated_user()
            if tok_hash:
                self.server.db.delete_session(tok_hash)
            clear_cookie = format_cookie(SESSION_COOKIE_NAME, "", max_age=0, secure=self._is_https())
            self._send_json(200, {"ok": True}, cookies=[clear_cookie])
            return

        if parsed_path in ("/api/ai", "/api/ai/generate"):
            body = self._read_json_body()
            if body is None:
                return
            user, _ = self._get_authenticated_user()
            actor_key, new_guest_cookie = self._resolve_actor_and_guest_cookie(user)
            cookies_out = [new_guest_cookie] if new_guest_cookie else []
            cfg = self.server.config
            day_key = today_utc7()

            # Secondary per-IP daily safety cap for unauthenticated traffic (prevents cookie-clearing abuse)
            ip_cap_key = f"ipcap:{self._client_ip_hash()}"
            ip_cap_limit = max(cfg.daily_ai_limit * 3, 15)
            reserved_ip_cap = False
            if not user:
                reserved_ip_cap, _ = self.server.db.try_reserve_ai_quota(ip_cap_key, day_key, ip_cap_limit)
                if not reserved_ip_cap:
                    self._send_json(
                        429,
                        {
                            "error": f"Hạn mức miễn phí dành cho khách đã hết. Đăng nhập để nhận {cfg.daily_ai_limit} lượt mỗi ngày.",
                            "code": "QUOTA_EXCEEDED",
                        },
                        cookies=cookies_out,
                    )
                    return

            try:
                is_admin = bool(user and user.get("role") == "admin")
                out = execute_free_pool_ai(
                    quota_store=SqliteQuotaStore(self.server.db),
                    actor_key=actor_key,
                    pool_config=cfg.to_free_pool_config(is_admin=is_admin),
                    daily_limit=self._effective_ai_limit(user),
                    payload=body,
                    day_key=day_key,
                    transport=self.server.ai_transport,
                )
                self._send_json(200, out, cookies=cookies_out)
            except ProxyError as exc:
                if reserved_ip_cap:
                    self.server.db.release_ai_quota(ip_cap_key, day_key)
                self._send_json(
                    exc.status_code,
                    {"error": str(exc), "code": exc.code},
                    cookies=cookies_out,
                )
            except Exception:
                if reserved_ip_cap:
                    self.server.db.release_ai_quota(ip_cap_key, day_key)
                raise
            return

        if parsed_path == "/api/support/tickets":
            body = self._read_json_body()
            if body is None:
                return
            subject = str(body.get("subject") or "").strip()
            message = str(body.get("message") or "").strip()
            category = str(body.get("category") or "general").strip().lower()
            contact_email = str(body.get("contactEmail") or "").strip().lower()

            if len(subject) < 3 or len(subject) > 160:
                self._send_json(400, {"error": "Tiêu đề cần từ 3 đến 160 ký tự.", "code": "INVALID_SUBJECT"})
                return
            if len(message) < 5 or len(message) > 3000:
                self._send_json(400, {"error": "Nội dung khiếu nại/góp ý cần từ 5 đến 3000 ký tự.", "code": "INVALID_MESSAGE"})
                return
            if contact_email and not _EMAIL_RE.match(contact_email):
                self._send_json(400, {"error": "Email liên hệ không hợp lệ.", "code": "INVALID_EMAIL"})
                return

            user, _ = self._get_authenticated_user()
            cookies_out: list[str] = []
            cookies = parse_cookies(self.headers.get("Cookie"))
            guest_id = verify_guest_token(cookies.get(GUEST_COOKIE_NAME), self.server.config.secret_salt)
            if not guest_id:
                guest_id = secrets.token_hex(12)
                signed = sign_guest_token(guest_id, self.server.config.secret_salt)
                cookies_out.append(format_cookie(GUEST_COOKIE_NAME, signed, max_age=GUEST_TTL_SECONDS, secure=self._is_https()))

            ticket = self.server.db.create_support_ticket(
                user_id=user["id"] if user else None,
                guest_key=guest_id,
                contact_email=contact_email or (user["email"] if user else ""),
                user_name=(user["displayName"] if user else str(body.get("userName") or "Khách").strip()[:80] or "Khách"),
                category=category,
                subject=subject,
                message=message,
            )
            self._send_json(201, {"ok": True, "ticket": ticket}, cookies=cookies_out)
            return

        if parsed_path == "/api/admin/login":
            body = self._read_json_body()
            if body is None:
                return
            email = str(body.get("email") or "").strip().lower()
            password = str(body.get("password") or "")
            user = self.server.db.get_user_by_email(email)
            if not user or not verify_password(password, user.get("passwordHash")):
                self._send_json(401, {"error": "Email hoặc mật khẩu quản trị chưa chính xác.", "code": "INVALID_CREDENTIALS"})
                return
            if user.get("role") != "admin":
                self._send_json(403, {"error": "Tài khoản này không có quyền quản trị viên.", "code": "FORBIDDEN"})
                return
            if user.get("isBanned"):
                self._send_json(
                    403,
                    {
                        "error": "Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ quản trị viên.",
                        "code": "ACCOUNT_BANNED",
                    },
                )
                return
            raw_token = issue_session(self.server.db, user["id"], ttl_seconds=SESSION_TTL_SECONDS)
            cookie = format_cookie(SESSION_COOKIE_NAME, raw_token, max_age=SESSION_TTL_SECONDS, secure=self._is_https())
            self._send_json(200, {"ok": True, "user": _public_user(user)}, cookies=[cookie])
            return

        if parsed_path == "/api/admin/users/plan":
            if not self._is_valid_admin_request():
                self._send_json(401, {"error": "Bạn không có quyền thực hiện thao tác này.", "code": "ADMIN_UNAUTHORIZED"})
                return
            body = self._read_json_body()
            if body is None:
                return
            try:
                target_id = int(body.get("userId") or 0)
            except (TypeError, ValueError):
                target_id = 0
            if target_id <= 0:
                self._send_json(400, {"error": "Mã người dùng không hợp lệ.", "code": "INVALID_USER_ID"})
                return
            plan = str(body.get("plan") or "").strip().lower()
            if plan not in ("free", "pro"):
                self._send_json(400, {"error": "Gói tài khoản phải là free hoặc pro.", "code": "INVALID_PLAN"})
                return
            updated = self.server.db.set_user_plan(target_id, plan)
            if not updated:
                self._send_json(404, {"error": "Không tìm thấy người dùng.", "code": "USER_NOT_FOUND"})
                return
            self._send_json(200, {"ok": True, "user": _public_user(updated)})
            return

        if parsed_path == "/api/admin/users/ban":
            if not self._is_valid_admin_request():
                self._send_json(401, {"error": "Bạn không có quyền thực hiện thao tác này.", "code": "ADMIN_UNAUTHORIZED"})
                return
            body = self._read_json_body()
            if body is None:
                return
            try:
                target_id = int(body.get("userId") or 0)
            except (TypeError, ValueError):
                target_id = 0
            if target_id <= 0:
                self._send_json(400, {"error": "Mã người dùng không hợp lệ.", "code": "INVALID_USER_ID"})
                return
            raw_banned = body.get("isBanned")
            if not isinstance(raw_banned, bool):
                self._send_json(400, {"error": "Trạng thái khóa không hợp lệ.", "code": "INVALID_BAN_FLAG"})
                return
            actor, _ = self._get_authenticated_user()
            if actor and actor["id"] == target_id:
                self._send_json(400, {"error": "Không thể tự khóa tài khoản quản trị đang đăng nhập.", "code": "CANNOT_MODIFY_SELF"})
                return
            updated = self.server.db.set_user_banned(target_id, raw_banned)
            if not updated:
                self._send_json(404, {"error": "Không tìm thấy người dùng.", "code": "USER_NOT_FOUND"})
                return
            self._send_json(200, {"ok": True, "user": _public_user(updated)})
            return

        if parsed_path == "/api/admin/users/delete":
            if not self._is_valid_admin_request():
                self._send_json(401, {"error": "Bạn không có quyền thực hiện thao tác này.", "code": "ADMIN_UNAUTHORIZED"})
                return
            body = self._read_json_body()
            if body is None:
                return
            try:
                target_id = int(body.get("userId") or 0)
            except (TypeError, ValueError):
                target_id = 0
            if target_id <= 0:
                self._send_json(400, {"error": "Mã người dùng không hợp lệ.", "code": "INVALID_USER_ID"})
                return
            actor, _ = self._get_authenticated_user()
            if actor and actor["id"] == target_id:
                self._send_json(400, {"error": "Không thể tự xóa tài khoản quản trị đang đăng nhập.", "code": "CANNOT_MODIFY_SELF"})
                return
            deleted = self.server.db.delete_user_account(target_id)
            if not deleted:
                self._send_json(404, {"error": "Không tìm thấy người dùng.", "code": "USER_NOT_FOUND"})
                return
            self._send_json(200, {"ok": True})
            return

        if parsed_path == "/api/admin/support/tickets/update":
            if not self._is_valid_admin_request():
                self._send_json(401, {"error": "Mã xác thực quản trị viên không chính xác.", "code": "ADMIN_UNAUTHORIZED"})
                return
            body = self._read_json_body()
            if body is None:
                return
            try:
                ticket_id = int(body.get("id") or 0)
            except (TypeError, ValueError):
                ticket_id = 0
            if ticket_id <= 0:
                self._send_json(400, {"error": "Mã yêu cầu không hợp lệ.", "code": "INVALID_TICKET_ID"})
                return
            status = body.get("status")
            if status is not None and str(status).strip().lower() not in ("open", "resolved", "closed"):
                self._send_json(400, {"error": "Trạng thái không hợp lệ.", "code": "INVALID_STATUS"})
                return
            updated = self.server.db.update_support_ticket_admin(
                ticket_id,
                status=str(status).strip().lower() if status is not None else None,
                admin_reply=str(body.get("adminReply") or "").strip() if "adminReply" in body else None,
            )
            if not updated:
                self._send_json(404, {"error": "Không tìm thấy yêu cầu hỗ trợ.", "code": "TICKET_NOT_FOUND"})
                return
            self._send_json(200, {"ok": True, "ticket": updated})
            return

        if parsed_path == "/api/arena/queue/join":
            body = self._read_json_body()
            if body is None:
                return
            actor_key, user, guest_id, cookies_to_set = self._resolve_arena_actor()
            mode = str(body.get("mode") or "ranked").strip().lower()
            if user:
                prof = self.server.db.get_arena_profile(user["id"])
                p_tier = compute_rank_tier(prof["rp"], prof.get("globalRank"))["tier"]
                rp_val = int(prof["rp"])
                dname = str(user.get("displayName") or "Người chơi")
            else:
                p_tier = 1
                rp_val = 0
                dname = "Khách"
            res = self.server.matchmaker.join_queue(
                actor_key=actor_key,
                user_id=int(user["id"]) if user else None,
                guest_key=guest_id,
                display_name=dname,
                tier=p_tier,
                rp=rp_val,
                mode=mode if mode in ("ranked", "practice") else "ranked",
            )
            self._send_json(200, res, cookies=cookies_to_set)
            return

        if parsed_path == "/api/arena/queue/cancel":
            actor_key, _, _, cookies_to_set = self._resolve_arena_actor()
            res = self.server.matchmaker.cancel_queue(actor_key)
            self._send_json(200, res, cookies=cookies_to_set)
            return

        if parsed_path == "/api/arena/ready":
            body = self._read_json_body()
            if body is None:
                return
            actor_key, _, _, cookies_to_set = self._resolve_arena_actor()
            room_id = str(body.get("roomId") or "").strip()
            accept = bool(body.get("accept"))
            res = self.server.matchmaker.respond_ready(
                actor_key,
                room_id=room_id,
                accept=accept,
                launch_callback=self._launch_matchmaking_room,
            )
            self._send_json(200 if res.get("ok") else 400, res, cookies=cookies_to_set)
            return

        if parsed_path == "/api/arena/match/progress":
            body = self._read_json_body()
            if body is None:
                return
            actor_key, _, _, cookies_to_set = self._resolve_arena_actor()
            try:
                match_id = int(body.get("matchId") or 0)
                answered = int(body.get("answeredCount") or 0)
            except (TypeError, ValueError):
                self._send_json(400, {"error": "Dữ liệu tiến độ không hợp lệ."})
                return
            res = self.server.matchmaker.update_progress(match_id, actor_key, answered)
            if not res.get("finalized") and self.server.matchmaker.should_forfeit_opponent(match_id, actor_key):
                lroom = self.server.matchmaker.get_live_room_for_match(match_id)
                if lroom and not lroom.finalized:
                    exam = get_exam_by_id(lroom.exam_id, base_dir=self.server.config.static_root)
                    if exam:
                        results_by_actor = self._finalize_pvp_room(lroom, exam)
                        res["finalized"] = True
                        res["opponentSubmitted"] = True
                        res["finalResult"] = results_by_actor.get(actor_key)
            self._send_json(200, res, cookies=cookies_to_set)
            return

        if parsed_path == "/api/arena/start":
            body = self._read_json_body()
            if body is None:
                return
            user, _ = self._get_authenticated_user()
            cookies_out: list[str] = []
            cookies = parse_cookies(self.headers.get("Cookie"))
            guest_id = verify_guest_token(cookies.get(GUEST_COOKIE_NAME), self.server.config.secret_salt)
            if not guest_id:
                guest_id = secrets.token_hex(12)
                signed = sign_guest_token(guest_id, self.server.config.secret_salt)
                cookies_out.append(format_cookie(GUEST_COOKIE_NAME, signed, max_age=GUEST_TTL_SECONDS, secure=self._is_https()))

            req_mode = str(body.get("mode") or "ranked").strip().lower()
            req_exam_id = str(body.get("examId") or "").strip()
            req_rank_key = str(body.get("rankKey") or "").strip().lower()

            if user:
                prof = self.server.db.get_arena_profile(user["id"])
                player_rank = compute_rank_tier(prof["rp"], prof.get("globalRank"))
                played_set = set(prof.get("playedRankedIds") or [])
            else:
                player_rank = compute_rank_tier(0, None)
                played_set = set()

            if req_exam_id:
                exam = get_exam_by_id(req_exam_id, base_dir=self.server.config.static_root)
            else:
                exam = pick_recommended_exam(
                    player_rank["tier"],
                    played_set,
                    preferred_rank_key=req_rank_key,
                    base_dir=self.server.config.static_root,
                )
            if not exam:
                self._send_json(404, {"error": "Không tìm thấy đề Reading phù hợp.", "code": "EXAM_NOT_FOUND"}, cookies=cookies_out)
                return

            is_ranked = bool(user and req_mode == "ranked" and exam["id"] not in played_set)
            real_ghost = self.server.db.pick_real_ghost_match(exam["id"], exclude_user_id=user["id"] if user else None)
            ghost = real_ghost or build_benchmark_ghost(exam["rankTier"], seed_key=f"{exam['id']}:{int(time.time()) // 300}")

            match = self.server.db.create_arena_match(
                user_id=user["id"] if user else None,
                guest_key=guest_id,
                exam_id=exam["id"],
                exam_tier=exam["rankTier"],
                is_ranked=is_ranked,
                total_questions=exam["totalQuestions"],
                ghost_name=ghost["name"],
                ghost_correct=ghost["correct"],
                ghost_duration_sec=ghost["durationSec"],
            )
            self._send_json(
                200,
                {
                    "ok": True,
                    "matchId": match["id"],
                    "isRanked": is_ranked,
                    "practiceReason": (
                        "Đăng nhập để tính điểm Rank & lên Bảng xếp hạng."
                        if not user and req_mode == "ranked"
                        else ("Bạn đã đánh Rank đề này trước đó — lượt này tính Luyện tập (0 RP)." if user and req_mode == "ranked" and not is_ranked else "")
                    ),
                    "timeLimitSec": MATCH_TIME_LIMIT_SEC,
                    "opponent": {"name": ghost["name"], "isBenchmark": bool(ghost.get("isBenchmark"))},
                    "exam": strip_answers_for_client(exam),
                },
                cookies=cookies_out,
            )
            return

        if parsed_path == "/api/arena/submit":
            body = self._read_json_body()
            if body is None:
                return
            try:
                match_id = int(body.get("matchId") or 0)
            except (TypeError, ValueError):
                match_id = 0
            if match_id <= 0:
                self._send_json(400, {"error": "Mã trận đấu không hợp lệ.", "code": "INVALID_MATCH_ID"})
                return
            match = self.server.db.get_arena_match(match_id)
            if not match:
                self._send_json(404, {"error": "Không tìm thấy trận đấu.", "code": "MATCH_NOT_FOUND"})
                return
            if match["submittedAt"] > 0:
                self._send_json(409, {"error": "Trận đấu này đã được nộp bài trước đó.", "code": "ALREADY_SUBMITTED"})
                return

            user, _ = self._get_authenticated_user()
            cookies = parse_cookies(self.headers.get("Cookie"))
            guest_id = verify_guest_token(cookies.get(GUEST_COOKIE_NAME), self.server.config.secret_salt) or ""
            if match["userId"] is not None:
                if not user or user["id"] != match["userId"]:
                    self._send_json(403, {"error": "Bạn không có quyền nộp bài cho trận đấu này.", "code": "FORBIDDEN"})
                    return
            elif match["guestKey"] and match["guestKey"] != guest_id:
                self._send_json(403, {"error": "Phiên trận đấu không khớp.", "code": "FORBIDDEN"})
                return

            exam = get_exam_by_id(match["examId"], base_dir=self.server.config.static_root)
            if not exam:
                self._send_json(404, {"error": "Không tìm thấy dữ liệu đề thi.", "code": "EXAM_NOT_FOUND"})
                return

            now_ts = int(time.time())
            elapsed_sec = max(1, now_ts - int(match["startedAt"]))
            if elapsed_sec > MATCH_TIME_LIMIT_SEC + SUBMIT_GRACE_SEC:
                elapsed_sec = MATCH_TIME_LIMIT_SEC

            raw_answers = body.get("answers") if isinstance(body.get("answers"), dict) else {}
            try:
                tab_switches = max(0, min(999, int(body.get("tabSwitches") or 0)))
            except (TypeError, ValueError):
                tab_switches = 0

            graded = grade_exam_submission(exam, raw_answers)
            match_band = estimate_match_band(graded["correctCount"], graded["totalQuestions"], exam["rankTier"])

            # Check if this match belongs to a real human-vs-human Live PvP Room
            actor_key = f"user:{user['id']}" if user else f"guest:{guest_id}"
            live_room = self.server.matchmaker.get_live_room_for_match(match_id)
            if live_room and not live_room.is_bot and actor_key in live_room.players:
                both_done, lroom = self.server.matchmaker.record_pvp_submission(
                    match_id,
                    actor_key,
                    correct_count=graded["correctCount"],
                    duration_sec=elapsed_sec,
                    answers=raw_answers,
                    tab_switches=tab_switches,
                    graded=graded,
                    match_band=match_band,
                )
                exam_public = {
                    "id": exam["id"],
                    "number": exam.get("number"),
                    "title": exam.get("title"),
                    "topic": exam.get("topic"),
                    "rankLabel": exam.get("rankLabel"),
                    "bandTarget": exam.get("bandTarget"),
                    "totalQuestions": exam.get("totalQuestions"),
                    "paragraphs": exam.get("paragraphs") or [],
                }
                if not both_done and lroom:
                    opp_p = next((p for k, p in lroom.players.items() if k != actor_key), None)
                    prof_cur = self.server.db.get_arena_profile(user["id"]) if user else None
                    rank_cur = compute_rank_tier(prof_cur["rp"], prof_cur.get("globalRank")) if prof_cur else compute_rank_tier(0, None)
                    self._send_json(
                        200,
                        {
                            "ok": True,
                            "pendingOpponent": True,
                            "match": {**match, "durationSec": elapsed_sec, "correctCount": graded["correctCount"], "scorePct": graded["scorePct"]},
                            "exam": exam_public,
                            "grading": graded,
                            "matchBand": match_band,
                            "outcome": {"outcome": "pending", "rpDelta": 0, "speedBonus": 0, "streakBonus": 0},
                            "opponent": {
                                "name": opp_p["displayName"] if opp_p else match["ghostName"],
                                "correctCount": 0,
                                "durationSec": 0,
                                "answeredCount": int(opp_p["answeredCount"]) if opp_p else 0,
                                "submitted": False,
                            },
                            "profile": prof_cur,
                            "rank": rank_cur,
                        },
                    )
                    return

                if both_done and lroom:
                    results_by_actor = self._finalize_pvp_room(lroom, exam)
                    self._send_json(200, results_by_actor[actor_key])
                    return

            if user:
                prof_before = self.server.db.get_arena_profile(user["id"])
                p_tier = compute_rank_tier(prof_before["rp"], prof_before.get("globalRank"))["tier"]
                win_streak_before = prof_before["winStreak"]
            else:
                p_tier = 1
                win_streak_before = 0

            outcome_info = compute_match_outcome_and_rp(
                correct_count=graded["correctCount"],
                total_questions=graded["totalQuestions"],
                duration_sec=elapsed_sec,
                ghost_correct=match["ghostCorrect"],
                ghost_duration_sec=match["ghostDurationSec"],
                exam_tier=exam["rankTier"],
                player_tier=p_tier,
                current_win_streak=win_streak_before,
                is_ranked=match["isRanked"],
                tab_switches=tab_switches,
            )

            completed = self.server.db.complete_arena_match(
                match_id,
                duration_sec=elapsed_sec,
                correct_count=graded["correctCount"],
                score_pct=graded["scorePct"],
                outcome=outcome_info["outcome"],
                rp_delta=outcome_info["rpDelta"],
                match_band=match_band,
                tab_switches=tab_switches,
                answers_obj=raw_answers,
            )
            if not completed:
                self._send_json(409, {"error": "Trận đấu đã được nộp trước đó.", "code": "ALREADY_SUBMITTED"})
                return

            if user:
                prof_after = self.server.db.get_arena_profile(user["id"])
                rank_after = compute_rank_tier(prof_after["rp"], prof_after.get("globalRank"))
            else:
                prof_after = None
                rank_after = compute_rank_tier(0, None)

            self._send_json(
                200,
                {
                    "ok": True,
                    "match": completed,
                    "exam": {
                        "id": exam["id"],
                        "number": exam.get("number"),
                        "title": exam.get("title"),
                        "topic": exam.get("topic"),
                        "rankLabel": exam.get("rankLabel"),
                        "bandTarget": exam.get("bandTarget"),
                        "totalQuestions": exam.get("totalQuestions"),
                        "paragraphs": exam.get("paragraphs") or [],
                    },
                    "grading": graded,
                    "matchBand": match_band,
                    "outcome": outcome_info,
                    "opponent": {
                        "name": match["ghostName"],
                        "correctCount": match["ghostCorrect"],
                        "durationSec": match["ghostDurationSec"],
                    },
                    "profile": prof_after,
                    "rank": rank_after,
                },
            )
            return

        if parsed_path.startswith("/api/courses/") and parsed_path.endswith("/batch"):
            parts = [p for p in parsed_path.split("/") if p]
            course_id = parts[2] if len(parts) == 4 else ""
            body = self._read_json_body()
            if body is None:
                return
            mode = body.get("mode", "full")
            topics = body.get("topics") if isinstance(body.get("topics"), list) else []
            try:
                total_days = int(body.get("totalDays") or 120)
                day = int(body.get("day") or 1)
            except (TypeError, ValueError):
                self._send_json(400, {"error": "Số ngày học không hợp lệ.", "code": "INVALID_DAYS"})
                return
            res = get_course_batch(
                course_id=course_id,
                mode=mode,
                topics=topics,
                total_days=total_days,
                day=day,
                base_dir=self.server.config.static_root,
            )
            if not res:
                self._send_json(404, {"error": "Không tìm thấy khóa học.", "code": "COURSE_NOT_FOUND"})
                return
            self._send_json(200, res)
            return

        if parsed_path == "/api/arena/friends/request":
            user, _ = self._get_authenticated_user()
            if not user:
                self._send_json(401, {"error": "Vui lòng đăng nhập để kết bạn.", "code": "UNAUTHORIZED"})
                return
            body = self._read_json_body()
            if body is None:
                return
            raw_id = str(body.get("targetUserId") or "").strip().lstrip("#")
            if not raw_id.isdigit():
                self._send_json(400, {"error": "Mã ID không hợp lệ. Vui lòng nhập số ID (ví dụ: 12).", "code": "INVALID_ID"})
                return
            ok, msg = self.server.db.send_friend_request(user["id"], int(raw_id))
            self._send_json(200 if ok else 400, {"ok": ok, "message": msg, "error": "" if ok else msg})
            return

        if parsed_path == "/api/arena/friends/respond":
            user, _ = self._get_authenticated_user()
            if not user:
                self._send_json(401, {"error": "Vui lòng đăng nhập.", "code": "UNAUTHORIZED"})
                return
            body = self._read_json_body()
            if body is None:
                return
            try:
                req_id = int(body.get("requesterId") or 0)
            except (TypeError, ValueError):
                req_id = 0
            accept = bool(body.get("accept"))
            ok, msg = self.server.db.respond_friend_request(user["id"], req_id, accept)
            self._send_json(200 if ok else 400, {"ok": ok, "message": msg, "error": "" if ok else msg})
            return

        if parsed_path == "/api/arena/friends/remove":
            user, _ = self._get_authenticated_user()
            if not user:
                self._send_json(401, {"error": "Vui lòng đăng nhập.", "code": "UNAUTHORIZED"})
                return
            body = self._read_json_body()
            if body is None:
                return
            try:
                fid = int(body.get("friendId") or 0)
            except (TypeError, ValueError):
                fid = 0
            removed = self.server.db.remove_friend(user["id"], fid)
            self._send_json(200, {"ok": removed})
            return

        if parsed_path == "/api/admin/arena/exams":
            user, _ = self._get_authenticated_user()
            if not user or user.get("role") != "admin":
                self._send_json(403, {"error": "Chỉ quản trị viên mới có quyền thêm đề thi.", "code": "FORBIDDEN"})
                return
            body = self._read_json_body()
            if body is None:
                return
            ok, result = admin_upsert_exam(body, base_dir=self.server.config.static_root, exam_id=None)
            if not ok:
                self._send_json(400, {"error": str(result), "code": "INVALID_EXAM"})
                return
            self._send_json(200, {"ok": True, "exam": result})
            return
            return

        self._send_json(404, {"error": "Không tìm thấy API này.", "code": "NOT_FOUND"})

    def do_PUT(self) -> None:
        parsed_path = urllib.parse.urlsplit(self.path).path
        if parsed_path == "/api/vocab/state":
            user, _ = self._get_authenticated_user()
            if not user:
                self._send_json(401, {"error": "Phiên đăng nhập đã hết hạn.", "code": "UNAUTHORIZED"})
                return
            body = self._read_json_body()
            if body is None:
                return
            if "deck" not in body or not isinstance(body.get("deck"), list):
                self._send_json(400, {"error": "Thiếu danh sách từ vựng (deck) hợp lệ.", "code": "INVALID_STATE"})
                return
            saved = self.server.db.save_vocab_state(user["id"], body)
            self._send_json(200, {"ok": True, "updatedAt": saved["updatedAt"]})
            return

        if parsed_path == "/api/auth/profile":
            user, _ = self._get_authenticated_user()
            if not user:
                self._send_json(401, {"error": "Vui lòng đăng nhập để cập nhật hồ sơ.", "code": "UNAUTHORIZED"})
                return
            body = self._read_json_body()
            if body is None:
                return
            display_name = body.get("displayName")
            avatar_url = body.get("avatarUrl")
            if display_name is not None:
                clean_name = str(display_name).strip()
                if not clean_name or len(clean_name) > 60:
                    self._send_json(400, {"error": "Tên hiển thị cần từ 1 đến 60 ký tự.", "code": "INVALID_NAME"})
                    return
            if avatar_url is not None:
                av_str = str(avatar_url).strip()
                if av_str and not av_str.startswith("preset:") and not (av_str.startswith("data:image/") and len(av_str) <= 65536):
                    self._send_json(400, {"error": "Ảnh đại diện không hợp lệ hoặc vượt quá 64KB.", "code": "INVALID_AVATAR"})
                    return
            updated = self.server.db.update_user_profile(
                user["id"],
                display_name=str(display_name).strip() if display_name is not None else None,
                avatar_url=str(avatar_url).strip() if avatar_url is not None else None,
            )
            self._send_json(200, {"ok": True, "user": _public_user(updated)})
            return

        if parsed_path.startswith("/api/admin/arena/exams/"):
            user, _ = self._get_authenticated_user()
            if not user or user.get("role") != "admin":
                self._send_json(403, {"error": "Chỉ quản trị viên mới có quyền sửa đề thi.", "code": "FORBIDDEN"})
                return
            exam_id = parsed_path.rsplit("/", 1)[-1].strip()
            body = self._read_json_body()
            if body is None:
                return
            ok, result = admin_upsert_exam(body, base_dir=self.server.config.static_root, exam_id=exam_id)
            if not ok:
                self._send_json(400, {"error": str(result), "code": "INVALID_EXAM"})
                return
            self._send_json(200, {"ok": True, "exam": result})
            return

        self._send_json(404, {"error": "Không tìm thấy API này.", "code": "NOT_FOUND"})


def create_http_server(
    config: AppConfig,
    ai_transport: Optional[Callable] = None,
    google_token_fetcher: Optional[Callable] = None,
) -> VocabHTTPServer:
    return VocabHTTPServer(
        (config.host, config.port),
        VocabRequestHandler,
        config=config,
        ai_transport=ai_transport,
        google_token_fetcher=google_token_fetcher,
    )


def main() -> None:
    cfg = load_config_from_env()
    httpd = create_http_server(cfg)
    has_ai = cfg.to_free_pool_config().has_any_provider()
    ai_status = f"BẬT ({cfg.daily_ai_limit} lượt miễn phí/ngày · Free Pool)" if has_ai else "CHƯA CẤU HÌNH PROVIDER AI (đặt GEMINI_API_KEY / GROQ_API_KEY trong .env)"
    db_status = "PostgreSQL (DATABASE_URL)" if cfg.database_url else f"SQLite ({cfg.data_dir})"
    print(f"VocabDaily Public Server đang chạy tại: http://{cfg.host}:{cfg.port}")
    print(f"  • Cơ sở dữ liệu        : {db_status}")
    print(f"  • AI miễn phí từ Server: {ai_status}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nĐang tắt máy chủ VocabDaily...")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
