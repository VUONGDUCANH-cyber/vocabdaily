# VocabDaily Bento Redesign & Feature Expansion — Design

**Date:** 2026-12-16
**Status:** Pending user approval
**Builds on:** `2026-12-16-public-multiuser-vocabdaily-design.md`

## 1. Intent
Replace the yellow/orange "Mochi" look with a calm **Bento Box SaaS** theme and add five features that make daily study easier on desktop and phone: Dark Mode, Flashcard mode, Multiple-choice mode, a Bento stats dashboard (7-day chart + daily goal), and a starter deck library. Target users: public learners (students, IELTS/TOEIC, office workers) who study 15–60 min/day, often on a phone and often at night.

## 2. Goals / Non-goals / Anti-goals
**Goals**
- Consistent Bento theme (modular rounded cards, soft shadow, indigo + green) in light and dark.
- Phone-friendly: bottom navigation, 44×44px touch targets.
- Three review modes sharing one SRS engine; dashboard that motivates a daily habit; one-click starter decks.

**Non-goals**
- No build step / npm; no new backend dependencies; no payments, leaderboards or social features.
- No change to auth, AI proxy, quota or deployment behaviour.

**Anti-goals**
- Breaking existing features (typing quiz, AI scan, writing grading, notebook edit/import/export).
- Losing user data: old saved state without the new fields must load unchanged.
- Exposing any file other than the three new static assets.

## 3. Constraints
- Python stdlib backend, plain HTML/CSS/JS frontend, Tailwind CDN stays for utilities.
- Theme colors (from ui-ux-pro-max "Language Learning App"): primary `#4F46E5`, secondary `#818CF8`, accent/progress `#16A34A`, light bg `#EEF2FF` / card `#FFFFFF` / text `#312E81`; dark values chosen by builder with text contrast ≥ 4.5:1. Font: Plus Jakarta Sans. Card radius 16–24px.
- Icons: inline SVG sprite (Lucide paths) inside the HTML; **no emoji as UI icons**. No icon CDN.
- Respect `prefers-reduced-motion`; visible focus rings; all interactive controls are `<button>`/`<a>`.

## 4. Approaches (user picked B)
A. Edit in place (single 3,650-line file) — rejected: keeps growing, hard to maintain.
**B. Split into static assets, no build — chosen.**
C. Full rewrite — rejected: highest risk to working features.

## 5. Architecture
- `vocab_quiz.html`: page shell + SVG sprite + modal/markup only.
- `static/app.css`: CSS variables for light/dark tokens, Bento card/button/nav classes.
- `static/app.js`: all existing app logic, moved verbatim first, then extended.
- `static/starter_decks.json`: 3 decks × ~30 words (IELTS Academic, Giao tiếp công sở, Phrasal Verbs) with `word,pos,phonetic,meaning,example`.
- `server.py`: static allowlist becomes exactly `/`, `/vocab_quiz.html`, `/static/app.css`, `/static/app.js`, `/static/starter_decks.json` (correct Content-Type, `nosniff`); everything else 404, no directory traversal.

## 6. Feature decisions
**Dark Mode:** `data-theme="light|dark"` on `<html>`; default follows `prefers-color-scheme`; toggle button next to sound button; choice stored in `localStorage['vocabdaily_theme']` (device-only, not synced).

**Layout (Bento):** Desktop: dashboard grid (4 cols → 2 → 1): large "Học ngay" card, goal ring card, streak card, 7-day chart card, level-distribution card, quick actions. Top nav keeps 5 tabs with SVG icons; on screens < 768px the nav becomes a fixed bottom bar (5 items). Right/left sidebars are removed; their content (streak, totals, shortcuts) moves into Bento cards.

**Review modes** (selector on the Review dashboard, remembered per device):
- *Gõ chữ* (existing, level-driven) — default.
- *Flashcard:* front = word + audio, tap/Space flips to meaning/IPA/example; buttons "Quên" / "Nhớ" (keys ←/→ or 1/2). "Nhớ" counts as correct, "Quên" as wrong.
- *Trắc nghiệm:* shows meaning, 4 options (1 correct word + 3 distractors from other deck words, shuffled; keys 1–4). Requires ≥ 4 words in the pool, otherwise the mode button is disabled with a hint.
- All modes call the same finalize logic: mastery ±1, `nextReviewAt` from the SRS table, wrong words return in 5 min, streak updates, and one `dailyLog` increment.

**Daily stats:** new synced state fields `dailyGoal` (int, default 15, range 1–200) and `dailyLog` (`{"YYYY-MM-DD": {"reviewed":int,"correct":int}}`, local date of the learner, keep the latest 120 days). Dashboard shows today's progress ring vs goal, 7-day bar chart (reviewed per day, correct shown as the filled part), and current day-streak (consecutive days with ≥ 1 review). Goal editable in a small modal. Chart has text labels/values (not color alone).

**Backend change:** `sanitize_vocab_state` validates and persists `dailyGoal` and `dailyLog` (bad keys/values dropped, caps applied); `merge_vocab_states` takes per-day `max` of each counter and the cloud/local larger `dailyGoal` only if the cloud has none (cloud wins otherwise); `PUT /api/vocab/state` still requires `deck`. States without these fields keep working (defaults).

**Starter library:** new "Thư viện" section inside the Chủ đề tab: deck cards (title, word count, level tag, "Thêm vào sổ tay"). Adding merges with existing deck case-insensitively, new words get mastery 1 and topic = deck name, then toast shows how many were added/skipped.

## 7. Phases (each ends green: full test suite + manual smoke)
1. Split files + allowlist + Bento theme + Dark Mode + SVG icons + bottom nav (no behaviour change).
2. Flashcard and Multiple-choice modes + mode selector.
3. `dailyLog`/`dailyGoal` backend + dashboard cards + goal modal.
4. Starter decks JSON + library UI.

## 8. Testing
- Update `test_frontend_contract.py` to read `vocab_quiz.html` + `static/app.js` together; keep every existing assertion (no hardcoded key, no `/api/state`, no inline string `onclick` XSS pattern, import validation).
- New server tests: three static files served with right Content-Type; `/static/../server.py`, `/static/x`, `/static/` → 404.
- New db tests: `dailyLog` sanitize (bad dates, negatives, >120 days), merge per-day max, old state without fields.
- Contract tests: theme toggle + `data-theme`, mode selector, `starter_decks.json` has 3 decks with valid items (non-empty word/meaning, no duplicates).
- Manual smoke in browser at 375px and 1280px in light and dark.

## 9. Left to the builder
Dark palette values, exact Bento grid spans, SVG icon choices, chart drawing (plain SVG/CSS, no chart library), wording of new Vietnamese UI text, the ~90 starter words themselves.
