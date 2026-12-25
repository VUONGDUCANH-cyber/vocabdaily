# Page Override: IELTS Reading Solo Rank Arena (`/arena`)

> Overrides `MASTER.md` exclusively for `arena.html` (`static/arena.css` + `static/rank_emblems.js`).
> Direction: **Dedicated Dark Esports Ranked Game UI** — visually distinct from the light Neo-Brutalist study app.

## 1. Atmosphere & Surface System
- **Canvas (`--arena-bg`):** `#080A0F` Carbon Obsidian with 44×44px subtle tactical grid + dynamic ambient glow tinted by current player rank (`--arena-rank-glow`).
- **Panels (`--arena-surface` / `--arena-surface-2`):** `#111520` / `#181E2E`, `1.5px solid #273046`.
- **Reading Passage Pane (In-Match):** Warm high-contrast academic paper `#FAF8F3` with ink `#1C1917` so 20-minute reading sessions remain comfortable and glare-free, while the Question HUD on the right stays tactical dark `#131826`.

## 2. Primary Actions & Game Feedback
- **Find Match CTA (`.btn-play-rank`):** Crimson `#FF3B5C → #E11D48`, `2px solid #FDA4AF`, `0 4px 0 #881337` tactile press, ambient crimson glow.
- **Gold / Telemetry (`--arena-gold`):** `#FACC15` for active filters, RP counters, and timer highlight.
- **Highlighter Colors (4-color passage marks):** Yellow `#FEF08A`, Green `#BBF7D0`, Blue `#BFDBFE`, Pink `#FBCFE8`.

## 3. 8-Tier Rank Emblem System (`static/rank_emblems.js`)
Tiers 1–6 include **III → II → I** sub-divisions (~2–5 wins per promotion):
1. `bronze` (`#D97706`) · 2. `silver` (`#CBD5E1`) · 3. `gold` (`#FACC15`) · 4. `platinum` (`#22D3EE`) · 5. `diamond` (`#60A5FA`) · 6. `master` (`#C084FC`) · 7. `grandmaster` (`#FB7185`, 2000+ RP) · 8. `immortal` (`#FF3B5C` + `#FACC15`, 2000+ RP & Top 100, animated halo float).
