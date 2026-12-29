# Graph Report - to-do-app  (2026-12-25)

## Corpus Check
- 52 files · ~1,261,414 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .example 1)

## Summary
- 1021 nodes · 2568 edges · 53 communities (38 shown, 15 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 197 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `26aecd5e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- TestDatabase
- TestAiProxy
- server.py
- app.js
- playSfx
- build_vocab_courses.py
- loadQuestion
- PostgresDatabase
- finalizeQuestion
- TestServerApi
- escapeHtml
- 3. Hướng dẫn chi tiết từng công cụ
- continueToDailyGoal
- updateSyncIndicator
- services
- renderAccountHub
- VocabDaily Public Multi-User Web App — Design Document
- audio_fallback.js
- VocabDaily Bento Redesign & Feature Expansion — Design
- manifest.json
- pickWritingWords
- Hướng Dẫn Deploy VocabDaily Lên Render.com
- submitSupportTicket
- setThemePreference
- arena.js
- renderSfxIcon
- renderReviewModeButtons
- sw.js
- db.py
- MatchmakingManager
- arena.py
- courses.js
- .do_POST
- ai_proxy.py
- Database
- AppConfig
- steps
- TestFrontendContract
- test_courses.py
- sanitize_vocab_state
- SqliteQuotaStore
- Design Doc: Đấu Trường IELTS Reading Rank Solo (MVP Đợt 1)
- Review Focus
- speakText
- VocabDaily — Design System Master (`MASTER.md`)
- Page Override: IELTS Reading Solo Rank Arena (`/arena`)
- updateNotebookBulkBar
- openEditWordModal
- openAccountSideDrawer

## God Nodes (most connected - your core abstractions)
1. `playSfx()` - 76 edges
2. `Database` - 66 edges
3. `showToast()` - 52 edges
4. `PostgresDatabase` - 49 edges
5. `MatchmakingManager` - 27 edges
6. `VocabRequestHandler` - 27 edges
7. `execute_free_pool_ai()` - 24 edges
8. `loadQuestion()` - 23 edges
9. `toast()` - 23 edges
10. `escapeHtml()` - 22 edges

## Surprising Connections (you probably didn't know these)
- `Task 2: Password Auth, Session Cookies & Google ID Token Verification (`backend/auth.py`)` --references--> `Database`  [INFERRED]
  docs/superpowers/plans/2026-12-16-public-multiuser-vocabdaily.md → backend/db.py
- `Approved User-Facing Behavior` --references--> `callGeminiStructured()`  [INFERRED]
  docs/superpowers/specs/2026-12-16-public-multiuser-vocabdaily-design.md → static/app.js
- `Global Constraints` --references--> `importDeckJsonData()`  [INFERRED]
  docs/superpowers/plans/2026-12-16-bento-redesign.md → static/app.js
- `Task 6: Owner Legacy Data Backup & Public Deployment Bundle` --references--> `importDeckJsonData()`  [INFERRED]
  docs/superpowers/plans/2026-12-16-public-multiuser-vocabdaily.md → static/app.js
- `Task 3: Daily goal, daily log, 7-day dashboard (backend + UI)` --references--> `sanitize_vocab_state()`  [INFERRED]
  docs/superpowers/plans/2026-12-16-bento-redesign.md → backend/db.py

## Import Cycles
- None detected.

## Communities (53 total, 15 thin omitted)

### Community 1 - "TestAiProxy"
Cohesion: 0.07
Nodes (6): InMemoryQuotaStore, ProviderCircuitBreaker, SlidingWindowRateLimiter, TestAiProxy, net_fail(), fake_transport()

### Community 2 - "server.py"
Cohesion: 0.14
Nodes (14): AuthError, _default_google_token_fetcher(), hash_password(), hash_token(), issue_session(), verify_google_id_token(), verify_password(), _asset_version_hash() (+6 more)

### Community 3 - "app.js"
Cohesion: 0.04
Nodes (38): aiQuota, AUDIO_EXERCISE_TYPES, BASIC_ENGLISH_WORD_BANK, cachedSupportTickets, currentNotebookPageIds, dailyLog, DEFAULT_WORDS, EXERCISE_LABELS (+30 more)

### Community 4 - "playSfx"
Cohesion: 0.09
Nodes (55): Task 5: Multi-User Frontend — Guest/Account Sync, AI Settings (Quota + BYOK) & Notebook Edit/Export/Import (`vocab_quiz.html`), 1. Vị trí điều hướng & Kiến trúc Frontend, addAllScannedWords(), addManualWord(), addSingleScannedWord(), addStarterDeckToNotebook(), addWordToDeckIfNew(), aiCategorizeWords() (+47 more)

### Community 5 - "build_vocab_courses.py"
Cohesion: 0.08
Nodes (18): classify_group_type(), clean_md_inline(), detect_rank(), main(), parse_answer_table(), parse_markdown_file(), parse_question_group(), build_all() (+10 more)

### Community 6 - "loadQuestion"
Cohesion: 0.13
Nodes (34): backToDashboard(), buildChoiceOptions(), buildDistractorWords(), buildScrambleChunks(), buildSentenceChunks(), canUseChoiceMode(), clearInterruptedSession(), closeQuizShortcutPopover() (+26 more)

### Community 8 - "finalizeQuestion"
Cohesion: 0.14
Nodes (21): cancelExitQuiz(), checkCurrentAnswer(), finalizeQuestion(), focusHiddenInput(), giveUpCurrentQuestion(), gradeFlashcard(), handleGhostBackspace(), handleGhostCharInput() (+13 more)

### Community 10 - "escapeHtml"
Cohesion: 0.08
Nodes (38): computeAchievements(), computeDayStreak(), computeLongestDayStreak(), downloadHabitCalendarIcs(), escapeHtml(), formatDurationVi(), getHabitTimeSlot(), getIsoWeekKey() (+30 more)

### Community 11 - "3. Hướng dẫn chi tiết từng công cụ"
Cohesion: 0.10
Nodes (19): 1. Bản đồ tổng quan 7 công cụ, 2. Cơ chế hoạt động trên Antigravity App & Antigravity IDE, 3.1. Ponytail — Chế độ "Lazy Senior Dev" (Code ít nhất, giải quyết trọn vẹn), 3.2. Graphify — Bản đồ tri thức (Knowledge Graph) cho Codebase, 3.3. Addy Osmani Agent Skills — Bộ 26 Skill & 5 Subagent Chuẩn Production, 3.4. Superpowers — Phương pháp làm việc kỷ luật cho Agent, 3.5. UI/UX Pro Max — Kho dữ liệu & Engine tạo Design System Offline, 3.6. Impeccable — 24 Lệnh Tinh Chỉnh UI & Bộ Quét 63 Lỗi AI-Slop (+11 more)

### Community 13 - "updateSyncIndicator"
Cohesion: 0.14
Nodes (22): Global Constraints, Review Focus, Self-Review Notes, Task 1: Split frontend into static assets + Bento theme, Dark Mode, SVG icons, bottom nav, Task 2: Flashcard and Multiple-choice review modes, Task 3: Daily goal, daily log, 7-day dashboard (backend + UI), Task 4: Starter deck library, VocabDaily Bento Redesign Implementation Plan (+14 more)

### Community 14 - "services"
Cohesion: 0.14
Nodes (13): generateValue, key, sync, value, services, buildCommand, envVars, healthCheckPath (+5 more)

### Community 15 - "renderAccountHub"
Cohesion: 0.15
Nodes (16): closeAccountMenu(), closeAllModals(), confirmPasswordReset(), formatJoinedDate(), getProfileAvatarUrl(), handleAvatarFileChange(), openAccountHub(), openAuthModal() (+8 more)

### Community 16 - "VocabDaily Public Multi-User Web App — Design Document"
Cohesion: 0.15
Nodes (12): 1. Intent & Why, 2. Goals, Non-Goals, and Anti-Goals, 3. Constraints, 4. Approaches Considered, 5. Architecture & Decisions, 6. Left to the Builder, Anti-Goals (Failure even if it "works"), Approved User-Facing Behavior (+4 more)

### Community 17 - "audio_fallback.js"
Cohesion: 0.35
Nodes (11): clampRate(), extractPreferredAudioUrl(), lookupNativeAudioUrl(), normalizeAudioUrl(), pickBestEnglishVoice(), playAudioUrl(), scoreVoice(), setCacheEntry() (+3 more)

### Community 18 - "VocabDaily Bento Redesign & Feature Expansion — Design"
Cohesion: 0.18
Nodes (10): 1. Intent, 2. Goals / Non-goals / Anti-goals, 3. Constraints, 4. Approaches (user picked B), 5. Architecture, 6. Feature decisions, 7. Phases (each ends green: full test suite + manual smoke), 8. Testing (+2 more)

### Community 19 - "manifest.json"
Cohesion: 0.22
Nodes (8): background_color, display, icons, name, scope, short_name, start_url, theme_color

### Community 20 - "pickWritingWords"
Cohesion: 0.15
Nodes (19): clearWritingSelectedWords(), generateVietnamesePrompt(), getShortWritingMeaning(), getWritingConfig(), getWritingTopicPool(), isTargetWordUsedInText(), isWritingWordSelected(), loadMoreWritingPickerWords() (+11 more)

### Community 21 - "Hướng Dẫn Deploy VocabDaily Lên Render.com"
Cohesion: 0.29
Nodes (6): 1. Đẩy mã nguồn lên GitHub, 2. Deploy lên Render.com bằng Blueprint (`render.yaml`), 3. Truy cập trang Quản trị Hỗ trợ (`/admin/support`), 4. Chạy thử trên máy cá nhân & Khôi phục bộ từ riêng, 5. (Tùy chọn) Bật nút "Đăng nhập với Google", Hướng Dẫn Deploy VocabDaily Lên Render.com

### Community 22 - "submitSupportTicket"
Cohesion: 0.33
Nodes (7): loadSupportTickets(), openSupportCenter(), renderSupportTickets(), setSupportTab(), submitSupportTicket(), toggleSupportFaq(), toggleSupportForm()

### Community 23 - "setThemePreference"
Cohesion: 0.50
Nodes (5): applyTheme(), initTheme(), resolveTheme(), setThemePreference(), toggleTheme()

### Community 24 - "arena.js"
Cohesion: 0.05
Nodes (94): acceptChallengeInvite(), adjustPassageFont(), applyArenaTheme(), applyHighlight(), applyHighlightAndLink(), applyHighlightWithNote(), applyPassageFontSize(), applyRankAtmosphere() (+86 more)

### Community 25 - "renderSfxIcon"
Cohesion: 0.67
Nodes (3): renderSfxIcon(), setSfxVolume(), toggleSfx()

### Community 30 - "db.py"
Cohesion: 0.09
Nodes (7): AccountConflictError, DuplicateEmailError, merge_vocab_states(), export_legacy_deck(), TestDeploymentBundle, _guard_default_port_during_import(), TestStarterDecks

### Community 31 - "MatchmakingManager"
Cohesion: 0.13
Nodes (7): generate_stealth_bot(), LivePvpRoom, MatchmakingManager, QueueEntry, ReadyRoom, FakeClock, TestMatchmaking

### Community 32 - "arena.py"
Cohesion: 0.13
Nodes (18): admin_upsert_exam(), build_benchmark_ghost(), _build_detailed_rationale(), compute_match_outcome_and_rp(), compute_rank_tier(), _extract_question_meta_map(), _find_evidence_in_paragraphs(), get_exam_by_id() (+10 more)

### Community 33 - "courses.js"
Cohesion: 0.21
Nodes (29): applyProgressState(), clearTopics(), closeCourseDetail(), computeSelectedTotalWords(), esc(), evaluatePaceClient(), getCourse(), getPlan() (+21 more)

### Community 34 - ".do_POST"
Cohesion: 0.19
Nodes (7): estimate_match_band(), format_cookie(), parse_cookies(), sign_guest_token(), verify_guest_token(), _public_user(), VocabRequestHandler

### Community 35 - "ai_proxy.py"
Cohesion: 0.17
Nodes (13): _call_cloudflare_workers_ai(), call_gemini_upstream(), _call_openai_compat_provider(), execute_free_pool_ai(), execute_proxied_ai(), _extract_json_dict(), FreePoolConfig, normalize_model_name() (+5 more)

### Community 37 - "AppConfig"
Cohesion: 0.16
Nodes (5): open_database(), Task 4: Multi-User HTTP Server & Static File Allowlist (`server.py`), AppConfig, create_http_server(), VocabHTTPServer

### Community 38 - "steps"
Cohesion: 0.14
Nodes (13): RENDER_PUBLIC_URL, jobs, ping, name, on, schedule, workflow_dispatch, runs-on (+5 more)

### Community 40 - "test_courses.py"
Cohesion: 0.35
Nodes (6): _courses_dir(), evaluate_pace(), get_course_batch(), load_course_words(), load_courses_catalog(), TestVocabCourses

### Community 41 - "sanitize_vocab_state"
Cohesion: 0.35
Nodes (7): _clamp_int(), normalize_word_item(), normalize_writing_entry(), _sanitize_course_progress(), _sanitize_daily_goal(), _sanitize_daily_log(), sanitize_vocab_state()

### Community 44 - "Design Doc: Đấu Trường IELTS Reading Rank Solo (MVP Đợt 1)"
Cohesion: 0.22
Nodes (8): 2. Hệ thống 8 Bậc Rank, Yêu cầu Độ khó Bài đọc & Luật 20 Phút (Server-Side), 3. Kho đề MVP (12 đề Reading chuẩn hóa), 4. Schema Cơ sở dữ liệu (Hỗ trợ cả SQLite & PostgreSQL), 5. API Backend (`server.py`), 6. Trải nghiệm người chơi (3 màn hình trong `Đấu trường IELTS`), A. Ma trận độ khó bài đọc theo từng bậc Rank (8 bậc — Chuẩn 20 phút / 13 câu / trận), B. Luật Thời gian 20 Phút, So Kèo Đối Thủ (Async Ghost Duel) & Công thức RP, Design Doc: Đấu Trường IELTS Reading Rank Solo (MVP Đợt 1)

### Community 45 - "Review Focus"
Cohesion: 0.29
Nodes (6): Global Constraints, Review Focus, Task 1: SQLite Storage, Per-User State & Smart Merge (`backend/db.py`), Task 2: Password Auth, Session Cookies & Google ID Token Verification (`backend/auth.py`), Task 6: Owner Legacy Data Backup & Public Deployment Bundle, VocabDaily Public Multi-User Web App Implementation Plan

### Community 46 - "speakText"
Cohesion: 0.29
Nodes (7): flipFlashcard(), loadVoices(), pickMcqOption(), renderAccentToggle(), setAccentPreference(), speakCurrentWord(), speakText()

### Community 47 - "VocabDaily — Design System Master (`MASTER.md`)"
Cohesion: 0.33
Nodes (5): 1. Visual Identity & Layout Architecture, 2. Color Tokens (Light & Dark Mode), 3. Typography, 4. Accessibility & Craft Floor, VocabDaily — Design System Master (`MASTER.md`)

### Community 48 - "Page Override: IELTS Reading Solo Rank Arena (`/arena`)"
Cohesion: 0.40
Nodes (4): 1. Atmosphere & Surface System, 2. Primary Actions & Game Feedback, 3. 8-Tier Rank Emblem System (`static/rank_emblems.js`), Page Override: IELTS Reading Solo Rank Arena (`/arena`)

### Community 49 - "updateNotebookBulkBar"
Cohesion: 0.50
Nodes (4): clearNotebookSelection(), toggleNotebookWordSelect(), toggleSelectAllNotebookPage(), updateNotebookBulkBar()

## Knowledge Gaps
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Task 3: Daily goal, daily log, 7-day dashboard (backend + UI)` connect `updateSyncIndicator` to `sanitize_vocab_state`, `Database`, `db.py`?**
  _High betweenness centrality (0.260) - this node is a cross-community bridge._
- **Are the 11 inferred relationships involving `Database` (e.g. with `execute_proxied_ai()` and `SqliteQuotaStore`) actually correct?**
  _`Database` has 11 INFERRED edges - model-reasoned connections that need verification._
- **Should `TestDatabase` be split into smaller, more focused modules?**
  _Cohesion score 0.14619883040935672 - nodes in this community are weakly interconnected._
- **Why does `Database` connect `Database` to `TestDatabase`, `TestAiProxy`, `server.py`, `ai_proxy.py`, `AppConfig`, `sanitize_vocab_state`, `SqliteQuotaStore`, `._row_to_user`, `updateSyncIndicator`, `Review Focus`, `db.py`?**
  _High betweenness centrality (0.196) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `PostgresDatabase` (e.g. with `AccountConflictError` and `DuplicateEmailError`) actually correct?**
  _`PostgresDatabase` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `TestAiProxy` be split into smaller, more focused modules?**
  _Cohesion score 0.06890756302521009 - nodes in this community are weakly interconnected._
- **Why does `merge_vocab_states()` connect `db.py` to `TestDatabase`, `server.py`, `.do_POST`, `AppConfig`, `test_courses.py`, `sanitize_vocab_state`, `Review Focus`, `updateSyncIndicator`, `VocabDaily Bento Redesign & Feature Expansion — Design`?**
  _High betweenness centrality (0.098) - this node is a cross-community bridge._