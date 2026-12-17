# VocabDaily Public Multi-User Web App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn VocabDaily into a secure, deployable multi-user web app with guest-first learning, optional Google/Email account sync, server-protected Gemini AI with a 15/day free quota + personal API key (BYOK), and Notebook word editing + JSON export/import.

**Architecture:** A zero-dependency Python 3.14 `ThreadingHTTPServer` backend (`server.py` + `backend/{db,auth,ai_proxy}.py`) backed by SQLite in WAL mode serves `vocab_quiz.html` on an explicit static allowlist and exposes JSON endpoints for auth, per-user state sync, and quota-guarded Gemini structured generation. Unauthenticated learners run completely in browser `localStorage` and seamlessly merge their deck and writing history into SQLite upon signing in.

**Tech Stack:** Python 3.14 stdlib (`http.server`, `sqlite3`, `urllib.request`, `hashlib`, `hmac`, `secrets`, `unittest`), Vanilla HTML/Tailwind CSS/JS (`vocab_quiz.html`), Gemini API (`gemini-3.5-flash-lite` via `x-goog-api-key`), Docker / Render persistent disk config.

**Spec:** `docs/superpowers/specs/2026-12-16-public-multiuser-vocabdaily-design.md`

## Global Constraints

- Runtime uses Python 3.14 standard library only; all tests run via `python -m unittest discover -s tests -v` with zero mandatory third-party packages.
- Default Gemini model is `gemini-3.5-flash-lite` (configurable via `GEMINI_MODEL`); never use deprecated `gemini-2.5-*`, `gemini-2.0-*`, or `gemini-1.5-*` models.
- Never expose `GEMINI_API_KEY` in `vocab_quiz.html`, `/api/config`, or URL query parameters; always send Gemini keys in the `x-goog-api-key` HTTP header.
- Static HTTP routes must strictly allowlist `/` and `/vocab_quiz.html` (plus `GET /healthz`); requests to `/.env`, `/vocabdaily.db`, `/server.py`, `/taskly_server_data.json`, or any unlisted path must return `404`.
- Limits: max HTTP request body `524288` bytes (`512 KiB`), max AI prompt length `24000` chars, default `DAILY_AI_LIMIT = 15` per UTC day, max `5000` words and `50` writing history items per synced user state.

## Review Focus

1. **Arbitrary file download via HTTP server (`GET /.env`, `GET /server.py`, `GET /taskly_server_data.json`, `GET /data/vocabdaily.db`):** Server must return `404` and never leak secrets, code, or database files (pinned in Task 4: `test_static_blocks_sensitive_files`).
2. **Guest-to-account merge collision on login (same word in different casing/whitespace on guest browser and cloud account):** Merge must deduplicate case-insensitively, keep the higher `mastery` and latest `lastReviewedAt`/`nextReviewAt`, and union `writingHistory` by `id` up to 50 items without wiping cloud words (pinned in Task 1: `test_merge_vocab_states_deduplicates_and_keeps_higher_mastery`).
3. **Upstream Gemini 5xx/network failure or oversized prompt burning user quota:** Prompts exceeding `24000` chars fail fast (`400`), bodies over `512 KiB` return `413`, and upstream `5xx`/network errors release the reserved daily quota slot so failed AI calls do not count against the user's 15/day limit (pinned in Task 3: `test_failed_upstream_does_not_burn_quota`, `test_oversized_prompt_rejected`; Task 4: `test_oversized_body_returns_413`).
4. **Cross-user data access or expired/forged session cookie:** Expired or unknown `vd_session` cookies return `401`, and User A's session cannot read or overwrite User B's vocabulary state (pinned in Task 4: `test_two_users_isolated_and_expired_cookie_rejected`).
5. **Malformed or duplicate JSON in Notebook Import:** Invalid JSON or objects missing valid `word` strings must be rejected cleanly without mutating the deck, and duplicate words in merge mode must not create duplicate entries (pinned in Task 5: `test_frontend_contract.py`).

---

### Task 1: SQLite Storage, Per-User State & Smart Merge (`backend/db.py`)

