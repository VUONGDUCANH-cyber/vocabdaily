# VocabDaily Bento Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split the frontend into static assets, apply a Bento light/dark theme with SVG icons and a bottom nav, and add Flashcard + Multiple-choice review modes, a synced daily-goal/7-day dashboard, and a starter deck library.

**Architecture:** `vocab_quiz.html` becomes a shell; styles go to `static/app.css` (CSS variables for light/dark), logic to `static/app.js`, starter words to `static/starter_decks.json`. `server.py` serves exactly those three extra paths. `backend/db.py` additionally persists `dailyGoal` and `dailyLog`.

**Tech Stack:** Python 3.14 stdlib + unittest, plain HTML/CSS/JS, Tailwind CDN (utilities only), Plus Jakarta Sans, inline Lucide SVG sprite.

**Spec:** `docs/superpowers/specs/2026-12-16-bento-redesign-design.md`

## Global Constraints

- No npm/build step; no new Python dependencies; all tests run with `python -m unittest discover -s tests -v` and must stay green after every task (currently 28 tests).
- Static allowlist is exactly `/`, `/vocab_quiz.html`, `/healthz`, `/static/app.css`, `/static/app.js`, `/static/starter_decks.json`; anything else (including `/static/`, `/static/x`, `/static/../server.py`) → `404`.
- Colors: primary `#4F46E5`, secondary `#818CF8`, accent `#16A34A`, light bg `#EEF2FF`, card `#FFFFFF`, text `#312E81`; font `Plus Jakarta Sans`; card radius 16–24px; text contrast ≥ 4.5:1 in both themes.
- No emoji used as UI icons; all icons are `<svg><use href="#i-…"/></svg>` from one inline sprite.
- Touch targets ≥ 44×44px on < 768px; `prefers-reduced-motion` respected; visible focus rings.
- `dailyGoal` default 15 (1–200); `dailyLog` keys `YYYY-MM-DD`, counters non-negative ints, keep latest 120 days.
- All existing contract assertions (no hardcoded API key, no `/api/state`, no inline string `onclick`, `importDeckJsonData` validation) keep passing against the combined HTML + `static/app.js` text.
- Theme key `vocabdaily_theme` and mode key `vocabdaily_review_mode` are device-only `localStorage`, never synced.

## Review Focus

1. **Path traversal / directory listing under `/static/`:** `/static/../server.py`, `%2e%2e`, `/static/`, `/static/app.js/x` return `404` (Task 1 test).
2. **Old state without `dailyGoal`/`dailyLog` or with hostile values** (bad date keys, negatives, huge counts, non-dict): loads with defaults, never raises (Task 3 db tests).
3. **Multiple-choice with < 4 words or duplicate meanings:** mode disabled / distractors never equal the correct answer and never repeat (Task 2 test on a pure `buildChoiceOptions` function).
4. **Starter deck added twice or overlapping the user's words:** no duplicates, count reported correctly (Task 4 test on `mergeStarterDeck`).
5. **Day rollover and timezone:** log key uses the learner's local date; streak counts consecutive local days (Task 3 test on `localDateKey`/`computeDayStreak`).

---

### Task 1: Split frontend into static assets + Bento theme, Dark Mode, SVG icons, bottom nav

**Files:**
- Create: `static/app.css`, `static/app.js`
- Modify: `vocab_quiz.html`, `server.py`
- Test: `tests/test_server_api.py`, `tests/test_frontend_contract.py`

**Interfaces:**
- Produces (HTML/JS): `html[data-theme]`, `toggleTheme(): void`, `applyTheme(theme: 'light'|'dark'): void`, `initTheme(): void`, bottom-nav `<nav id="bottomNav">` with the same `data-tab` values and `switchTab(tab)` as the top nav.
- Produces (server): `STATIC_FILES: dict[str, tuple[str, str]]` mapping URL path → (file path under `static_root`, content type).

- [ ] **Step 1: Write failing tests**
  - `test_server_api.py::test_static_assets_served_and_traversal_blocked`: `GET /static/app.css` → 200, `text/css`; `/static/app.js` → 200, `application/javascript`; both carry `X-Content-Type-Options: nosniff`; each of `/static/`, `/static/x`, `/static/../server.py`, `/static/%2e%2e/server.py`, `/static/app.js/x` → 404.
  - `test_frontend_contract.py`: add helper that concatenates `vocab_quiz.html` + `static/app.js` + `static/app.css` as `self.html` (all existing tests keep using it); new `test_theme_nav_and_icons`: asserts `data-theme`, `function toggleTheme(`, `vocabdaily_theme`, `id="bottomNav"`, `<symbol id="i-`, `Plus Jakarta Sans`, `prefers-reduced-motion`, and that the HTML shell contains no `<style>` block and no inline `<script>` with application code (only `<script src=…>` and the Tailwind CDN).
