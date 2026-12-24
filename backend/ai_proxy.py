import dataclasses
import datetime
import json
import logging
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Callable, Optional, Protocol

from backend.db import Database

logger = logging.getLogger("vocabdaily.ai_proxy")

MAX_PROMPT_CHARS = 24000
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
DEFAULT_GEMINI_MODELS = ("gemini-3.5-flash-lite", "gemini-3.8-flash")
DEFAULT_GROQ_MODELS = ("openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b")
DEFAULT_CF_AI_MODELS = ("@cf/google/gemma-4-26b-a4b-it", "@cf/zai-org/glm-4.7-flash")
DEFAULT_OPENROUTER_MODEL = "openrouter/free"
DEFAULT_ADMIN_AI_BASE_URL = "https://api.deepseek.com/v1/chat/completions"
DEFAULT_ADMIN_AI_MODEL = "deepseek-chat"
DEFAULT_PROVIDER_TIMEOUT_SEC = 15.0
DEFAULT_TOTAL_BUDGET_SEC = 25.0
DEFAULT_CIRCUIT_FAIL_THRESHOLD = 2
DEFAULT_CIRCUIT_COOLDOWN_SEC = 180.0
DEFAULT_ADMIN_RPM_LIMIT = 10
UTC_PLUS_7 = datetime.timezone(datetime.timedelta(hours=7))


class ProviderCircuitBreaker:
    """Thread-safe circuit breaker per (provider, model) to skip failing/rate-limited models in 0ms."""

    def __init__(
        self,
        fail_threshold: int = DEFAULT_CIRCUIT_FAIL_THRESHOLD,
        cooldown_seconds: float = DEFAULT_CIRCUIT_COOLDOWN_SEC,
    ):
        self._lock = threading.Lock()
        self._fail_threshold = max(1, int(fail_threshold))
        self._cooldown_seconds = max(1.0, float(cooldown_seconds))
        self._failures: dict[tuple[str, str], int] = {}
        self._open_until: dict[tuple[str, str], float] = {}

    def is_open(self, provider: str, model: str, now: Optional[float] = None) -> bool:
        t = time.monotonic() if now is None else now
        k = (provider, model)
        with self._lock:
            until = self._open_until.get(k, 0.0)
            if until > t:
                return True
            if until > 0.0:
                self._open_until.pop(k, None)
                self._failures.pop(k, None)
            return False

    def record_success(self, provider: str, model: str) -> None:
        k = (provider, model)
        with self._lock:
            self._failures.pop(k, None)
            self._open_until.pop(k, None)

    def record_failure(
        self,
        provider: str,
        model: str,
        *,
        immediate_trip: bool = False,
        now: Optional[float] = None,
    ) -> bool:
        t = time.monotonic() if now is None else now
        k = (provider, model)
        with self._lock:
            fails = self._failures.get(k, 0) + 1
            self._failures[k] = fails
            if immediate_trip or fails >= self._fail_threshold:
                self._open_until[k] = t + self._cooldown_seconds
                return True
            return False

    def reset(self) -> None:
        with self._lock:
            self._failures.clear()
            self._open_until.clear()


class SlidingWindowRateLimiter:
    """Per-actor burst rate limiter (e.g. 10 RPM for paid Admin AI tier)."""

    def __init__(self, max_requests: int = DEFAULT_ADMIN_RPM_LIMIT, window_seconds: float = 60.0):
        self._lock = threading.Lock()
        self._max_requests = max(1, int(max_requests))
        self._window_seconds = max(1.0, float(window_seconds))
        self._hits: dict[str, list[float]] = {}

    def allow(self, actor_key: str, now: Optional[float] = None) -> bool:
        t = time.monotonic() if now is None else now
        cutoff = t - self._window_seconds
        with self._lock:
            recent = [ts for ts in self._hits.get(actor_key, []) if ts > cutoff]
            if len(recent) >= self._max_requests:
                self._hits[actor_key] = recent
                return False
            recent.append(t)
            self._hits[actor_key] = recent
            return True

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


_DEFAULT_CIRCUIT_BREAKER = ProviderCircuitBreaker()
_ADMIN_BURST_LIMITER = SlidingWindowRateLimiter()

_MODEL_NAME_RE = re.compile(r"^[a-zA-Z0-9._-]{3,64}$")
_DEPRECATED_PREFIXES = ("gemini-2.5", "gemini-2.0", "gemini-1.5", "gemini-4-argon")