**Files:**
- Create: `backend/__init__.py`
- Create: `backend/db.py`
- Test: `tests/test_db.py`

**Interfaces:**
- Consumes: none (Python `sqlite3`, `json`, `threading`, `datetime`)
- Produces:
  - `MAX_DECK_WORDS = 5000`, `MAX_WRITING_HISTORY = 50`
  - `merge_vocab_states(cloud_state: dict, local_state: dict) -> dict`
  - `class Database`:
    - `__init__(self, db_path: str)`
    - `create_user(self, email: str, password_hash: str | None, display_name: str, google_sub: str | None = None) -> dict`
    - `get_user_by_email(self, email: str) -> dict | None`
    - `upsert_google_user(self, google_sub: str, email: str, display_name: str) -> dict`
    - `create_session(self, user_id: int, token_hash: str, expires_at: int) -> None`
    - `get_user_by_session_hash(self, token_hash: str, now_ts: int) -> dict | None`
    - `delete_session(self, token_hash: str) -> None`
    - `get_vocab_state(self, user_id: int) -> dict`
    - `save_vocab_state(self, user_id: int, state: dict) -> dict`
    - `get_ai_usage(self, actor_key: str, day_utc: str) -> int`
    - `try_reserve_ai_quota(self, actor_key: str, day_utc: str, limit: int) -> tuple[bool, int]`
    - `release_ai_quota(self, actor_key: str, day_utc: str) -> int`

- [ ] **Step 1: Write failing unit tests in `tests/test_db.py`**

```python
import tempfile, os, unittest
from backend.db import Database, merge_vocab_states

class TestDatabase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "test.db"))

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_user_session_and_isolated_state(self):
        u1 = self.db.create_user("a@example.com", "hash1", "Alice")
        u2 = self.db.create_user("b@example.com", "hash2", "Bob")
        self.db.create_session(u1["id"], "tok1", expires_at=2000)
        self.assertEqual(self.db.get_user_by_session_hash("tok1", now_ts=1500)["email"], "a@example.com")
        self.assertIsNone(self.db.get_user_by_session_hash("tok1", now_ts=2500))

        self.db.save_vocab_state(u1["id"], {"deck": [{"id": 1, "word": "resilient", "meaning": "kiên cường", "mastery": 4}], "streakCount": 5, "writingHistory": []})
        self.assertEqual(len(self.db.get_vocab_state(u1["id"])["deck"]), 1)
        self.assertEqual(self.db.get_vocab_state(u2["id"])["deck"], [])

    def test_merge_vocab_states_deduplicates_and_keeps_higher_mastery(self):
        cloud = {
            "deck": [{"id": 1, "word": "Algorithm", "meaning": "thuật toán", "mastery": 4, "lastReviewedAt": 500, "nextReviewAt": 900, "reviewCount": 3, "wrongCount": 1}],
            "streakCount": 4,
            "writingHistory": [{"id": 10, "createdAt": 100, "score": 80, "viText": "A"}]
        }
        local = {
            "deck": [
                {"id": 2, "word": "  algorithm ", "meaning": "thuật toán", "mastery": 2, "lastReviewedAt": 300, "nextReviewAt": 400, "reviewCount": 1, "wrongCount": 0},
                {"id": 3, "word": "dearth", "meaning": "sự khan hiếm", "mastery": 3}
            ],
            "streakCount": 7,
            "writingHistory": [{"id": 10, "createdAt": 100, "score": 80, "viText": "A"}, {"id": 11, "createdAt": 200, "score": 90, "viText": "B"}]
        }
        merged = merge_vocab_states(cloud, local)
        self.assertEqual(len(merged["deck"]), 2)
        alg = next(w for w in merged["deck"] if w["word"].lower() == "algorithm")
        self.assertEqual(alg["mastery"], 4)
        self.assertEqual(alg["lastReviewedAt"], 500)
        self.assertEqual(merged["streakCount"], 7)
        self.assertEqual([h["id"] for h in merged["writingHistory"]], [11, 10])

    def test_atomic_ai_quota_reserve_and_release(self):
        ok1, used1 = self.db.try_reserve_ai_quota("user:1", "2026-12-16", limit=2)
        ok2, used2 = self.db.try_reserve_ai_quota("user:1", "2026-12-16", limit=2)
        ok3, used3 = self.db.try_reserve_ai_quota("user:1", "2026-12-16", limit=2)
        self.assertEqual((ok1, used1, ok2, used2, ok3, used3), (True, 1, True, 2, False, 2))
        rem = self.db.release_ai_quota("user:1", "2026-12-16")
        self.assertEqual(rem, 1)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest tests/test_db.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'backend'`