- [ ] **Step 2: Run** `python -m unittest discover -s tests -v` → Expected: new tests FAIL (404 / missing markers).
- [ ] **Step 3: Move code (no behaviour change):** extract the existing `<style>` block to `static/app.css` and the existing `<script>` block to `static/app.js` unchanged, link them from `vocab_quiz.html`; add `STATIC_FILES` + a `GET` branch in `server.py` using exact-match lookup only.
- [ ] **Step 4: Run full suite** → Expected: PASS (existing 28 + new).
- [ ] **Step 5: Apply theme:** replace hard-coded Mochi colors/classes with CSS-variable-based Bento classes (`.bento-card`, `.btn-primary`, `.btn-ghost`, nav, modals, inputs) in `app.css` with `:root[data-theme=light]`/`[data-theme=dark]` token sets; add the SVG sprite and replace every emoji icon in markup/JS templates; add the theme toggle button beside the sound button; add the bottom nav (shown `< 768px`, top tab labels hidden there); remove the two sidebars and re-home streak/total stats into dashboard cards.
- [ ] **Step 6: Run full suite** → Expected: PASS; then smoke the page via `python server.py` at 375px and 1280px in both themes (no console errors, every tab opens).

---

### Task 2: Flashcard and Multiple-choice review modes

**Files:**
- Modify: `vocab_quiz.html`, `static/app.js`, `static/app.css`
- Test: `tests/test_frontend_contract.py`, `tests/js/choices_test.mjs` is **not** used (no Node); logic is tested by extracting pure functions via a Python-side regex contract plus manual smoke.

**Interfaces:**
- Consumes: existing `finalizeQuestion(isCorrect, userAnswer)` flow, `sessionQueue`, `currentWordObj`.
- Produces in `static/app.js`:
  - `buildChoiceOptions(target: WordItem, pool: WordItem[], count = 4): {options: string[], correctIndex: number} | null` — returns `null` if fewer than `count` distinct words/meanings; distractors never equal the target word and never repeat.
  - `setReviewMode(mode: 'typing'|'flashcard'|'choice'): void`, `getReviewMode(): string` (stored in `vocabdaily_review_mode`).
  - `flipFlashcard(): void`, `gradeFlashcard(remembered: boolean): void`, `pickChoice(index: number): void`.
  - Shared `recordAnswer(isCorrect: boolean): void` extracted from `finalizeQuestion` (mastery ±1, SRS time, wrong → +5 min, streak, `bumpDailyLog(isCorrect)` hook defined in Task 3 as a no-op stub here).

- [ ] **Step 1: Write failing contract test** asserting `function buildChoiceOptions(`, `function setReviewMode(`, `function flipFlashcard(`, `function gradeFlashcard(`, `function pickChoice(`, `function recordAnswer(`, `id="reviewModeSelector"`, `id="flashcardScreen"`, `id="choiceScreen"`, and keyboard handling for keys `1`–`4`, `Space`, `ArrowLeft`/`ArrowRight` in the quiz keydown handler.
- [ ] **Step 2: Run** → Expected: FAIL (markers missing).
- [ ] **Step 3: Refactor** `finalizeQuestion` so typing mode calls `recordAnswer`; keep typing behaviour byte-for-byte equivalent.
- [ ] **Step 4: Implement** `buildChoiceOptions` (shuffle, dedupe by lowercase word and meaning), the two new screens, the mode selector on the Review dashboard (Choice button disabled with hint when pool < 4), feedback drawer reused for both modes, session result screen reused.
- [ ] **Step 5: Run full suite** → Expected: PASS. Manual smoke: run one session in each mode in both themes; confirm mastery/streak change and wrong words appear in the retry list.

---

### Task 3: Daily goal, daily log, 7-day dashboard (backend + UI)

**Files:**
- Modify: `backend/db.py`, `server.py`, `vocab_quiz.html`, `static/app.js`, `static/app.css`
- Test: `tests/test_db.py`, `tests/test_server_api.py`, `tests/test_frontend_contract.py`