def today_utc7() -> str:
    """Return YYYY-MM-DD in Asia/Ho_Chi_Minh (UTC+7) so daily quotas reset at 00:00 UTC+7."""
    return datetime.datetime.now(UTC_PLUS_7).strftime("%Y-%m-%d")


class QuotaStore(Protocol):
    """Storage interface for daily rate limits (SQLite, in-memory, or external KV/Redis/Firestore)."""

    def try_reserve(self, actor_key: str, day_key: str, limit: int) -> tuple[bool, int]: ...
    def release(self, actor_key: str, day_key: str) -> None: ...
    def get_usage(self, actor_key: str, day_key: str) -> int: ...


class SqliteQuotaStore:
    def __init__(self, db: Database):
        self._db = db

    def try_reserve(self, actor_key: str, day_key: str, limit: int) -> tuple[bool, int]:
        return self._db.try_reserve_ai_quota(actor_key, day_key, limit)

    def release(self, actor_key: str, day_key: str) -> None:
        self._db.release_ai_quota(actor_key, day_key)

    def get_usage(self, actor_key: str, day_key: str) -> int:
        return self._db.get_ai_usage(actor_key, day_key)


class InMemoryQuotaStore:
    """Thread-safe in-memory quota store for local dev or unit testing."""

    def __init__(self):
        self._lock = threading.Lock()
        self._counts: dict[tuple[str, str], int] = {}

    def try_reserve(self, actor_key: str, day_key: str, limit: int) -> tuple[bool, int]:
        k = (actor_key, day_key)
        with self._lock:
            used = self._counts.get(k, 0)
            if used >= limit:
                return False, used
            self._counts[k] = used + 1
            return True, used + 1

    def release(self, actor_key: str, day_key: str) -> None:
        k = (actor_key, day_key)
        with self._lock:
            used = self._counts.get(k, 0)
            if used > 0:
                self._counts[k] = used - 1

    def get_usage(self, actor_key: str, day_key: str) -> int:
        with self._lock:
            return self._counts.get((actor_key, day_key), 0)


@dataclasses.dataclass
class FreePoolConfig:
    gemini_api_key: str = ""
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
    use_admin_priority: bool = False
    timeout_seconds: float = DEFAULT_PROVIDER_TIMEOUT_SEC

    def has_any_provider(self) -> bool:
        return bool(
            (self.use_admin_priority and self.admin_ai_api_key.strip())
            or self.gemini_api_key.strip()
            or self.groq_api_key.strip()
            or (self.cf_account_id.strip() and self.cf_ai_token.strip())
            or self.openrouter_api_key.strip()
        )


class ProxyError(Exception):
    def __init__(self, message: str, status_code: int = 400, code: str = "BAD_REQUEST"):
        super().__init__(message)
        self.status_code = status_code
        self.code = code


def normalize_model_name(model: Optional[str]) -> str:
    clean = (model or DEFAULT_GEMINI_MODEL).strip()
    if not clean:
        clean = DEFAULT_GEMINI_MODEL
    if not _MODEL_NAME_RE.match(clean):
        raise ProxyError("Tên model AI không hợp lệ.", status_code=400, code="INVALID_MODEL")
    if any(clean.lower().startswith(p) for p in _DEPRECATED_PREFIXES):
        raise ProxyError(
            f"Model '{clean}' đã ngừng hỗ trợ. Vui lòng dùng '{DEFAULT_GEMINI_MODEL}' hoặc 'gemini-4-hydrogen'.",
            status_code=400,
            code="DEPRECATED_MODEL",
        )
    return clean


def validate_ai_payload(payload: Any) -> tuple[str, str, dict]:
    if not isinstance(payload, dict):
        raise ProxyError("Dữ liệu yêu cầu AI không hợp lệ.", status_code=400, code="INVALID_JSON")

    # Support both unified { task: "scan"|"writing", payload: {...} } and direct { userPrompt, systemPrompt, responseSchema }
    inner = payload.get("payload") if isinstance(payload.get("payload"), dict) else payload
    user_prompt = inner.get("userPrompt")
    system_prompt = inner.get("systemPrompt", "")
    response_schema = inner.get("responseSchema")

    if not isinstance(user_prompt, str) or not user_prompt.strip():
        raise ProxyError("Nội dung yêu cầu AI không được để trống.", status_code=400, code="EMPTY_PROMPT")
    if not isinstance(system_prompt, str):
        raise ProxyError("systemPrompt không hợp lệ.", status_code=400, code="INVALID_SYSTEM_PROMPT")
    if len(user_prompt) + len(system_prompt) > MAX_PROMPT_CHARS:
        raise ProxyError(
            f"Văn bản quá dài (tối đa {MAX_PROMPT_CHARS} ký tự mỗi lần gửi).",
            status_code=400,
            code="PROMPT_TOO_LONG",
        )
    if not isinstance(response_schema, dict) or not response_schema:
        raise ProxyError("responseSchema không hợp lệ.", status_code=400, code="INVALID_SCHEMA")

    return user_prompt.strip(), system_prompt.strip(), response_schema