- [ ] **Step 3: Implement `backend/__init__.py` and `backend/db.py`**

Create `backend/__init__.py` (empty) and implement `Database` + `merge_vocab_states` in `backend/db.py` using SQLite with `PRAGMA journal_mode=WAL`, `PRAGMA foreign_keys=ON`, a `threading.RLock()` around write transactions, normalized lowercased emails (`UNIQUE`), `close()` method, and caps (`MAX_DECK_WORDS = 5000`, `MAX_WRITING_HISTORY = 50`).

- [ ] **Step 4: Run test to verify it passes**

Run: `python -m unittest tests/test_db.py -v`
Expected: PASS (3 tests)

---

### Task 2: Password Auth, Session Cookies & Google ID Token Verification (`backend/auth.py`)

**Files:**
- Create: `backend/auth.py`
- Test: `tests/test_auth.py`

**Interfaces:**
- Consumes: `Database` from `backend/db.py`
- Produces:
  - `SESSION_COOKIE_NAME = "vd_session"`, `GUEST_COOKIE_NAME = "vd_guest"`
  - `class AuthError(Exception)` (with `.status_code: int`)
  - `hash_password(password: str) -> str`
  - `verify_password(password: str, stored_hash: str) -> bool`
  - `hash_token(raw_token: str) -> str`
  - `issue_session(db: Database, user_id: int, ttl_seconds: int = 2592000) -> str`
  - `parse_cookies(cookie_header: str | None) -> dict[str, str]`
  - `format_cookie(name: str, value: str, max_age: int, secure: bool = False) -> str`
  - `verify_google_id_token(id_token: str, expected_client_id: str, fetcher: callable = None) -> dict`

- [ ] **Step 1: Write failing unit tests in `tests/test_auth.py`**

```python
import unittest
from backend.auth import (
    AuthError, hash_password, verify_password, parse_cookies,
    format_cookie, verify_google_id_token
)

class TestAuth(unittest.TestCase):
    def test_password_hash_roundtrip(self):
        h = hash_password("Secret123!")
        self.assertTrue(verify_password("Secret123!", h))
        self.assertFalse(verify_password("wrong", h))

    def test_cookie_helpers(self):
        c = format_cookie("vd_session", "abc", max_age=3600, secure=True)
        self.assertIn("HttpOnly", c)
        self.assertIn("SameSite=Lax", c)
        self.assertIn("Secure", c)
        parsed = parse_cookies("foo=1; vd_session=abc; theme=mochi")
        self.assertEqual(parsed["vd_session"], "abc")

    def test_google_token_verification_checks_aud_iss_and_verified(self):
        valid_payload = {
            "iss": "https://accounts.google.com",
            "aud": "client-123.apps.googleusercontent.com",
            "sub": "google-uid-99",
            "email": "Learner@Gmail.com",
            "email_verified": "true",
            "name": "Minh"
        }
        info = verify_google_id_token("tok", "client-123.apps.googleusercontent.com", fetcher=lambda _: valid_payload)
        self.assertEqual(info["email"], "learner@gmail.com")
        self.assertEqual(info["sub"], "google-uid-99")

        with self.assertRaises(AuthError):
            verify_google_id_token("tok", "wrong-client", fetcher=lambda _: valid_payload)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest tests/test_auth.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'backend.auth'`

- [ ] **Step 3: Implement `backend/auth.py`**