**Interfaces:**
- Produces (db): `sanitize_vocab_state` output gains `dailyGoal: int`, `dailyLog: dict[str, {"reviewed": int, "correct": int}]`; `MAX_DAILY_LOG_DAYS = 120`; `merge_vocab_states` merges `dailyLog` by per-day `max` per counter, and keeps the cloud `dailyGoal` when present, else the local one. `user_states` gets `daily_goal INTEGER`, `daily_log_json TEXT` columns via `ALTER TABLE … ADD COLUMN` guarded by a `PRAGMA table_info` check (existing databases migrate in place).
- Produces (JS): `localDateKey(d = new Date()): string`, `bumpDailyLog(isCorrect: boolean): void`, `getLastNDays(n: number): {date, reviewed, correct}[]`, `computeDayStreak(log: object, todayKey: string): number`, `openGoalModal(): void`, `saveDailyGoal(n: number): void`, `renderDashboardCards(): void`. State sent by `syncStateToServer` and merged by `applyRemoteState` includes `dailyGoal`, `dailyLog`.

- [ ] **Step 1: Write failing db tests:** (a) `test_sanitize_daily_log_drops_bad_keys_and_values` — keys not `YYYY-MM-DD`, negative/non-int counters, `correct > reviewed` (clamped), non-dict input, more than 120 days (oldest dropped); `dailyGoal` out of 1–200 → default 15. (b) `test_old_state_without_daily_fields_loads_defaults`. (c) `test_merge_daily_log_per_day_max`. (d) `test_existing_database_migrates` — create a DB with the old `user_states` schema, open with `Database`, read/write state.
- [ ] **Step 2: Write failing server test:** `PUT /api/vocab/state` with `dailyGoal: 30` + `dailyLog` then `GET` returns them; `deck`-missing still `400`.
- [ ] **Step 3: Write failing contract test** for the JS function names above, `id="goalRing"`, `id="weekChart"`, `id="goalModal"`.
- [ ] **Step 4: Run** → Expected: FAIL.
- [ ] **Step 5: Implement** db/server changes; run `python -m unittest tests/test_db.py tests/test_server_api.py -v` → Expected: PASS.
- [ ] **Step 6: Implement UI:** `bumpDailyLog` called from `recordAnswer` (replaces the Task 2 stub); Bento cards: goal ring (SVG circle, shows `today/goal` as text), 7-day bar chart (plain SVG, each bar has value text and `aria-label`), day-streak, total/mastered words; goal edit modal.
- [ ] **Step 7: Run full suite** → Expected: PASS. Manual smoke: answer a few words, reload, confirm numbers persist (guest: localStorage; logged-in: server).

---

### Task 4: Starter deck library

**Files:**
- Create: `static/starter_decks.json`
- Modify: `vocab_quiz.html`, `static/app.js`, `static/app.css`, `server.py` (allowlist entry)
- Test: `tests/test_starter_decks.py`, `tests/test_frontend_contract.py`, `tests/test_server_api.py`

**Interfaces:**
- Produces JSON: `{"decks":[{"id":str,"title":str,"level":str,"description":str,"words":[{"word","pos","phonetic","meaning","example"}]}]}` with exactly 3 decks (`ielts-academic`, `workplace-communication`, `phrasal-verbs`), 28–32 words each.
- Produces JS: `loadStarterDecks(): Promise<Deck[]>`, `mergeStarterDeck(deck: Deck, currentDeck: WordItem[]): {added: WordItem[], skipped: number}` (pure; case-insensitive dedupe; new items get `mastery:1`, `topic: deck.title`), `addStarterDeckToNotebook(deckId: string): Promise<void>`, `renderStarterLibrary(): void`.

- [ ] **Step 1: Write failing tests:** `test_starter_decks.py` — file parses, exactly the 3 ids, 28–32 words each, every word has non-empty `word`/`pos`/`meaning`/`example`, no duplicate words (case-insensitive) within or across decks, `example` contains the word or a common inflection of its first token, no field longer than 400 chars. Server test: `GET /static/starter_decks.json` → 200 `application/json`. Contract test: `function mergeStarterDeck(`, `function addStarterDeckToNotebook(`, `id="starterLibrary"`.
- [ ] **Step 2: Run** → Expected: FAIL.
- [ ] **Step 3: Write the three decks** (Vietnamese meanings, IPA, one natural example sentence each; Phrasal Verbs deck uses `phr.v`), add the allowlist entry, implement the JS and the library section in the Chủ đề tab.
- [ ] **Step 4: Run full suite** → Expected: PASS. Manual smoke: add one deck twice (second time reports all skipped), add a deck while logged in and confirm it syncs after reload.

---

## Self-Review Notes
- Spec coverage: theme/dark/icons/bottom-nav (T1), flashcard + choice (T2), goal/log/7-day/streak + backend (T3), library (T4), static allowlist (T1, T4), tests per spec §8. No spec item left without a task.
- Interfaces checked: `recordAnswer` (T2) calls `bumpDailyLog` (T3, stub in T2); `STATIC_FILES` (T1) extended in T4; `applyRemoteState`/`syncStateToServer` extended in T3 only.