def _urllib_transport(
    url: str,
    headers: dict[str, str],
    body_bytes: bytes,
    timeout: float = DEFAULT_PROVIDER_TIMEOUT_SEC,
) -> tuple[int, dict]:
    req = urllib.request.Request(url, data=body_bytes, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, json.loads(raw) if raw else {}
    except (ValueError, UnicodeDecodeError) as exc:
        raise ProxyError(
            "Phản hồi từ dịch vụ AI không hợp lệ. Bạn không bị trừ lượt miễn phí.",
            status_code=502,
            code="INVALID_UPSTREAM_RESPONSE",
        ) from exc
    except urllib.error.HTTPError as exc:
        raw_err = ""
        try:
            raw_err = exc.read().decode("utf-8")
        except Exception:
            pass
        try:
            parsed = json.loads(raw_err) if raw_err else {}
        except ValueError:
            parsed = {"error": {"message": raw_err or f"HTTP {exc.code}"}}
        return exc.code, parsed
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise ProxyError(
            "Không thể kết nối tới trợ lý AI. Vui lòng thử lại sau giây lát.",
            status_code=502,
            code="UPSTREAM_NETWORK_ERROR",
        ) from exc


def call_gemini_upstream(
    api_key: str,
    model: str,
    user_prompt: str,
    system_prompt: str,
    response_schema: dict,
    transport: Optional[Callable[[str, dict[str, str], bytes], tuple[int, dict]]] = None,
) -> dict:
    clean_model = normalize_model_name(model)
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{clean_model}:generateContent"
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": api_key,
    }
    body: dict[str, Any] = {
        "contents": [{"parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseSchema": response_schema,
        },
    }
    if system_prompt:
        body["systemInstruction"] = {"parts": [{"text": system_prompt}]}

    body_bytes = json.dumps(body, ensure_ascii=False).encode("utf-8")
    send_fn = transport or _urllib_transport
    delays = () if transport is not None else (0.8, 1.6)

    status_code = 502
    data: dict[str, Any] = {}
    for attempt in range(len(delays) + 1):
        status_code, data = send_fn(url, headers, body_bytes)
        if status_code < 500 and status_code != 429:
            break
        if attempt < len(delays):
            time.sleep(delays[attempt])

    if status_code >= 500:
        msg = (data.get("error") or {}).get("message") or f"Upstream HTTP {status_code}"
        raise ProxyError(
            f"Dịch vụ AI tạm thời gián đoạn ({msg}). Bạn không bị trừ lượt miễn phí.",
            status_code=502,
            code="UPSTREAM_ERROR",
        )
    if status_code >= 400:
        msg = (data.get("error") or {}).get("message") or f"HTTP {status_code}"
        mapped_status = 502 if status_code in (401, 403, 429) else 400
        raise ProxyError(
            f"Yêu cầu AI bị từ chối ({msg}).",
            status_code=mapped_status,
            code="UPSTREAM_REJECTED",
        )

    candidates = data.get("candidates") or []
    text_out = ""
    if candidates and isinstance(candidates[0], dict):
        parts = ((candidates[0].get("content") or {}).get("parts")) or []
        if parts and isinstance(parts[0], dict):
            text_out = str(parts[0].get("text") or "").strip()

    if not text_out:
        raise ProxyError(
            "AI không trả về kết quả hợp lệ. Bạn không bị trừ lượt miễn phí.",
            status_code=502,
            code="EMPTY_MODEL_OUTPUT",
        )

    try:
        parsed_result = json.loads(text_out)
    except ValueError as exc:
        raise ProxyError(
            "Trợ lý AI trả về kết quả chưa đúng định dạng. Bạn không bị trừ lượt miễn phí.",
            status_code=502,
            code="INVALID_MODEL_JSON",
        ) from exc

    if not isinstance(parsed_result, dict):
        raise ProxyError(
            "Dữ liệu AI trả về không đúng cấu trúc đối tượng.",
            status_code=502,
            code="INVALID_MODEL_OBJECT",
        )
    return parsed_result


def execute_proxied_ai(
    db: Database,
    actor_key: str,
    api_key: str,
    model: str,
    daily_limit: int,
    payload: Any,
    day_utc: Optional[str] = None,
    transport: Optional[Callable[[str, dict[str, str], bytes], tuple[int, dict]]] = None,
) -> dict:
    user_prompt, system_prompt, response_schema = validate_ai_payload(payload)
    clean_model = normalize_model_name(model)
    clean_key = (api_key or "").strip()
    if not clean_key:
        raise ProxyError(
            "Tính năng Trợ lý AI hiện đang tạm bảo trì. Vui lòng thử lại sau nhé!",
            status_code=503,
            code="AI_UNCONFIGURED",
        )

    day = day_utc or datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
    limit = max(0, int(daily_limit))
    reserved, used = db.try_reserve_ai_quota(actor_key, day, limit)
    if not reserved:
        raise ProxyError(
            f"Bạn đã dùng hết {limit}/{limit} lượt AI miễn phí hôm nay. Quay lại vào ngày mai hoặc chờ gói nâng cấp sắp ra mắt nhé!",
            status_code=429,
            code="QUOTA_EXCEEDED",
        )

    try:
        result = call_gemini_upstream(
            api_key=clean_key,
            model=clean_model,
            user_prompt=user_prompt,
            system_prompt=system_prompt,
            response_schema=response_schema,
            transport=transport,
        )
    except ProxyError as exc:
        if exc.status_code >= 500:
            db.release_ai_quota(actor_key, day)
        raise
    except Exception:
        db.release_ai_quota(actor_key, day)
        raise

    return {
        "result": result,
        "quota": {
            "used": used,
            "limit": limit,
            "remaining": max(0, limit - used),
        },
    }


def _extract_json_dict(text: str) -> dict:
    raw = (text or "").strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw).strip()
    parsed = json.loads(raw)
    if not isinstance(parsed, dict):
        raise ValueError("Expected JSON object")
    return parsed