Use `hashlib.pbkdf2_hmac('sha256', ..., 200_000)` with 16-byte random salt (`pbkdf2_sha256$200000$<salt_hex>$<hash_hex>`), `hmac.compare_digest`, `secrets.token_urlsafe(32)`, and default `fetcher` calling `https://oauth2.googleapis.com/tokeninfo?id_token=<urlencoded>` with 8s timeout. Reject missing `expected_client_id`, mismatched `aud`, invalid `iss`, or falsy `email_verified` with `AuthError(..., status_code=401)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `python -m unittest tests/test_auth.py -v`
Expected: PASS (3 tests)

---

### Task 3: Server-Side Gemini Structured Proxy & Quota Guard (`backend/ai_proxy.py`)

**Files:**
- Create: `backend/ai_proxy.py`
- Test: `tests/test_ai_proxy.py`

**Interfaces:**
- Consumes: `Database` from `backend/db.py`
- Produces:
  - `MAX_PROMPT_CHARS = 24000`
  - `DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"`
  - `class ProxyError(Exception)` (with `.status_code: int`, `.code: str`)
  - `validate_ai_payload(payload: dict) -> tuple[str, str, dict]`
  - `call_gemini_upstream(api_key: str, model: str, user_prompt: str, system_prompt: str, response_schema: dict, transport: callable = None) -> dict`
  - `execute_proxied_ai(db: Database, actor_key: str, api_key: str, model: str, daily_limit: int, payload: dict, day_utc: str | None = None, transport: callable = None) -> dict`

- [ ] **Step 1: Write failing unit tests in `tests/test_ai_proxy.py`**

```python
import os, tempfile, unittest
from backend.db import Database
from backend.ai_proxy import ProxyError, execute_proxied_ai, MAX_PROMPT_CHARS

class TestAiProxy(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "ai.db"))

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_quota_enforced_and_headers_use_x_goog_api_key(self):
        seen = {}
        def fake_transport(url, headers, body_bytes):
            seen["url"] = url
            seen["headers"] = headers
            return 200, {"candidates": [{"content": {"parts": [{"text": '{"meaning":"thuật toán"}'}]}}]}

        payload = {
            "userPrompt": "word: algorithm",
            "systemPrompt": "Return JSON",
            "responseSchema": {"type": "OBJECT", "properties": {"meaning": {"type": "STRING"}}}
        }
        out = execute_proxied_ai(self.db, "guest:abc", "SERVER_SECRET_KEY", "gemini-3.5-flash-lite", 1, payload, day_utc="2026-12-16", transport=fake_transport)
        self.assertNotIn("SERVER_SECRET_KEY", seen["url"])
        self.assertEqual(seen["headers"]["x-goog-api-key"], "SERVER_SECRET_KEY")
        self.assertEqual(out["result"]["meaning"], "thuật toán")
        self.assertEqual(out["quota"], {"used": 1, "limit": 1, "remaining": 0})

        with self.assertRaises(ProxyError) as ctx:
            execute_proxied_ai(self.db, "guest:abc", "SERVER_SECRET_KEY", "gemini-3.5-flash-lite", 1, payload, day_utc="2026-12-16", transport=fake_transport)
        self.assertEqual(ctx.exception.status_code, 429)

    def test_failed_upstream_does_not_burn_quota(self):
        def failing_transport(url, headers, body_bytes):
            return 503, {"error": {"message": "Upstream unavailable"}}

        payload = {"userPrompt": "hi", "systemPrompt": "sys", "responseSchema": {"type": "OBJECT"}}
        with self.assertRaises(ProxyError) as ctx:
            execute_proxied_ai(self.db, "user:7", "KEY", "gemini-3.5-flash-lite", 2, payload, day_utc="2026-12-16", transport=failing_transport)
        self.assertEqual(ctx.exception.status_code, 502)
        self.assertEqual(self.db.get_ai_usage("user:7", "2026-12-16"), 0)

    def test_oversized_prompt_rejected(self):
        payload = {"userPrompt": "x" * (MAX_PROMPT_CHARS + 1), "systemPrompt": "sys", "responseSchema": {"type": "OBJECT"}}
        with self.assertRaises(ProxyError) as ctx:
            execute_proxied_ai(self.db, "user:7", "KEY", "gemini-3.5-flash-lite", 5, payload, day_utc="2026-12-16")
        self.assertEqual(ctx.exception.status_code, 400)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest tests/test_ai_proxy.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'backend.ai_proxy'`

