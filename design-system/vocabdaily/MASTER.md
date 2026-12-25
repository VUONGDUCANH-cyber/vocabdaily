# VocabDaily — Design System Master (`MASTER.md`)

> **Source of Truth** for VocabDaily web application (`/`).
> Page-specific overrides live in `design-system/vocabdaily/pages/` (see `pages/arena.md` for `/arena`).
> Visual direction locked: **Hallmark Brutal (Mẫu 4 · Swiss Neo-Brutalist Bento)** with full Light & Dark mode parity.

## 1. Visual Identity & Layout Architecture
- **Shell:** Sticky framed top bar (`border-b-2 solid var(--color-border)`) + centered single-focus `max-w-6xl` container (`#appThreeColShell`).
- **Header:** Brand Mascot + Wordmark (left) | 3 Primary Tabs (`Học tập`, `Luyện tập`, `Sổ tay`) + distinct Black & Acid-Yellow `ĐẤU TRƯỜNG` portal link (`/arena`) (center) | Single Account/Settings dropdown (right).
- **Dashboard Structure:** Compact 4-card horizontal KPI strip (`#topKpiStrip`, auto-hidden in Focus Mode) above a 2-column Bento grid (`lg:col-span-7` Smart SRS Action Box + inline Topic Filter | `lg:col-span-5` 5-Level Mastery Chart `h-48` + 7-Day Activity Chart) fitting cleanly inside 1440×900 desktop viewport.
- **Border & Elevation Language:** Crisp `2px solid var(--color-border)` borders + tactile hard offset shadows (`4px 4px 0 #111111` light / `4px 4px 0 #000000` dark). No blurry drop shadows or card-inside-card clutter.

## 2. Color Tokens (Light & Dark Mode)

| Token | Light Mode | Dark Mode | Role |
|---|---|---|---|
| `--color-bg` | `#F8F7F2` | `#111113` | Warm paper / Obsidian page canvas |
| `--color-surface` | `#EFECE4` | `#18181B` | Secondary surface / subtle pills |
| `--color-card` | `#FFFFFF` | `#1F1F23` | Elevated bento card surface |
| `--color-fg` | `#18181B` | `#F4F4F5` | Body text (≥ 12:1 contrast) |
| `--color-fg-strong` | `#111111` | `#FFFFFF` | Headings & key metrics |
| `--color-muted-fg` | `#52525B` | `#A1A1AA` | Secondary captions & labels |
| `--color-border` | `#111111` | `#3F3F46` | Primary 2px ink border |
| `--color-primary` | `#E04F16` | `#F97316` | Primary CTA buttons (≥ 4.5:1) |
| `--color-secondary` | `#FACC15` | `#FACC15` | Acid-yellow active tabs & Arena portal accent |
| `--color-accent` | `#16A34A` | `#22C55E` | Correct quiz feedback ONLY |
| `--color-danger` | `#DC2626` | `#EF4444` | Incorrect quiz feedback & destructive actions ONLY |

## 3. Typography
- **Display / Headings:** `'Bricolage Grotesque', 'Plus Jakarta Sans', sans-serif` (weights 700, 800)
- **Body / UI:** `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif` (weights 400–800)
- **Numbers / Telemetry / Shortcuts:** `'JetBrains Mono', ui-monospace, monospace` (weights 500, 700)

## 4. Accessibility & Craft Floor
- Minimum body contrast `4.5:1`, large text & controls `3:1`.
- Visible `:focus-visible` outline (`2px solid var(--color-ring)`, `offset 2px`) on all interactive controls.
- `prefers-reduced-motion: reduce` disables non-essential motion.
- SVG icons only (inline sprite in `vocab_quiz.html`, zero external icon CDN).
- Never overwrite `Esc` shortcut during quiz sessions; Focus Mode uses `F` (when focus is outside inputs).
- Zero inline `<style>` or `<script>` in HTML templates; all dynamic strings escaped via `esc()`.