def _call_openai_compat_provider(
    url: str,
    api_key: str,
    model: str,
    user_prompt: str,
    system_prompt: str,
    response_schema: dict,
    extra_headers: Optional[dict[str, str]] = None,
    transport: Optional[Callable[[str, dict[str, str], bytes], tuple[int, dict]]] = None,
) -> dict:
    schema_hint = json.dumps(response_schema, ensure_ascii=False)
    sys_msg = (
        f"{system_prompt}\n\n"
        f"IMPORTANT: Respond ONLY with a valid JSON object strictly matching this JSON schema:\n{schema_hint}"
    ).strip()
    body_obj = {
        "model": model,
        "messages": [
            {"role": "system", "content": sys_msg},
            {"role": "user", "content": user_prompt},
        ],
        "response_format": {"type": "json_object"},
        "temperature": 0.2,
    }
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
    }
    if extra_headers:
        headers.update(extra_headers)
    send = transport or _urllib_transport
    status_code, data = send(url, headers, json.dumps(body_obj).encode("utf-8"))
    if status_code >= 400:
        raise ProxyError(f"HTTP {status_code}", status_code=status_code, code="UPSTREAM_HTTP_ERROR")
    choices = data.get("choices") or []
    content = ""
    if choices and isinstance(choices[0], dict):
        msg = choices[0].get("message") or {}
        content = str(msg.get("content") or "")
    try:
        return _extract_json_dict(content)
    except ValueError as exc:
        raise ProxyError("Invalid JSON from provider", status_code=502, code="INVALID_MODEL_JSON") from exc


