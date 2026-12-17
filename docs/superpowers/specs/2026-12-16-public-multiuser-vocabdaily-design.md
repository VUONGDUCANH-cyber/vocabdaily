# VocabDaily Public Multi-User Web App — Design Document

**Date:** 2026-12-16
**Status:** Approved by user (accepted proposed design in conversation)

## 1. Intent & Why

Turn the single-user local **VocabDaily** app (`vocab_quiz.html` + `server.py`) into a public multi-user web application that anyone on the internet can visit via a shared URL to learn English vocabulary, manage their own personal vocabulary notebook, practice SRS ("Thời Điểm Vàng") quizzes, scan English passages with AI, and get AI translation grading—without leaking the owner's Gemini API key, running up uncontrolled AI costs, or overwriting other learners' data.

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Frictionless guest entry:** Any visitor opening the public URL can immediately learn with the 29-word starter deck (*The Future of Work*); guest progress stays isolated in their own browser (`localStorage`).
- **Multi-device account sync:** Visitors can sign in (via **Google Sign-In** when `GOOGLE_CLIENT_ID` is configured, plus built-in **Email + Password** accounts that work out of the box) to merge their local guest deck/history into their private cloud account and sync across desktop and mobile.
- **Protected AI with fair daily free quota + BYOK:** Hide the owner's `GEMINI_API_KEY` strictly on the server behind `/api/ai/generate`, grant each learner **15 free AI requests/day** (`DAILY_AI_LIMIT`, configurable via env), and provide an **AI Settings** modal where heavy learners can paste their own personal Gemini API key (stored only in their browser `localStorage`) for unlimited AI usage.
- **Complete self-service Notebook:** Add **Edit Word** (modify word, POS, IPA, meaning, example, topic, mastery) and **Export / Import JSON** backup in the Notebook tab.
- **Ready-to-publish deployment bundle:** Package a production-safe server (`0.0.0.0:$PORT`, strict static file allowlist, security headers), `.gitignore`, `.env.example`, `Dockerfile`, `render.yaml`, and a concise Vietnamese `DEPLOY.md` guide, while preserving the owner's existing 82-word deck as a private importable backup file outside public static serving.

### Non-Goals
- Paid subscription billing, payment gateways, or admin analytics dashboards.
- Real-time collaborative/shared decks or public leaderboards between users.
- Converting the frontend into a Node/React build pipeline (Node.js is not installed in the local workspace).

### Anti-Goals (Failure even if it "works")
- Exposing `GEMINI_API_KEY`, `.env`, `vocabdaily.db`, `server.py`, or the owner's private `taskly_server_data.json` over HTTP.
- Letting one visitor's quiz answers, word edits, or deletions overwrite another visitor's data.
- Blocking first-time visitors behind a mandatory login wall before they can try a quiz.
- Burning a user's daily free AI quota when an upstream Gemini request fails with a network/5xx error.

## 3. Constraints

- **Runtime environment:** Python 3.14 standard library (`http.server.ThreadingHTTPServer`, `sqlite3`, `urllib.request`, `hashlib`, `secrets`, `json`) on the backend and single-file Vanilla HTML/CSS/JS (`vocab_quiz.html`) on the frontend—zero mandatory `npm` or `pip` build step required to run locally or test with `python -m unittest`.
- **Gemini model rule:** Default server & BYOK model is `gemini-3.5-flash-lite` (overridable via `GEMINI_MODEL` env var, e.g. `gemini-4-hydrogen`); never use deprecated `gemini-2.5-*`, `gemini-2.0-*`, or `gemini-1.5-*` models. Pass API keys via the `x-goog-api-key` HTTP header, never in URL query strings.
- **Payload & abuse limits:** Max HTTP request body `512 KiB`; max AI prompt text `24,000` characters; max synced deck size `5,000` words and `50` writing history entries per user.

## 4. Approaches Considered

1. **Pure Static Site + Mandatory BYOK (GitHub Pages / Cloudflare Pages only)**
   - *Trade-off:* Free and zero backend maintenance, but no cross-device login sync without third-party BaaS setup, and first-time visitors cannot use AI Scanner/Writing until they leave the site to create and paste a Gemini API key.
2. **Python Stdlib Multi-User Web Server + SQLite (WAL) + Docker/Render Ready *(Picked)***
   - *Trade-off:* Builds directly on the existing Python + `vocab_quiz.html` architecture with zero external build dependencies, runs and tests locally right away, supports HttpOnly session auth (Email/Password + Google ID token verification), per-user SQLite state sync, server-side Gemini key protection with 15/day quota + optional browser BYOK, and deploys in one click via Docker / Render / Railway / Fly.io / VPS. Requires a persistent volume (or hosted persistent disk) to keep SQLite data across container rebuilds (mitigated further by 1-click JSON Export/Import in Notebook).