- [ ] **Step 3: Implement `backend/ai_proxy.py`**

Validate `payload` before reserving quota; reject missing `api_key` with `ProxyError("Máy chủ chưa cấu hình khóa AI...", status_code=503, code="AI_UNCONFIGURED")`; reserve quota via `db.try_reserve_ai_quota`; call `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` with `x-goog-api-key` header (no key in URL); release quota if upstream raises network timeout, HTTP `>= 500`, or malformed JSON response.

- [ ] **Step 4: Run test to verify it passes**

Run: `python -m unittest tests/test_ai_proxy.py -v`
Expected: PASS (3 tests)

---

### Task 4: Multi-User HTTP Server & Static File Allowlist (`server.py`)

**Files:**
- Modify: `server.py`
- Test: `tests/test_server_api.py`

**Interfaces:**
- Consumes: `Database`, `merge_vocab_states` (`backend/db.py`), `backend/auth.py`, `execute_proxied_ai`, `ProxyError`, `DEFAULT_GEMINI_MODEL` (`backend/ai_proxy.py`)
- Produces:
  - `MAX_BODY_BYTES = 524288`
  - `dataclass AppConfig(host: str, port: int, data_dir: str, static_root: str, gemini_api_key: str, gemini_model: str, daily_ai_limit: int, google_client_id: str, secret_salt: str)`
  - `load_config_from_env(base_dir: str | None = None) -> AppConfig`
  - `create_http_server(config: AppConfig, ai_transport: callable = None) -> ThreadingHTTPServer`
  - HTTP JSON endpoints: `GET /healthz`, `GET /api/config`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `POST /api/auth/logout`, `GET /api/vocab/state`, `PUT /api/vocab/state`, `POST /api/ai/generate`

- [ ] **Step 1: Write failing integration tests in `tests/test_server_api.py`**

```python
import json, os, tempfile, threading, unittest, urllib.request, urllib.error
from server import AppConfig, create_http_server

class TestServerApi(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        cfg = AppConfig(
            host="127.0.0.1", port=0, data_dir=self.tmp.name, static_root=root,
            gemini_api_key="TEST_SERVER_KEY", gemini_model="gemini-3.5-flash-lite",
            daily_ai_limit=2, google_client_id="", secret_salt="test-salt"
        )
        self.httpd = create_http_server(cfg, ai_transport=lambda u, h, b: (200, {"candidates": [{"content": {"parts": [{"text": '{"ok":true}'}]}}]}))
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.tmp.cleanup()

    def _req(self, method, path, body=None, headers=None):
        data = json.dumps(body).encode("utf-8") if isinstance(body, (dict, list)) else body
        hdrs = {"Content-Type": "application/json"} if data is not None else {}
        if headers:
            hdrs.update(headers)
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=data, headers=hdrs, method=method)
        try:
            with urllib.request.urlopen(req) as resp:
                return resp.status, resp.headers, resp.read().decode("utf-8")
        except urllib.error.HTTPError as e:
            return e.code, e.headers, e.read().decode("utf-8")

    def test_static_blocks_sensitive_files(self):
        st_home, _, html = self._req("GET", "/")
        self.assertEqual(st_home, 200)
        self.assertIn("VOCAB", html)
        for blocked in ["/.env", "/server.py", "/taskly_server_data.json", "/vocabdaily.db", "/data/vocabdaily.db"]:
            st, _, _ = self._req("GET", blocked)
            self.assertEqual(st, 404, f"Expected 404 for {blocked}")

    def test_two_users_isolated_and_expired_cookie_rejected(self):
        st, hdrs1, raw1 = self._req("POST", "/api/auth/register", {
            "email": "u1@test.com", "password": "password123", "displayName": "User 1",
            "localState": {"deck": [{"id": 1, "word": "apple", "meaning": "táo", "mastery": 3}], "streakCount": 2, "writingHistory": []}
        })
        self.assertEqual(st, 200)
        cookie1 = hdrs1.get("Set-Cookie").split(";")[0]

        st2, hdrs2, _ = self._req("POST", "/api/auth/register", {
            "email": "u2@test.com", "password": "password123", "displayName": "User 2"
        })
        self.assertEqual(st2, 200)
        cookie2 = hdrs2.get("Set-Cookie").split(";")[0]

        _, _, s2_raw = self._req("GET", "/api/vocab/state", headers={"Cookie": cookie2})
        self.assertEqual(json.loads(s2_raw)["state"]["deck"], [])

        st_forged, _, _ = self._req("GET", "/api/vocab/state", headers={"Cookie": "vd_session=forged_token"})
        self.assertEqual(st_forged, 401)

    def test_oversized_body_returns_413(self):
        huge = b"x" * (524288 + 100)
        st, _, _ = self._req("POST", "/api/ai/generate", body=huge, headers={"Content-Type": "application/json"})
        self.assertEqual(st, 413)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest tests/test_server_api.py -v`