def _call_cloudflare_workers_ai(
    account_id: str,
    api_token: str,
    model: str,
    user_prompt: str,
    system_prompt: str,
    response_schema: dict,
    transport: Optional[Callable[[str, dict[str, str], bytes], tuple[int, dict]]] = None,
) -> dict:
    safe_acc = urllib.parse.quote(account_id.strip(), safe="")
    url = f"https://api.cloudflare.com/client/v4/accounts/{safe_acc}/ai/run/{model}"
    schema_hint = json.dumps(response_schema, ensure_ascii=False)
    sys_msg = (
        f"{system_prompt}\n\n"
        f"IMPORTANT: Respond ONLY with a valid JSON object matching this schema:\n{schema_hint}"
    ).strip()
    body_obj = {
        "messages": [
            {"role": "system", "content": sys_msg},
            {"role": "user", "content": user_prompt},
        ],
        "max_tokens": 2048,
    }
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_token}",
    }
    send = transport or _urllib_transport
    status_code, data = send(url, headers, json.dumps(body_obj).encode("utf-8"))
    if status_code >= 400:
        raise ProxyError(f"HTTP {status_code}", status_code=status_code, code="UPSTREAM_HTTP_ERROR")
    res_obj = data.get("result") if isinstance(data, dict) else None
    text_out = ""
    if isinstance(res_obj, dict):
        text_out = str(res_obj.get("response") or "")
    elif isinstance(res_obj, str):
        text_out = res_obj
    try:
        return _extract_json_dict(text_out)
    except ValueError as exc:
        raise ProxyError("Invalid JSON from Cloudflare Workers AI", status_code=502, code="INVALID_MODEL_JSON") from exc