3. **Full Node.js / Next.js + Managed Postgres Rewrite**
   - *Trade-off:* Scales horizontally for large SaaS traffic, but requires installing Node toolchain, rewriting a working 2,895-line UI, and provisioning external database services—overkill for launching VocabDaily publicly now.

**Why Approach 2 was picked:** Matches the user's approved design (guest-first + optional login sync + 15/day server-sponsored AI + optional personal AI key + edit/export/import) while running natively on the existing Python environment with zero friction.

## 5. Architecture & Decisions

### Approved User-Facing Behavior
- **Guest mode by default:** Opening `/` serves `vocab_quiz.html`. Unauthenticated visitors store their deck, streak, and writing history in `localStorage` (`vocabdaily_mochi_deck_v2`, `vocabdaily_writing_history_v1`) and start with the 29-word starter deck. The legacy shared `/api/state` call is removed from `vocab_quiz.html`.
- **Account login & smart merge:** Clicking **"Đăng nhập"** in the top header opens an Auth Modal supporting:
  - **Google Sign-In** button (rendered automatically whenever `/api/config` returns a non-empty `googleClientId`, verifying the credential via `POST /api/auth/google`).
  - **Email & Password** tabs (*Đăng nhập* / *Tạo tài khoản*) via `POST /api/auth/login` and `POST /api/auth/register`.
  - On sign-in, the client merges local guest words with the account's cloud state (case-insensitive word match keeping higher `mastery`, latest `lastReviewedAt`/`nextReviewAt`, summed `reviewCount`/`wrongCount`; union of `writingHistory` by `id` newest-first up to 50) and saves the merged state via `PUT /api/vocab/state`.
- **AI Proxy, Daily Quota & Personal Key (BYOK):**
  - Header includes an **⚙️ AI** pill showing remaining free turns today (e.g. `✨ 15/15 AI`).
  - If the learner configured a personal Gemini API key in the AI Settings modal (`localStorage['vocabdaily_user_gemini_key']`), `callGeminiStructured` calls Gemini directly from the browser using `x-goog-api-key` and does not consume server quota.
  - Otherwise, `callGeminiStructured` posts `{ userPrompt, systemPrompt, responseSchema }` to `POST /api/ai/generate`. The server checks the caller's daily count (`user:<id>` if authenticated, else `guest:<anon_cookie_or_ip_hash>`), calls Gemini using server `GEMINI_API_KEY`, increments usage only on valid JSON response, and returns `{ result, quota: { used, limit, remaining } }`. When `used >= limit`, returns HTTP `429` and the frontend opens the AI Settings modal prompting the user to add a free personal Gemini key or wait until tomorrow.
- **Notebook Upgrades:**
  - Each word card in **Sổ tay** adds a **✏️ Sửa** button opening an Edit Word modal.
  - Notebook toolbar adds **📤 Xuất file** (downloads `vocabdaily-backup-YYYY-MM-DD.json`) and **📥 Nhập file** (validates JSON and merges or replaces deck).

### Builder Technical Calls
- **Static Allowlist:** Replace `SimpleHTTPRequestHandler` open directory serving with explicit route handling (`GET /` and `GET /vocab_quiz.html` serve `vocab_quiz.html`; `GET /healthz` returns `{"ok": true}`; all other non-API paths return `404`).
- **Owner Data Preservation:** Before locking down `/api/state`, extract `vocabDaily` from existing `taskly_server_data.json` (if present) into `owner_vocab_backup.json` (git-ignored) so the owner can import their 82 personal words into their own account in 1 click without exposing them to public users.
- **SQLite Storage:** Store database at `DATA_DIR/vocabdaily.db` (default `./data/vocabdaily.db`, configurable via `DATA_DIR` env var for cloud persistent disks) with `PRAGMA journal_mode=WAL`.
- **Session Security:** 256-bit random session token (`secrets.token_urlsafe(32)`), stored hashed (`SHA-256`) in SQLite `sessions` table with 30-day expiry, sent via `HttpOnly; SameSite=Lax` cookie (`Secure` automatically enabled behind HTTPS / `X-Forwarded-Proto: https`).

## 6. Left to the Builder
- Exact CSS polish of the Auth, AI Settings, and Edit Word modals (matching the existing Mochi rounded `Quicksand` + `#ffcb08` / `#58cc02` theme).
- Internal helper decomposition inside `backend/` modules as pinned in the implementation plan.