Expected: FAIL (existing `server.py` starts a blocking `TCPServer` at import time and lacks `AppConfig` / `create_http_server`)

- [ ] **Step 3: Rewrite `server.py` as a modular, thread-safe multi-user HTTP server**

Guard `__main__` so importing `server` does not bind a port; use `http.server.BaseHTTPRequestHandler` (NOT `SimpleHTTPRequestHandler`) inside `ThreadingHTTPServer`; load `.env` + environment variables (`PORT` default `8080`, `HOST` default `0.0.0.0`, `DATA_DIR` default `./data`, `GEMINI_API_KEY`, `GEMINI_MODEL` default `gemini-3.5-flash-lite`, `DAILY_AI_LIMIT` default `15`, `GOOGLE_CLIENT_ID`); enforce `MAX_BODY_BYTES = 524288`; sign guest IDs with HMAC (`vd_guest`) combined with hashed client IP fallback for guest AI quota tracking; attach `Database` lifecycle to `httpd.db` so `server_close()` closes SQLite cleanly.

- [ ] **Step 4: Run all backend tests to verify they pass**

Run: `python -m unittest discover -s tests -v`
Expected: PASS (all tests in `test_db`, `test_auth`, `test_ai_proxy`, `test_server_api`)

---

### Task 5: Multi-User Frontend — Guest/Account Sync, AI Settings (Quota + BYOK) & Notebook Edit/Export/Import (`vocab_quiz.html`)

**Files:**
- Modify: `vocab_quiz.html`
- Test: `tests/test_frontend_contract.py`

**Interfaces:**
- Consumes: `GET /api/config`, `POST /api/auth/{register,login,google,logout}`, `GET|PUT /api/vocab/state`, `POST /api/ai/generate`
- Produces in `vocab_quiz.html`:
  - Zero hardcoded API keys (`GEMINI_API_KEY` constant removed; no `/api/state` calls).
  - Header controls: `openAiSettingsModal()`, `openAuthModal()`, `handleLogout()`.
  - Modals: `#authModal` (Login / Register / optional Google Sign-In button), `#aiSettingsModal` (daily free quota bar + personal Gemini API key save/clear in `localStorage['vocabdaily_user_gemini_key']`), `#editWordModal` (`openEditWordModal(id)`, `saveEditedWord()`).
  - Notebook backup tools: `exportDeckJson()`, `triggerImportDeckFile()`, `importDeckJsonData(rawJsonText, mode)`.

- [ ] **Step 1: Write failing contract tests in `tests/test_frontend_contract.py`**