def execute_free_pool_ai(
    quota_store: QuotaStore,
    actor_key: str,
    pool_config: FreePoolConfig,
    daily_limit: int,
    payload: Any,
    day_key: Optional[str] = None,
    transport: Optional[Callable[[str, dict[str, str], bytes], tuple[int, dict]]] = None,
    circuit_breaker: Optional[ProviderCircuitBreaker] = None,
    admin_rpm_limiter: Optional[SlidingWindowRateLimiter] = None,
    total_budget_seconds: float = DEFAULT_TOTAL_BUDGET_SEC,
) -> dict:
    """Execute AI request across 3-tier Free Pool (Gemini -> Groq -> Cloudflare Workers AI -> OpenRouter)."""
    user_prompt, system_prompt, response_schema = validate_ai_payload(payload)
    if not pool_config.has_any_provider():
        raise ProxyError(
            "Hệ thống phân tích hiện đang tạm bảo trì. Vui lòng thử lại sau.",
            status_code=503,
            code="AI_UNCONFIGURED",
        )

    day = day_key or today_utc7()
    limit = max(0, int(daily_limit))
    reserved, used = quota_store.try_reserve(actor_key, day, limit)
    if not reserved:
        raise ProxyError(
            f"Bạn đã sử dụng hết {limit} lượt phân tích miễn phí hôm nay. Hạn mức sẽ làm mới vào ngày mai.",
            status_code=429,
            code="QUOTA_EXCEEDED",
        )

    attempts: list[tuple[str, str, Callable[[], dict]]] = []

    # Tier 0 (Admin-only dedicated AI key — never exposed or used for non-admin accounts)
    cb = circuit_breaker if circuit_breaker is not None else (_DEFAULT_CIRCUIT_BREAKER if transport is None else ProviderCircuitBreaker())
    rpm = admin_rpm_limiter if admin_rpm_limiter is not None else (_ADMIN_BURST_LIMITER if transport is None else SlidingWindowRateLimiter())
    if pool_config.use_admin_priority and pool_config.admin_ai_api_key.strip():
        if rpm.allow(actor_key):
            a_key = pool_config.admin_ai_api_key.strip()
            a_url = (pool_config.admin_ai_base_url or DEFAULT_ADMIN_AI_BASE_URL).strip()
            a_model = (pool_config.admin_ai_model or DEFAULT_ADMIN_AI_MODEL).strip()
            attempts.append((
                "admin_ai",
                a_model,
                lambda _u=a_url, _k=a_key, _m=a_model: _call_openai_compat_provider(
                    url=_u,
                    api_key=_k,
                    model=_m,
                    user_prompt=user_prompt,
                    system_prompt=system_prompt,
                    response_schema=response_schema,
                    transport=transport,
                ),
            ))
        else:
            logger.warning("Admin AI burst limit reached actor=%s; falling back to free pool", actor_key)

    # Tier 1: Gemini Free Tier
    if pool_config.gemini_api_key.strip():
        g_key = pool_config.gemini_api_key.strip()
        for gm in pool_config.gemini_models:
            clean_gm = normalize_model_name(gm)
            attempts.append((
                "gemini",
                clean_gm,
                lambda _m=clean_gm, _k=g_key: call_gemini_upstream(
                    api_key=_k,
                    model=_m,
                    user_prompt=user_prompt,
                    system_prompt=system_prompt,
                    response_schema=response_schema,
                    transport=transport,
                ),
            ))

    # Tier 2: Groq Free Tier (rotate models on 429 / error)
    if pool_config.groq_api_key.strip():
        groq_key = pool_config.groq_api_key.strip()
        for qm in pool_config.groq_models:
            clean_qm = qm.strip()
            if not clean_qm:
                continue
            attempts.append((
                "groq",
                clean_qm,
                lambda _m=clean_qm, _k=groq_key: _call_openai_compat_provider(
                    url="https://api.groq.com/openai/v1/chat/completions",
                    api_key=_k,
                    model=_m,
                    user_prompt=user_prompt,
                    system_prompt=system_prompt,
                    response_schema=response_schema,
                    transport=transport,
                ),
            ))

    # Tier 3: Cloudflare Workers AI Free Tier
    if pool_config.cf_account_id.strip() and pool_config.cf_ai_token.strip():
        cf_acc = pool_config.cf_account_id.strip()
        cf_tok = pool_config.cf_ai_token.strip()
        for cm in pool_config.cf_ai_models:
            clean_cm = cm.strip()
            if not clean_cm:
                continue
            attempts.append((
                "cloudflare_ai",
                clean_cm,
                lambda _m=clean_cm, _a=cf_acc, _t=cf_tok: _call_cloudflare_workers_ai(
                    account_id=_a,
                    api_token=_t,
                    model=_m,
                    user_prompt=user_prompt,
                    system_prompt=system_prompt,
                    response_schema=response_schema,
                    transport=transport,
                ),
            ))

    # Optional Tier 3b: OpenRouter Free
    if pool_config.openrouter_api_key.strip():
        or_key = pool_config.openrouter_api_key.strip()
        or_model = (pool_config.openrouter_model or DEFAULT_OPENROUTER_MODEL).strip()
        attempts.append((
            "openrouter",
            or_model,
            lambda _m=or_model, _k=or_key: _call_openai_compat_provider(
                url="https://openrouter.ai/api/v1/chat/completions",
                api_key=_k,
                model=_m,
                user_prompt=user_prompt,
                system_prompt=system_prompt,
                response_schema=response_schema,
                extra_headers={"X-Title": "VocabDaily"},
                transport=transport,
            ),
        ))

    req_started = time.monotonic()
    budget_sec = max(1.0, float(total_budget_seconds))
    for provider_name, model_name, fn in attempts:
        if (time.monotonic() - req_started) >= budget_sec:
            logger.warning("AI proxy total wall-clock budget exceeded (%.1fs)", budget_sec)
            break
        if cb.is_open(provider_name, model_name):
            logger.info("AI proxy circuit-open skip provider=%s model=%s", provider_name, model_name)
            continue
        t0 = time.monotonic()
        try:
            result = fn()
            cb.record_success(provider_name, model_name)
            elapsed_ms = int((time.monotonic() - t0) * 1000)
            logger.info("AI proxy ok provider=%s model=%s elapsed_ms=%d", provider_name, model_name, elapsed_ms)
            return {
                "result": result,
                "quota": {
                    "used": used,
                    "limit": limit,
                    "remaining": max(0, limit - used),
                },
            }
        except ProxyError as exc:
            elapsed_ms = int((time.monotonic() - t0) * 1000)
            is_rate_limit = exc.status_code == 429 or "429" in str(exc) or "rate limit" in str(exc).lower()
            tripped = cb.record_failure(provider_name, model_name, immediate_trip=is_rate_limit)
            logger.warning(
                "AI proxy failover provider=%s model=%s elapsed_ms=%d reason=%s circuit_tripped=%s",
                provider_name,
                model_name,
                elapsed_ms,
                exc.code,
                tripped,
            )
            continue
        except Exception as exc:
            elapsed_ms = int((time.monotonic() - t0) * 1000)
            tripped = cb.record_failure(provider_name, model_name)
            logger.warning(
                "AI proxy failover provider=%s model=%s elapsed_ms=%d reason=%s circuit_tripped=%s",
                provider_name,
                model_name,
                elapsed_ms,
                type(exc).__name__,
                tripped,
            )
            continue

    # All providers failed -> release quota reservation so user is NEVER charged!
    quota_store.release(actor_key, day)
    raise ProxyError(
        "Hệ thống phân tích đang quá tải. Vui lòng thử lại sau ít phút.",
        status_code=503,
        code="ALL_PROVIDERS_BUSY",
    )