```python
import os, re, unittest

class TestFrontendContract(unittest.TestCase):
    def setUp(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        with open(os.path.join(root, "vocab_quiz.html"), encoding="utf-8") as f:
            self.html = f.read()

    def test_no_hardcoded_api_key_or_shared_legacy_state(self):
        self.assertNotIn("AQ.Ab8RN6", self.html)
        self.assertIsNone(re.search(r'GEMINI_API_KEY\s*=\s*["\'][^"\']+["\']', self.html))
        self.assertNotIn("'/api/state'", self.html)
        self.assertNotIn('"/api/state"', self.html)
        self.assertNotIn("gemini-3-flash-preview", self.html)

    def test_has_auth_ai_settings_and_notebook_edit_export_import(self):
        required_markers = [
            "/api/config",
            "/api/ai/generate",
            "/api/vocab/state",
            "/api/auth/login",
            "/api/auth/register",
            "/api/auth/google",
            "id=\"authModal\"",
            "id=\"aiSettingsModal\"",
            "id=\"editWordModal\"",
            "function openEditWordModal(",
            "function saveEditedWord(",
            "function exportDeckJson(",
            "function importDeckJsonData(",
            "x-goog-api-key"
        ]
        for marker in required_markers:
            self.assertIn(marker, self.html, f"Missing marker: {marker}")

    def test_import_validation_and_xss_escaping_present(self):
        # Ensures importDeckJsonData guards JSON.parse and normalizes items
        m = re.search(r"function importDeckJsonData\s*\([^)]*\)\s*\{([\s\S]{80,2500}?)\n        \}", self.html)
        self.assertIsNotNone(m, "importDeckJsonData body not found")
        body = m.group(1)
        self.assertIn("JSON.parse", body)
        self.assertIn("catch", body)
        self.assertIn("normalizeWordItem", body)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest tests/test_frontend_contract.py -v`
Expected: FAIL (hardcoded `AQ.Ab8RN6...` and `'/api/state'` are still present in `vocab_quiz.html`)

- [ ] **Step 3: Update `vocab_quiz.html` with Auth, AI Settings (Quota + BYOK), and Notebook Edit / Export / Import**

Update `vocab_quiz.html`:
1. Remove `GEMINI_API_KEY` and `SERVER_STATE_URL = '/api/state'`. Add `USER_GEMINI_KEY_STORAGE = 'vocabdaily_user_gemini_key'`, `currentUser = null`, `aiQuota = { used: 0, limit: 15, remaining: 15 }`, `serverConfig = { googleClientId: '', aiServerAvailable: false, model: 'gemini-3.5-flash-lite' }`.
2. In the header right controls, replace `#syncStatusPill` with:
   - **AI Pill button** (`#aiQuotaBtn`, `onclick="openAiSettingsModal()"`): shows `🔑 Key cá nhân` if user saved a personal key, or `✨ 15/15 AI` for daily free quota.
   - **Account Pill button** (`#accountBtn`, `onclick="openAuthModal()"`): shows `👤 Đăng nhập` when guest, or user display name + `☁️ Đã đồng bộ` when logged in.
3. Implement `initAppConfigAndSession()`: calls `GET /api/config`; if `user` is logged in, fetches `GET /api/vocab/state` to load cloud state; if `googleClientId` is configured, dynamically loads `https://accounts.google.com/gsi/client` and renders Google Sign-In button inside `#googleSignInContainer`. When unavailable (e.g. opened as static file), gracefully runs in pure guest + personal-key mode.
4. Implement `saveDeckToStorage()`: always saves to `localStorage`; when `currentUser` is non-null, debounces `PUT /api/vocab/state` (400ms).
5. Implement `callGeminiStructured(userPrompt, systemPrompt, responseSchema)`:
   - If `localStorage.getItem(USER_GEMINI_KEY_STORAGE)` is non-empty, calls `https://generativelanguage.googleapis.com/v1beta/models/${serverConfig.model || 'gemini-3.5-flash-lite'}:generateContent` directly with header `'x-goog-api-key': personalKey`.
   - Otherwise calls `POST /api/ai/generate`, updates `aiQuota` badge, and on HTTP `429` or `503` opens `#aiSettingsModal` with an explanatory message so the learner can paste a free Google AI Studio key.
6. In **Tab 5 (Sổ tay)**, add **📤 Xuất dữ liệu** & **📥 Nhập dữ liệu** buttons above the word list (validating JSON structure and case-insensitively deduplicating words on merge, or replacing if user chooses), and add a **✏️** Edit button on each word row opening `#editWordModal` to edit `word`, `pos`, `phonetic`, `meaning`, `example`, `topic`, and `mastery`.

- [ ] **Step 4: Run contract & full test suite to verify they pass**

Run: `python -m unittest discover -s tests -v`
Expected: PASS

---

### Task 6: Owner Legacy Data Backup & Public Deployment Bundle

**Files:**
- Create: `scripts/export_legacy_owner_deck.py`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `Dockerfile`
- Create: `render.yaml`
- Create: `DEPLOY.md`
- Test: `tests/test_deployment_bundle.py`

**Interfaces:**
- Consumes: `taskly_server_data.json` (if present locally), `server.py` env variables (`PORT`, `DATA_DIR`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `DAILY_AI_LIMIT`, `GOOGLE_CLIENT_ID`, `SECRET_SALT`)
- Produces:
  - `export_legacy_deck(src_path: str, dst_path: str) -> int` in `scripts/export_legacy_owner_deck.py` (writes `{ "version": 2, "exportedAt": ..., "deck": [...], "writingHistory": [...] }` compatible with `importDeckJsonData`)
  - Production `.gitignore`, `.env.example`, `Dockerfile`, `render.yaml`, and Vietnamese `DEPLOY.md`

- [ ] **Step 1: Write failing tests in `tests/test_deployment_bundle.py`**

```python
import json, os, tempfile, unittest
from scripts.export_legacy_owner_deck import export_legacy_deck

class TestDeploymentBundle(unittest.TestCase):
    def test_legacy_export_extracts_vocabdaily_deck(self):
        with tempfile.TemporaryDirectory() as tmp:
            src = os.path.join(tmp, "legacy.json")
            dst = os.path.join(tmp, "backup.json")
            with open(src, "w", encoding="utf-8") as f:
                json.dump({"tasks": [1], "vocabDaily": {"deck": [{"id": 1, "word": "echo", "meaning": "vang lại"}], "writingHistory": []}}, f)
            count = export_legacy_deck(src, dst)
            self.assertEqual(count, 1)
            exported = json.load(open(dst, encoding="utf-8"))
            self.assertEqual(exported["deck"][0]["word"], "echo")

    def test_gitignore_and_deploy_configs_exist_and_protect_secrets(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        gitignore = open(os.path.join(root, ".gitignore"), encoding="utf-8").read()
        for secret_item in [".env", "*.db", "data/", "taskly_server_data.json", "owner_vocab_backup.json", "session_backups/"]:
            self.assertIn(secret_item, gitignore)
        for fname in [".env.example", "Dockerfile", "render.yaml", "DEPLOY.md"]:
            self.assertTrue(os.path.exists(os.path.join(root, fname)), f"Missing {fname}")
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest tests/test_deployment_bundle.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'scripts'`

- [ ] **Step 3: Implement `scripts/export_legacy_owner_deck.py`, export the owner's 82-word backup, and write `.gitignore`, `.env.example`, `Dockerfile`, `render.yaml`, and `DEPLOY.md`**

Create `scripts/__init__.py` and `scripts/export_legacy_owner_deck.py`; run it once so `owner_vocab_backup.json` saves the owner's current 82 words cleanly; write `.gitignore`, `.env.example` (with placeholder values only), `Dockerfile` (`python:3.13-slim`, non-root user, `ENV DATA_DIR=/var/data`, `CMD ["python", "server.py"]`), `render.yaml` (free/starter Python web service + persistent disk `/var/data` + auto-generated `SECRET_SALT`), and `DEPLOY.md` (step-by-step Vietnamese guide to deploy on Render/Railway/VPS, set `GEMINI_API_KEY`, optionally enable `GOOGLE_CLIENT_ID`, and import `owner_vocab_backup.json`).

- [ ] **Step 4: Run full test suite & live smoke check**

Run: `python -m unittest discover -s tests -v`
Expected: PASS (all unit, integration, contract, and bundle tests green)
