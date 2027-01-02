/**
 * VocabDaily — IELTS Reading Solo Rank Arena (36 Standardized Exams, 8 Rank Tiers incl. Top-100 Immortal)
 * Esports Ranked Client Edition (Liên Quân × Valorant Tactical HUD).
 * Zero inline scripts; all dynamic text escaped via esc().
 */
(function () {
    'use strict';

    const DEFAULT_DOC_TITLE = document.title || 'IELTS Reading Arena | VocabDaily';
    const THEME_KEY = 'vocabdaily_arena_theme';
    const DECK_STORAGE_KEY = 'vocabdaily_mochi_deck_v2';

    function resolveArenaTheme(pref) {
        if (pref === 'system') {
            return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
        }
        return pref === 'dark' ? 'dark' : 'light';
    }

    function applyArenaTheme(theme) {
        const safe = theme === 'dark' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', safe);
        const btn = document.getElementById('btnArenaThemeToggle');
        const icon = document.getElementById('arenaThemeIcon');
        const label = document.getElementById('arenaThemeLabel');
        if (btn) btn.setAttribute('aria-pressed', String(safe === 'dark'));
        if (icon) icon.textContent = safe === 'dark' ? '☀️' : '🌙';
        if (label) label.textContent = safe === 'dark' ? 'Sáng' : 'Tối';
    }

    function initArenaTheme() {
        let pref = 'dark';
        try { pref = localStorage.getItem(THEME_KEY) || 'dark'; } catch (e) {}
        applyArenaTheme(resolveArenaTheme(pref));
    }

    function toggleArenaTheme() {
        const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        const next = cur === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
        applyArenaTheme(next);
    }

    // Apply saved theme immediately to avoid flash between / and /arena
    initArenaTheme();

    const state = {
        profile: null,
        rank: null,
        tiers: [],
        exams: [],
        adminExams: [],
        loggedIn: false,
        isAdmin: false,
        userId: null,
        displayName: '',
        leaderboard: [],
        tierLeaderboard: [],
        lbTab: 'tier', // 'tier' | 'global'
        lobbyView: 'stage', // 'stage' | 'ladder' | 'history'
        selectedLobbyMode: 'ranked', // 'ranked' | 'practice'
        rightTab: 'quests', // 'quests' | 'friends'
        selectedRankFilter: 'ALL',
        friendsData: { friends: [], incoming: [], outgoing: [] },
        // Active match
        matchId: null,
        isRanked: false,
        exam: null,
        opponent: null,
        answers: {},
        timeLeftSec: 1200,
        timerHandle: null,
        tabSwitches: 0,
        submitting: false,
        activeQuestionNum: 1,
        highlights: [], // [{ id, color, text, note, linkedQ }]
        nextHighlightSeq: 1,
        readyCheckActive: false,
        titleFlashHandle: null,
        selectedTierInfoKey: null,
        passageFontSize: (() => {
            try {
                const v = Number(localStorage.getItem('arena_passage_font_px'));
                return Number.isFinite(v) && v >= 13 && v <= 22 ? v : 15;
            } catch (e) {
                return 15;
            }
        })(),
    };

    const TIER_DIFFICULTY_INFO = {
        bronze: 'Bài đọc cơ bản ~550–650 từ · Dạng TFNG & Điền từ trực tiếp, từ vựng phổ thông.',
        silver: 'Bài đọc trung cấp ~650–720 từ · Paraphrase nhẹ, câu hỏi bám sát mạch đoạn văn.',
        gold: 'Bài đọc chuẩn IELTS Passage 1–2 · ~720–780 từ, bắt đầu có câu suy luận.',
        platinum: 'Bài đọc học thuật Passage 2 · ~780–850 từ, Matching & Paraphrase đa tầng.',
        diamond: 'Bài đọc học thuật cao · ~850–900 từ, phân biệt False / Not Given tinh vi.',
        master: 'Bài đọc Passage 3 nâng cao · ~900+ từ, lập luận phức tạp & thái độ tác giả.',
        grandmaster: 'Bài đọc chuyên sâu tốc độ cao · Bẫy ngữ nghĩa dày đặc, yêu cầu độ chính xác gần tuyệt đối.',
        immortal: 'Đỉnh cao Top 100 server · Đề Passage 3 khó nhất, chuẩn tốc độ & tư duy Band 8.5–9.0.',
    };

    // In-app Tactical Esports dialog modal (replaces all native window.confirm / window.prompt)
    function openArenaDialog(opts = {}) {
        const modal = document.getElementById('arenaDialogModal');
        const titleEl = document.getElementById('arenaDialogTitle');
        const msgEl = document.getElementById('arenaDialogMessage');
        const inputWrap = document.getElementById('arenaDialogInputWrap');
        const inputEl = document.getElementById('arenaDialogInput');
        const confirmBtn = document.getElementById('arenaDialogConfirmBtn');
        const cancelBtn = document.getElementById('arenaDialogCancelBtn');
        const closeBtn = document.getElementById('arenaDialogCloseBtn');
        const isPrompt = opts.mode === 'prompt';
        if (!modal || !titleEl || !msgEl || !confirmBtn || !cancelBtn) {
            return Promise.resolve(isPrompt ? null : false);
        }

        titleEl.textContent = opts.title || (isPrompt ? 'Nhập thông tin' : 'Xác nhận');
        msgEl.textContent = opts.message || '';
        confirmBtn.textContent = opts.confirmText || 'Xác nhận';
        cancelBtn.textContent = opts.cancelText || 'Hủy';
        confirmBtn.className = opts.danger
            ? 'arena-btn-danger px-5 py-2 rounded-xl text-xs font-extrabold transition-colors'
            : 'arena-btn-primary px-5 py-2 rounded-xl text-xs font-extrabold transition-colors';
        cancelBtn.className = 'arena-btn-secondary px-4 py-2 rounded-xl text-xs font-extrabold transition-colors';

        if (isPrompt && inputWrap && inputEl) {
            inputWrap.classList.remove('hidden');
            inputEl.classList.add('arena-input');
            inputEl.type = opts.inputType === 'number' ? 'number' : 'text';
            inputEl.value = opts.defaultValue != null ? String(opts.defaultValue) : '';
            inputEl.placeholder = opts.placeholder || '';
            if (opts.min != null) inputEl.min = String(opts.min); else inputEl.removeAttribute('min');
            if (opts.max != null) inputEl.max = String(opts.max); else inputEl.removeAttribute('max');
        } else if (inputWrap) {
            inputWrap.classList.add('hidden');
        }

        modal.classList.remove('hidden');

        return new Promise((resolve) => {
            let settled = false;
            const cleanup = (result) => {
                if (settled) return;
                settled = true;
                modal.classList.add('hidden');
                confirmBtn.removeEventListener('click', onConfirm);
                cancelBtn.removeEventListener('click', onCancel);
                if (closeBtn) closeBtn.removeEventListener('click', onCancel);
                modal.removeEventListener('click', onBackdrop);
                document.removeEventListener('keydown', onKey);
                resolve(result);
            };
            const onConfirm = () => cleanup(isPrompt && inputEl ? inputEl.value : true);
            const onCancel = () => cleanup(isPrompt ? null : false);
            const onBackdrop = (ev) => { if (ev.target === modal) onCancel(); };
            const onKey = (ev) => {
                if (ev.key === 'Escape') {
                    ev.preventDefault();
                    ev.stopPropagation();
                    onCancel();
                } else if (ev.key === 'Enter') {
                    ev.preventDefault();
                    ev.stopPropagation();
                    onConfirm();
                }
            };

            confirmBtn.addEventListener('click', onConfirm);
            cancelBtn.addEventListener('click', onCancel);
            if (closeBtn) closeBtn.addEventListener('click', onCancel);
            modal.addEventListener('click', onBackdrop);
            document.addEventListener('keydown', onKey);

            setTimeout(() => {
                if (isPrompt && inputEl) {
                    inputEl.focus();
                    inputEl.select();
                } else {
                    confirmBtn.focus();
                }
            }, 0);
        });
    }

    function playMatchFoundChime() {
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            const now = ctx.currentTime;
            // Crisp 3-note ascending tactical arpeggio (C5 -> E5 -> G5)
            [523.25, 659.25, 783.99].forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, now + idx * 0.1);
                gain.gain.setValueAtTime(0.0001, now + idx * 0.1);
                gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.1 + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.1 + 0.34);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + idx * 0.1);
                osc.stop(now + idx * 0.1 + 0.36);
            });
            setTimeout(() => { try { ctx.close(); } catch (e) {} }, 900);
        } catch (e) {}
    }

    function startTitleFlash() {
        stopTitleFlash();
        let tick = 0;
        const frames = ['🔔 TÌM THẤY TRẬN! · IELTS Arena', '⚔️ Sẵn sàng trong 15s! · VocabDaily'];
        document.title = frames[0];
        state.titleFlashHandle = setInterval(() => {
            tick = (tick + 1) % frames.length;
            document.title = frames[tick];
        }, 900);
    }

    function stopTitleFlash() {
        if (state.titleFlashHandle) {
            clearInterval(state.titleFlashHandle);
            state.titleFlashHandle = null;
        }
        document.title = DEFAULT_DOC_TITLE;
    }

    function applyPassageFontSize() {
        const bodyEl = document.getElementById('arenaPassageBody');
        const resBodyEl = document.getElementById('arenaResPassageBody');
        const labelEl = document.getElementById('arenaFontSizeLabel');
        if (bodyEl) bodyEl.style.setProperty('--arena-passage-size', `${state.passageFontSize}px`);
        if (resBodyEl) resBodyEl.style.fontSize = `${state.passageFontSize}px`;
        if (labelEl) labelEl.textContent = `${state.passageFontSize}px`;
    }

    function adjustPassageFont(delta) {
        const next = Math.max(13, Math.min(22, Number(state.passageFontSize || 15) + Number(delta || 0)));
        state.passageFontSize = next;
        try { localStorage.setItem('arena_passage_font_px', String(next)); } catch (e) {}
        applyPassageFontSize();
    }

    function draftStorageKey(matchId) {
        return matchId ? `arena_match_draft_${matchId}` : '';
    }

    function saveMatchAnswersDraft() {
        const key = draftStorageKey(state.matchId);
        if (!key) return;
        try { sessionStorage.setItem(key, JSON.stringify(state.answers || {})); } catch (e) {}
    }

    function clearMatchAnswersDraft(matchId) {
        const key = draftStorageKey(matchId || state.matchId);
        if (!key) return;
        try { sessionStorage.removeItem(key); } catch (e) {}
    }

    function restoreMatchAnswersDraft(matchId) {
        const key = draftStorageKey(matchId);
        if (!key) return;
        try {
            const raw = sessionStorage.getItem(key);
            if (!raw) return;
            const saved = JSON.parse(raw);
            if (!saved || typeof saved !== 'object') return;
            let restored = 0;
            Object.entries(saved).forEach(([k, val]) => {
                const num = Number(k);
                const strVal = String(val || '').trim();
                if (!Number.isInteger(num) || !strVal) return;
                state.answers[num] = strVal;
                restored += 1;
                const inp = document.getElementById(`arenaInput_${num}`);
                if (inp) inp.value = strVal;
                const sel = document.getElementById(`arenaSelect_${num}`);
                if (sel) sel.value = strVal;
                document.querySelectorAll(`[data-qopt="${num}"]`).forEach((btn) => {
                    const active = btn.dataset.val === strVal;
                    btn.classList.toggle('is-selected', active);
                    btn.setAttribute('aria-pressed', String(active));
                });
            });
            if (restored > 0) {
                updateMatchProgressUI();
                toast(`Đã khôi phục ${restored} đáp án đã lưu của trận này.`, 'info');
            }
        } catch (e) {}
    }

    // ---- ESPORTS CLIENT NAVIGATION & MODE SELECTOR ----
    function switchLobbyView(view) {
        const safeView = (view === 'ladder' || view === 'history') ? view : 'stage';
        state.lobbyView = safeView;

        const stageEl = document.getElementById('arenaStageSubView');
        const ladderEl = document.getElementById('arenaLadderSubView');
        const historyEl = document.getElementById('arenaHistorySubView');

        if (stageEl || ladderEl || historyEl) {
            if (stageEl) stageEl.classList.toggle('hidden', safeView !== 'stage');
            if (ladderEl) ladderEl.classList.toggle('hidden', safeView !== 'ladder');
            if (historyEl) historyEl.classList.toggle('hidden', safeView !== 'history');
        } else {
            // Graceful fallback when subviews are rendered inline on a single lobby page
            if (safeView === 'ladder') {
                document.getElementById('arenaTierLadder')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } else if (safeView === 'history') {
                document.getElementById('arenaHistoryPanel')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }

        document.querySelectorAll('[data-lobby-nav]').forEach((btn) => {
            const active = btn.getAttribute('data-lobby-nav') === safeView;
            btn.classList.add('arena-client-nav');
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-current', active ? 'page' : 'false');
        });
    }

    function syncLobbyModeUI() {
        const mode = state.selectedLobbyMode === 'practice' ? 'practice' : 'ranked';
        document.querySelectorAll('[data-arena-mode]').forEach((card) => {
            const active = card.getAttribute('data-arena-mode') === mode;
            card.classList.toggle('is-active', active);
            card.setAttribute('aria-pressed', String(active));
        });
        const quickBtn = document.getElementById('btnArenaQuickMatch');
        if (quickBtn) {
            if (mode === 'practice' || !state.loggedIn) {
                quickBtn.textContent = 'VÀO TẬP LUYỆN';
            } else {
                quickBtn.textContent = 'TÌM TRẬN NGAY';
            }
        }
    }

    function selectLobbyMode(mode) {
        state.selectedLobbyMode = mode === 'practice' ? 'practice' : 'ranked';
        syncLobbyModeUI();
    }

    function escInlineMd(s) {
        return esc(s)
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*([^*\n]+?)\*/g, '<em>$1</em>');
    }

    function startSelectedMode() {
        const effectiveMode = state.loggedIn ? (state.selectedLobbyMode || 'ranked') : 'practice';
        if (effectiveMode === 'practice') {
            return startMatch({ mode: 'practice' });
        }
        return joinQueue({ mode: 'ranked' });
    }

    function switchRightTab(tab) {
        const safeTab = tab === 'friends' ? 'friends' : 'quests';
        state.rightTab = safeTab;
        const questsPane = document.getElementById('arenaQuestsPane');
        const friendsPane = document.getElementById('arenaFriendsPane');
        if (questsPane) questsPane.classList.toggle('hidden', safeTab !== 'quests');
        if (friendsPane) friendsPane.classList.toggle('hidden', safeTab !== 'friends');
        document.querySelectorAll('[data-right-tab]').forEach((btn) => {
            const active = btn.getAttribute('data-right-tab') === safeTab;
            btn.classList.add('arena-tab-btn');
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', String(active));
        });
    }

    function renderRankFilterPills() {
        const filterBox = document.getElementById('arenaRankFilters');
        if (!filterBox) return;
        const pills = [{ key: 'ALL', label: `Tất cả (${state.exams.length})` }].concat(
            (state.tiers || []).map((t) => {
                const meta = window.RankEmblems ? window.RankEmblems.meta(t.key) : { name: t.label };
                const cnt = state.exams.filter((e) => e.rankKey === t.key).length;
                return {
                    key: t.key,
                    label: `${meta.name || t.label} (${cnt})`,
                };
            })
        );
        filterBox.innerHTML = pills
            .map((p) => {
                const active = state.selectedRankFilter === p.key;
                return `<button type="button" onclick="window.IeltsArena.setRankFilter('${esc(p.key)}')" class="arena-tab-btn ${active ? 'is-active' : ''} px-3.5 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap">${esc(p.label)}</button>`;
            })
            .join('');
    }

    function renderTierInfoCard(tierKey) {
        const card = document.getElementById('arenaTierInfoCard');
        if (!card) return;
        if (!tierKey) {
            state.selectedTierInfoKey = null;
            card.classList.add('hidden');
            card.innerHTML = '';
            return;
        }
        const tier = (state.tiers || []).find((t) => t.key === tierKey);
        if (!tier) {
            state.selectedTierInfoKey = null;
            card.classList.add('hidden');
            card.innerHTML = '';
            return;
        }
        state.selectedTierInfoKey = tierKey;
        const meta = window.RankEmblems ? window.RankEmblems.meta(tier.key) : { name: tier.label, color: '#D97706' };
        const rpRange = tier.key === 'immortal'
            ? 'Top 100 toàn server · ≥ 2,000 RP'
            : (tier.maxRp == null ? '2,000+ RP' : `${Number(tier.minRp || 0).toLocaleString('en-US')} – ${Number(tier.maxRp || 0).toLocaleString('en-US')} RP`);
        const diffDesc = TIER_DIFFICULTY_INFO[tier.key] || 'Đề IELTS Reading tiêu chuẩn 20 phút · 13 câu.';
        card.className = 'arena-subcard-accent rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left';
        card.innerHTML = `
            <div class="flex items-start gap-3 min-w-0">
                <div class="shrink-0">${emblemSvg(tier.key, 48)}</div>
                <div class="space-y-1 min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="text-xs sm:text-sm font-extrabold" style="color:${meta.color}">${esc(meta.name)}</span>
                        <span class="arena-badge badge-cyan font-mono">Band ${esc(tier.band || '5.0+')}</span>
                        <span class="arena-badge badge-gold font-mono">${esc(rpRange)}</span>
                    </div>
                    <p class="text-xs font-semibold leading-relaxed" style="color:var(--arena-ink-2)">${esc(diffDesc)}</p>
                </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
                <button type="button" onclick="window.IeltsArena.startMatch({ mode: 'practice', rankKey: '${esc(tier.key)}' })" class="arena-btn-primary px-3.5 py-2 text-xs whitespace-nowrap">
                    Luyện tập bậc này →
                </button>
                <button type="button" onclick="window.IeltsArena.setRankFilter('')" aria-label="Đóng thông tin bậc Rank" class="arena-btn-secondary w-8 h-8 rounded-lg text-xs font-extrabold inline-flex items-center justify-center shrink-0">✕</button>
            </div>
        `;
        card.classList.remove('hidden');
    }

    function setRankFilter(tierKey) {
        const ladderSubView = document.getElementById('arenaLadderSubView');
        const wasLadderOpen = Boolean(ladderSubView && !ladderSubView.classList.contains('hidden'));

        if (!tierKey) {
            state.selectedRankFilter = 'ALL';
            renderTierInfoCard('');
        } else if (tierKey === 'ALL') {
            state.selectedRankFilter = 'ALL';
            renderTierInfoCard('');
        } else if (state.selectedTierInfoKey === tierKey && state.selectedRankFilter === tierKey) {
            state.selectedRankFilter = 'ALL';
            renderTierInfoCard('');
        } else {
            state.selectedRankFilter = tierKey;
            renderTierInfoCard(tierKey);
            if (ladderSubView && !wasLadderOpen && state.lobbyView === 'ladder') {
                switchLobbyView('ladder');
            }
        }

        if (wasLadderOpen) {
            switchLobbyView('ladder');
        }
        renderTierLadderCards();
        renderRankFilterPills();
        renderExamGrid();
    }

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatClock(sec) {
        const s = Math.max(0, Math.floor(Number(sec) || 0));
        const mm = String(Math.floor(s / 60)).padStart(2, '0');
        const ss = String(s % 60).padStart(2, '0');
        return `${mm}:${ss}`;
    }

    let toastTimer = null;
    function toast(msg, type = 'info') {
        if (typeof window.showToast === 'function') {
            window.showToast(msg, type);
            return;
        }
        const el = document.getElementById('arenaToast');
        if (!el) return;
        el.textContent = msg;
        el.classList.remove('hidden', 'border-amber-400/60', 'border-emerald-400/70', 'border-rose-500/80');
        el.classList.add(type === 'error' ? 'border-rose-500/80' : type === 'success' ? 'border-emerald-400/70' : 'border-amber-400/60');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
    }

    function emblemSvg(rankKey, size = 48, extraClass = '') {
        if (window.RankEmblems) {
            if (typeof window.RankEmblems.svg === 'function') {
                return window.RankEmblems.svg(rankKey, size, extraClass);
            }
            if (typeof window.RankEmblems.render === 'function') {
                return window.RankEmblems.render(rankKey, size, extraClass);
            }
        }
        return '';
    }

    function applyRankAtmosphere(rankKey) {
        if (!window.RankEmblems || typeof window.RankEmblems.meta !== 'function') return;
        const m = window.RankEmblems.meta(rankKey);
        document.documentElement.style.setProperty('--arena-rank-color', m.color);
        document.documentElement.style.setProperty('--arena-rank-glow', m.glow);
    }

    function setView(viewName) {
        ['arenaLobbyView', 'arenaMatchView', 'arenaResultView'].forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.classList.toggle('hidden', id !== viewName);
        });
        const inMatch = viewName === 'arenaMatchView';
        document.body.classList.toggle('is-arena-focus', inMatch);
        if (typeof window.setFocusMode === 'function') {
            window.setFocusMode(inMatch, false);
        }
        if (viewName !== 'arenaResultView') hideBackToQBtn();
        const subBar = document.getElementById('practiceSubTabs');
        if (subBar) subBar.classList.toggle('hidden', inMatch);
    }

    async function loadProfile() {
        try {
            const res = await fetch('/api/arena/profile', { credentials: 'same-origin', cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json();
            state.loggedIn = Boolean(data.loggedIn);
            state.isAdmin = Boolean(data.isAdmin);
            state.userId = data.userId || null;
            state.displayName = String(data.displayName || (data.profile && data.profile.displayName) || '').trim();
            state.profile = data.profile || {};
            state.rank = data.rank || { key: 'bronze', label: 'Đồng', tier: 1, band: '4.5–5.0', minRp: 0, maxRp: 199 };
            state.tiers = Array.isArray(data.tiers) ? data.tiers : [];
            state.exams = Array.isArray(data.exams) ? data.exams : [];
            const adminBtn = document.getElementById('btnAdminExamManager');
            if (adminBtn) adminBtn.classList.toggle('hidden', !state.isAdmin);
            renderLobby();
            loadLeaderboard();
            loadFriends();
        } catch (e) {
            toast('Không thể tải dữ liệu Đấu trường IELTS.', 'error');
        }
    }

    async function loadLeaderboard() {
        try {
            const res = await fetch('/api/arena/leaderboard', { credentials: 'same-origin', cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json();
            state.leaderboard = Array.isArray(data.leaderboard) ? data.leaderboard : [];
            state.tierLeaderboard = Array.isArray(data.tierLeaderboard) ? data.tierLeaderboard : [];
            renderLeaderboard();
        } catch (e) {}
    }

    async function loadFriends() {
        try {
            const res = await fetch('/api/arena/friends', { credentials: 'same-origin', cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json();
            state.friendsData = {
                friends: Array.isArray(data.friends) ? data.friends : [],
                incoming: Array.isArray(data.incoming) ? data.incoming : [],
                outgoing: Array.isArray(data.outgoing) ? data.outgoing : [],
            };
            if (state.friendsData.incoming.length > 0 || state.pendingInviteId) {
                switchRightTab('friends');
            }
            renderFriends();
        } catch (e) {}
    }

    function renderTierLadderCards() {
        const ladderEl = document.getElementById('arenaTierLadder');
        if (!ladderEl || !state.tiers.length) return;
        const rank = state.rank || { key: 'bronze' };
        ladderEl.innerHTML = state.tiers
            .map((t) => {
                const isCur = t.key === rank.key;
                const isFiltered = state.selectedRankFilter === t.key;
                const meta = window.RankEmblems ? window.RankEmblems.meta(t.key) : { name: t.label, color: '#D97706' };
                const hasDivs = t.tier <= 6;
                const rpRange = t.key === 'immortal'
                    ? 'Top 100 · 2,000+'
                    : (t.maxRp == null ? '2,000+ RP' : `${t.minRp}–${t.maxRp} RP`);
                const divHint = isCur && rank.division ? `Đang ở ${rank.division}` : (hasDivs ? 'III · II · I' : 'Đỉnh cao');
                return `
                    <button type="button" onclick="window.IeltsArena.setRankFilter('${esc(t.key)}')" class="tier-card ${isCur ? 'is-current' : ''} ${isFiltered ? 'ring-1 ring-sky-400' : ''} p-3 flex flex-col items-center text-center gap-1">
                        ${emblemSvg(t.key, 56)}
                        <div class="text-[11px] font-extrabold tracking-tight" style="color:${meta.color}">${esc(meta.name)}</div>
                        <div class="text-[10px] font-extrabold font-mono" style="color:${isCur ? 'var(--arena-gold)' : 'var(--arena-ink-2)'}">${esc(divHint)}</div>
                        <div class="text-[10px] font-bold font-mono" style="color:var(--arena-ink-muted)">${esc(rpRange)}</div>
                    </button>
                `;
            })
            .join('');
    }

    function renderRankQuests() {
        const questsEl = document.getElementById('arenaQuestsList');
        const lastBoxEl = document.getElementById('arenaLastMatchBox');
        if (!questsEl && !lastBoxEl) return;

        const prof = state.profile || { rp: 0, matchesPlayed: 0, wins: 0, winStreak: 0, recentMatches: [] };
        const rank = state.rank || { key: 'bronze', label: 'ĐỒNG', division: 'III' };
        const divSuffix = rank.division ? ` ${rank.division}` : '';
        const cleanRankName = (window.RankEmblems ? window.RankEmblems.meta(rank.key).name : rank.label) + divSuffix;
        const recent = Array.isArray(prof.recentMatches) ? prof.recentMatches : [];

        // Quest 1: Thắng 3 trận Rank 1v1
        const q1Cur = Math.min(3, Math.max(0, Number(prof.wins) || 0));
        const q1Done = q1Cur >= 3;
        const q1Pct = Math.round((q1Cur / 3) * 100);

        // Quest 2: Đạt ≥85% chính xác bài đọc
        let bestAccPct = 0;
        let q2Done = false;
        recent.forEach((m) => {
            const totalQ = Math.max(1, Number(m.totalQuestions) || 13);
            const ratio = Number(m.correctCount || 0) / totalQ;
            const pct = m.scorePct != null ? Number(m.scorePct) : Math.round(ratio * 100);
            if (Number.isFinite(pct) && pct > bestAccPct) {
                bestAccPct = Math.min(100, Math.max(0, Math.round(pct)));
            }
            if ((Number.isFinite(pct) && pct >= 85) || ratio >= 0.85) {
                q2Done = true;
            }
        });
        const q2Pct = q2Done ? 100 : Math.min(100, Math.round((bestAccPct / 85) * 100));

        // Quest 3: Chuỗi 3 trận thắng liên tiếp
        const q3Cur = Math.min(3, Math.max(0, Number(prof.winStreak) || 0));
        const q3Done = q3Cur >= 3;
        const q3Pct = Math.round((q3Cur / 3) * 100);

        const quests = [
            {
                title: 'Thắng 3 trận Rank 1v1',
                progressLabel: `${q1Cur}/3`,
                done: q1Done,
                pct: q1Pct,
            },
            {
                title: 'Đạt ≥85% chính xác bài đọc',
                progressLabel: q2Done ? '1/1' : `${bestAccPct}%/85%`,
                done: q2Done,
                pct: q2Pct,
            },
            {
                title: 'Chuỗi 3 trận thắng liên tiếp',
                progressLabel: `${q3Cur}/3`,
                done: q3Done,
                pct: q3Pct,
            },
        ];

        if (questsEl) {
            questsEl.innerHTML = quests
                .map((q) => `
                    <div class="arena-quest-card ${q.done ? 'is-done' : ''} p-3 space-y-2">
                        <div class="flex items-start justify-between gap-2">
                            <span class="text-xs font-extrabold leading-snug" style="color:var(--arena-ink)">${esc(q.title)}</span>
                            <span class="text-xs font-extrabold font-mono shrink-0" style="color:${q.done ? 'var(--arena-emerald)' : 'var(--arena-ink-2)'}">${esc(q.progressLabel)}</span>
                        </div>
                        ${q.done
                            ? '<div class="text-[11px] font-extrabold" style="color:var(--arena-emerald)">(Hoàn thành)</div>'
                            : `<div class="arena-quest-track"><div class="arena-quest-fill" style="width:${q.pct}%"></div></div>`
                        }
                    </div>
                `)
                .join('');
        }

        if (lastBoxEl) {
            const last = recent[0] || null;
            const outcomeNames = {
                win: 'Thắng',
                tie_win: 'Thắng hòa',
                draw: 'Hòa',
                tie_loss: 'Thua hòa',
                loss: 'Thua',
            };
            let lastHtml = '<span style="color:var(--arena-ink-2)">Trận trước: Chưa có trận gần đây</span><span class="text-[10px] font-mono" style="color:var(--arena-ink-muted)">•</span>';
            if (last) {
                const delta = Number(last.rpDelta || 0);
                const outLabel = outcomeNames[last.outcome] || 'Hoàn thành';
                const rpStr = last.isRanked
                    ? `${delta > 0 ? '+' : ''}${delta} RP`
                    : `${last.correctCount || 0}/${last.totalQuestions || 13} câu (0 RP)`;
                const tone = (delta > 0 || last.outcome === 'win' || last.outcome === 'tie_win')
                    ? 'var(--arena-emerald)'
                    : ((delta < 0 || last.outcome === 'loss' || last.outcome === 'tie_loss') ? 'var(--arena-crimson)' : 'var(--arena-gold)');
                const arrow = delta > 0 ? '▲' : (delta < 0 ? '▼' : '•');
                lastHtml = `
                    <span class="truncate">Trận trước: <b class="font-mono" style="color:${tone}">${esc(outLabel)} ${esc(rpStr)}</b></span>
                    <span class="text-[10px] font-extrabold shrink-0" style="color:${tone}">${arrow}</span>
                `;
            }

            lastBoxEl.innerHTML = `
                <div class="arena-subcard p-3 space-y-2 text-xs font-bold">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2 min-w-0 flex-1">
                            <svg class="w-3.5 h-3.5 shrink-0" style="color:var(--arena-primary)" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/><path d="M9.5 17.5L21 6V3h-3L6.5 14.5"/><path d="M11 19l-6-6"/><path d="M8 16l-4 4"/><path d="M5 21l-2-2"/></svg>
                            ${lastHtml}
                        </div>
                    </div>
                    <div class="flex items-center gap-2 pt-1.5 border-t" style="border-color:var(--arena-border)">
                        <svg class="w-3.5 h-3.5 shrink-0" style="color:var(--arena-gold)" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13"/><path d="M3 12h18"/><path d="M12 8c-2.2 0-4-1.3-4-3 0-1.1.9-2 2-2 1.4 0 2 1.5 2 5zm0 0c2.2 0 4-1.3 4-3 0-1.1-.9-2-2-2-1.4 0-2 1.5-2 5z"/></svg>
                        <span class="truncate" style="color:var(--arena-ink-2)">Mốc thưởng Mùa 1 · <b style="color:var(--arena-gold)">${esc(cleanRankName)}</b></span>
                    </div>
                </div>
            `;
        }
    }

    function renderLobby() {
        const prof = state.profile || { rp: 0, bandEstimate: 5.0, matchesPlayed: 0, wins: 0, winStreak: 0, globalRank: null };
        const rank = state.rank || { label: 'Đồng', band: '4.5–5.0', minRp: 0, maxRp: 199, key: 'bronze' };
        const rpVal = Number(prof.rp || 0);
        const rpFmt = rpVal.toLocaleString('en-US');
        const bandStr = Number(prof.bandEstimate || 5.0).toFixed(1);

        const elLabel = document.getElementById('arenaRankLabel');
        const elRp = document.getElementById('arenaRankRp');
        const elBand = document.getElementById('arenaBandEst');
        const elStats = document.getElementById('arenaStatsText');
        const elBar = document.getElementById('arenaRpBar');
        const elNext = document.getElementById('arenaNextTierText');
        const elGuestNotice = document.getElementById('arenaGuestNotice');
        const elGainLeft = document.getElementById('arenaRpGainLeft');
        const elGainRight = document.getElementById('arenaRpGainRight');
        const elProgressNums = document.getElementById('arenaRpProgressNums');
        const elRpNumsAlt = document.getElementById('arenaRpRpNums');

        applyRankAtmosphere(rank.key);
        const heroEmblem = document.getElementById('arenaHeroEmblem');
        if (heroEmblem) heroEmblem.innerHTML = emblemSvg(rank.key, 152);
        const miniEmblem = document.getElementById('hudMiniEmblem');
        if (miniEmblem) miniEmblem.innerHTML = emblemSvg(rank.key, 34);

        const hudPill = document.getElementById('hudPlayerPill');
        const displayName = String(state.displayName || prof.displayName || '').trim();
        if (hudPill) {
            hudPill.textContent = `${displayName ? displayName + ' · ' : ''}Band ${bandStr} · ${rpFmt} RP`;
        }

        const tierTag = document.getElementById('arenaHeroTierTag');
        const divSuffix = rank.division ? ` ${rank.division}` : '';
        const cleanRankName = (window.RankEmblems ? window.RankEmblems.meta(rank.key).name : rank.label) + divSuffix;
        if (tierTag) tierTag.textContent = `TIER ${rank.tier || 1} / 8${rank.division ? ` · BẬC ${rank.division}` : ''}`;

        if (elLabel) elLabel.textContent = cleanRankName;
        if (elRp) elRp.textContent = `${rpFmt} RP`;
        if (elBand) elBand.textContent = `Band ${bandStr}`;
        if (elStats) {
            const rankPosText = prof.globalRank ? `Hạng #${prof.globalRank}` : 'Chưa xếp hạng';
            elStats.textContent = `${rankPosText} · ${prof.matchesPlayed || 0} trận · ${prof.wins || 0} thắng · Chuỗi thắng ${prof.winStreak || 0}`;
        }
        if (elGuestNotice) elGuestNotice.classList.toggle('hidden', state.loggedIn);
        if (elGainLeft) elGainLeft.textContent = '+28 RP';

        syncLobbyModeUI();
        renderTierLadderCards();
        renderRankQuests();
        renderHistoryList(prof.recentMatches || []);

        if (rank.key === 'immortal') {
            if (elBar) elBar.style.width = '100%';
            if (elNext) elNext.textContent = 'Bạn đang ở Top 100 Immortal toàn server!';
            if (elGainRight) elGainRight.textContent = 'MAX';
            if (elProgressNums) elProgressNums.textContent = `${rpFmt} / MAX RP`;
            if (elRpNumsAlt) elRpNumsAlt.textContent = `${rpFmt} / MAX RP`;
        } else if (rank.divMaxRp == null) {
            if (elBar) elBar.style.width = '100%';
            if (elNext) elNext.textContent = 'Đạt Top 100 điểm cao nhất toàn server để lên bậc IMMORTAL';
            if (elGainRight) elGainRight.textContent = 'MAX';
            if (elProgressNums) elProgressNums.textContent = `${rpFmt} / 2,000+ RP`;
            if (elRpNumsAlt) elRpNumsAlt.textContent = `${rpFmt} / 2,000+ RP`;
        } else {
            const dMin = Number(rank.divMinRp != null ? rank.divMinRp : rank.minRp);
            const dMax = Number(rank.divMaxRp != null ? rank.divMaxRp : rank.maxRp);
            const targetRp = dMax + 1;
            const targetFmt = targetRp.toLocaleString('en-US');
            const span = Math.max(1, targetRp - dMin);
            const pct = Math.min(100, Math.max(0, Math.round(((rpVal - dMin) / span) * 100)));
            if (elBar) elBar.style.width = `${pct}%`;
            if (elGainRight) elGainRight.textContent = `${targetFmt} RP`;
            if (elProgressNums) elProgressNums.textContent = `${rpFmt} / ${targetFmt} RP`;
            if (elRpNumsAlt) elRpNumsAlt.textContent = `${rpFmt} / ${targetFmt} RP`;
            const nextName =
                rank.division === 'III'
                    ? `${window.RankEmblems ? window.RankEmblems.meta(rank.key).name : rank.label} II`
                    : rank.division === 'II'
                        ? `${window.RankEmblems ? window.RankEmblems.meta(rank.key).name : rank.label} I`
                        : 'bậc Rank tiếp theo';
            if (elNext) {
                elNext.textContent = `Còn ${Math.max(0, targetRp - rpVal)} RP để lên ${nextName}`;
            }
        }

        renderRankFilterPills();
        renderExamGrid();
    }

    function renderExamGrid() {
        const panel = document.getElementById('arenaExamLibraryPanel');
        if (panel) {
            panel.classList.toggle('hidden', !Array.isArray(state.exams) || state.exams.length === 0);
        }
        const grid = document.getElementById('arenaExamGrid');
        if (!grid) return;
        const list =
            state.selectedRankFilter === 'ALL'
                ? state.exams
                : state.exams.filter((e) => e.rankKey === state.selectedRankFilter);
        if (!list.length) {
            grid.innerHTML = '<div class="col-span-full text-center py-8 text-sm font-bold" style="color:var(--arena-ink-2)">Chưa có đề nào trong bậc này.</div>';
            return;
        }
        grid.innerHTML = list
            .map((ex) => {
                const playedBadge = ex.playedRanked
                    ? '<span class="arena-badge badge-emerald">Đã đánh Rank</span>'
                    : '<span class="arena-badge badge-gold">Tính RP</span>';
                const btnLabel = ex.playedRanked ? 'Luyện lại (0 RP)' : 'Vào trận Rank · 20p';
                const modeArg = ex.playedRanked ? 'practice' : 'ranked';
                const btnCls = ex.playedRanked ? 'arena-btn-secondary' : 'arena-btn-primary';
                const meta = window.RankEmblems ? window.RankEmblems.meta(ex.rankKey) : { name: ex.rankLabel, color: '#D97706' };
                return `
                    <article class="arena-exam-card p-4 flex flex-col justify-between gap-3">
                        <div class="space-y-2">
                            <div class="flex items-center justify-between gap-2">
                                <div class="flex items-center gap-2 min-w-0">
                                    ${emblemSvg(ex.rankKey, 28)}
                                    <span class="text-xs font-extrabold truncate" style="color:${meta.color}">${esc(meta.name)} · Band ${esc(ex.bandTarget)}</span>
                                </div>
                                ${playedBadge}
                            </div>
                            <h4 class="text-sm font-extrabold leading-snug" style="color:var(--arena-ink)">Đề ${String(ex.number).padStart(2, '0')}: ${esc(ex.title)}</h4>
                            <p class="text-[11px] font-semibold" style="color:var(--arena-ink-2)">${esc(ex.topic)} · ${ex.wordCount} từ · ${ex.totalQuestions} câu · 20 phút</p>
                        </div>
                        <div class="flex items-center gap-2 pt-1">
                            <button type="button" onclick="window.IeltsArena.startMatch({ examId: '${esc(ex.id)}', mode: '${modeArg}' })"
                                class="${btnCls} flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold transition-colors">
                                ${btnLabel}
                            </button>
                        </div>
                    </article>
                `;
            })
            .join('');
    }

    function renderLeaderboard() {
        const box = document.getElementById('arenaLeaderboardList');
        if (!box) return;
        const rows = state.lbTab === 'tier' ? state.tierLeaderboard : state.leaderboard;
        if (!rows.length) {
            box.innerHTML = `<div class="text-center py-8 px-2 text-xs font-bold" style="color:var(--arena-ink-2)">${state.lbTab === 'tier' ? 'Ghế Top 1 bậc này đang trống — đánh 1 trận để ghi tên đầu tiên!' : 'Ghế Top 1 đang trống — đánh 1 trận Rank để mở màn mùa giải!'}</div>`;
            return;
        }
        box.innerHTML = rows
            .map((r, idx) => {
                const pos = Number(state.lbTab === 'tier' ? idx + 1 : (r.rankPos || idx + 1));
                const isMe = Boolean(state.userId && Number(r.userId) === Number(state.userId));
                const medalCls = pos === 1 ? 'medal-1' : pos === 2 ? 'medal-2' : pos === 3 ? 'medal-3' : 'medal-n';
                const meta = window.RankEmblems ? window.RankEmblems.meta(r.rankKey) : { name: r.rankLabel, color: '#D97706' };
                const rpFmt = Number(r.rp || 0).toLocaleString('en-US');
                return `
                    <div class="arena-lb-row ${isMe ? 'is-me' : ''} px-2.5 py-2 flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2 min-w-0">
                            <span class="arena-rank-medal ${medalCls} shrink-0 font-mono">#${pos}</span>
                            <div class="shrink-0">${emblemSvg(r.rankKey, 28)}</div>
                            <div class="min-w-0">
                                <div class="text-xs font-extrabold truncate flex items-center gap-1.5" style="color:var(--arena-ink)">
                                    <span class="truncate">${esc(r.displayName)}</span>
                                    ${isMe ? '<span class="arena-badge badge-cyan shrink-0">(Bạn)</span>' : ''}
                                </div>
                                <div class="text-[10px] font-bold truncate" style="color:${meta.color}">${esc(r.divisionLabel || meta.name)}</div>
                            </div>
                        </div>
                        <div class="text-right shrink-0">
                            <div class="text-xs font-extrabold font-mono" style="color:var(--arena-gold)">${rpFmt} RP</div>
                            <div class="text-[10px] font-bold font-mono" style="color:var(--arena-ink-muted)">${Number(r.wins || 0)}W</div>
                        </div>
                    </div>
                `;
            })
            .join('');
    }

    function switchLeaderboardTab(tab) {
        state.lbTab = tab === 'global' ? 'global' : 'tier';
        document.querySelectorAll('[data-lb-tab]').forEach((b) => {
            const active = b.dataset.lbTab === state.lbTab;
            b.classList.add('arena-tab-btn');
            b.classList.toggle('is-active', active);
            b.setAttribute('aria-selected', String(active));
        });
        renderLeaderboard();
    }

    function renderFriends() {
        const idBar = document.getElementById('arenaMyIdBar');
        const idVal = document.getElementById('arenaMyIdValue');
        const cntEl = document.getElementById('arenaFriendsCount');
        const body = document.getElementById('arenaFriendsBody');
        const { friends, incoming, outgoing } = state.friendsData;

        if (idBar) idBar.classList.toggle('hidden', !state.loggedIn || !state.userId);
        if (idVal && state.userId) idVal.textContent = `#${state.userId}`;
        if (cntEl) cntEl.textContent = `(${friends.length})`;
        if (!body) return;

        if (!state.loggedIn) {
            body.innerHTML = '<div class="text-center py-8 px-2 text-xs font-bold" style="color:var(--arena-ink-2)">Đăng nhập để xem mã ID và kết bạn đấu Duo.</div>';
            return;
        }

        const parts = [];
        if (incoming.length) {
            parts.push(`<div class="space-y-1.5"><div class="flex items-center justify-between"><span class="text-[11px] font-extrabold" style="color:var(--arena-gold)">Lời mời kết bạn</span><span class="arena-badge badge-gold font-mono">${incoming.length}</span></div>${incoming.map((u) => `
                <div class="arena-subcard-accent rounded-xl p-2.5 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                        <div class="text-xs font-extrabold truncate" style="color:var(--arena-ink)">${esc(u.displayName)} <span class="font-mono" style="color:var(--arena-ink-muted)">#${u.userId}</span></div>
                        <div class="text-[10px] font-bold font-mono" style="color:var(--arena-gold)">${esc(u.divisionLabel)} · ${Number(u.rp || 0).toLocaleString('en-US')} RP</div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="window.IeltsArena.respondFriend(${Number(u.userId)}, true)" class="arena-btn-primary px-2.5 py-1 rounded-lg text-[11px] font-extrabold">Nhận</button>
                        <button type="button" onclick="window.IeltsArena.respondFriend(${Number(u.userId)}, false)" class="arena-btn-secondary px-2 py-1 rounded-lg text-[11px] font-extrabold" aria-label="Từ chối lời mời">✕</button>
                    </div>
                </div>
            `).join('')}</div>`);
        }

        if (friends.length) {
            parts.push(`<div class="space-y-1.5"><div class="text-[11px] font-extrabold" style="color:var(--arena-ink-2)">Danh sách bạn bè</div>${friends.map((u) => `
                <div class="arena-subcard rounded-xl p-2.5 flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                        ${emblemSvg(u.rankKey, 28)}
                        <div class="min-w-0">
                            <div class="text-xs font-extrabold truncate" style="color:var(--arena-ink)">${esc(u.displayName)} <span class="font-mono" style="color:var(--arena-ink-muted)">#${u.userId}</span></div>
                            <div class="text-[10px] font-bold font-mono" style="color:var(--arena-ink-2)">${esc(u.divisionLabel)} · ${Number(u.rp || 0).toLocaleString('en-US')} RP</div>
                        </div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="window.IeltsArena.challengeFriend(${Number(u.userId)})" class="arena-btn-gold px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition-colors">Thách đấu</button>
                        <button type="button" onclick="window.IeltsArena.removeFriend(${Number(u.userId)})" title="Hủy kết bạn" aria-label="Hủy kết bạn" class="arena-btn-secondary px-1.5 py-0.5 rounded text-xs font-extrabold">✕</button>
                    </div>
                </div>
            `).join('')}</div>`);
        } else if (!incoming.length) {
            parts.push('<div class="text-center py-6 px-2 text-xs font-bold" style="color:var(--arena-ink-2)">Chưa có bạn bè nào. Nhập mã ID ở trên để kết bạn!</div>');
        }

        if (outgoing.length) {
            parts.push(`<div class="space-y-1 pt-1"><div class="text-[10px] font-bold font-mono" style="color:var(--arena-ink-muted)">Đã gửi lời mời (${outgoing.length}): ${outgoing.map((u) => `#${u.userId}`).join(', ')}</div></div>`);
        }
        body.innerHTML = parts.join('');
    }

    async function sendFriendRequest() {
        if (!state.loggedIn) {
            toast('Vui lòng đăng nhập để kết bạn.', 'error');
            return;
        }
        const input = document.getElementById('arenaFriendIdInput');
        const val = (input ? input.value : '').trim();
        if (!val) {
            toast('Hãy nhập mã ID bạn bè (ví dụ: 12).', 'info');
            return;
        }
        try {
            const res = await fetch('/api/arena/friends/request', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ targetUserId: val }),
            });
            const data = await res.json();
            toast(data.message || data.error || 'Đã xử lý.', res.ok ? 'success' : 'error');
            if (res.ok && input) input.value = '';
            loadFriends();
        } catch (e) {
            toast('Lỗi kết nối khi gửi lời mời.', 'error');
        }
    }

    async function respondFriend(requesterId, accept) {
        try {
            const res = await fetch('/api/arena/friends/respond', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ requesterId, accept: Boolean(accept) }),
            });
            const data = await res.json();
            toast(data.message || data.error || 'Đã cập nhật.', res.ok ? 'success' : 'error');
            loadFriends();
        } catch (e) {}
    }

    async function removeFriend(friendId) {
        const ok = await openArenaDialog({
            mode: 'confirm',
            title: 'Hủy kết bạn',
            message: 'Xác nhận hủy kết bạn với người chơi này?',
            confirmText: 'Hủy kết bạn',
            danger: true,
        });
        if (!ok) return;
        try {
            await fetch('/api/arena/friends/remove', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ friendId }),
            });
            toast('Đã hủy kết bạn.', 'info');
            loadFriends();
        } catch (e) {}
    }

    function copyMyFriendId() {
        if (!state.userId) return;
        const txt = String(state.userId);
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).then(() => toast(`Đã sao chép mã ID #${txt}`, 'success')).catch(() => {});
        } else {
            toast(`Mã ID của bạn là #${txt}`, 'info');
        }
    }

    function challengeFriend(friendId) {
        const fid = Number(friendId);
        if (!fid) return;
        const friend = (state.friendsData.friends || []).find((f) => Number(f.userId) === fid);
        const name = friend ? friend.displayName : `#${fid}`;
        const url = `${window.location.origin}/arena?invite=${state.userId || ''}&duel=${fid}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url)
                .then(() => toast(`Đã sao chép link thách đấu gửi ${name}!`, 'success'))
                .catch(() => toast(url, 'info'));
        } else {
            toast(url, 'info');
        }
    }

    // ---- ADMIN-ONLY EXAM MANAGER ----
    async function openAdminExamsModal() {
        if (!state.isAdmin) return;
        const modal = document.getElementById('arenaAdminExamsModal');
        if (modal) modal.classList.remove('hidden');
        try {
            const res = await fetch('/api/admin/arena/exams', { credentials: 'same-origin', cache: 'no-store' });
            const data = await res.json();
            if (!res.ok) {
                toast(data.error || 'Không có quyền truy cập.', 'error');
                return;
            }
            state.adminExams = Array.isArray(data.exams) ? data.exams : [];
            renderAdminExamsList();
        } catch (e) {
            toast('Không thể tải kho đề Admin.', 'error');
        }
    }

    function closeAdminExamsModal() {
        const modal = document.getElementById('arenaAdminExamsModal');
        if (modal) modal.classList.add('hidden');
        closeAdminExamEditor();
    }

    function renderAdminExamsList() {
        const box = document.getElementById('adminExamsList');
        if (!box) return;
        box.innerHTML = state.adminExams
            .map((ex) => `
                <div class="arena-subcard rounded-xl p-3.5 flex flex-col justify-between gap-2.5">
                    <div>
                        <div class="flex items-center justify-between gap-2">
                            <span class="arena-badge badge-gold">${esc(ex.rankLabel || '')} · Band ${esc(ex.bandTarget)}</span>
                            <span class="text-[10px] font-mono" style="color:var(--arena-ink-muted)">${esc(ex.id)} · ${ex.totalQuestions} câu</span>
                        </div>
                        <div class="text-xs sm:text-sm font-extrabold mt-1.5" style="color:var(--arena-ink)">${esc(ex.title)}</div>
                        <div class="text-[11px] mt-0.5" style="color:var(--arena-ink-2)">${esc(ex.topic)} · ${ex.wordCount || 0} từ</div>
                    </div>
                    <div class="flex items-center gap-2">
                        <button type="button" onclick="window.IeltsArena.closeAdminExamsModal(); window.IeltsArena.startMatch({ examId: '${esc(ex.id)}', mode: 'practice' })" class="arena-btn-danger flex-1 py-1.5 px-2.5 rounded-lg text-xs font-extrabold">Test đề</button>
                        <button type="button" onclick="window.IeltsArena.openAdminExamEditor('${esc(ex.id)}')" class="arena-btn-secondary flex-1 py-1.5 px-2.5 rounded-lg text-xs font-extrabold">Sửa đề</button>
                    </div>
                </div>
            `)
            .join('');
    }

    function openAdminExamEditor(examId) {
        const form = document.getElementById('adminExamEditorForm');
        if (!form) return;
        form.classList.remove('hidden');
        const ex = examId ? state.adminExams.find((e) => e.id === examId) : null;
        document.getElementById('adminEditorHeading').textContent = ex ? `Chỉnh sửa đề: ${ex.id}` : 'Thêm đề Reading mới';
        document.getElementById('adminExamIdInput').value = ex ? ex.id : '';
        document.getElementById('adminExamTitleInput').value = ex ? ex.title : '';
        document.getElementById('adminExamTopicInput').value = ex ? ex.topic : 'Học thuật';
        document.getElementById('adminExamTierSelect').value = String(ex ? ex.rankTier : 1);
        document.getElementById('adminExamParagraphsInput').value = ex ? (ex.paragraphs || []).join('\n\n') : '';
        document.getElementById('adminExamGroupsInput').value = ex ? JSON.stringify(ex.questionGroups || [], null, 2) : '[]';
        document.getElementById('adminExamAnswersInput').value = ex ? JSON.stringify(ex.answers || {}, null, 2) : '{}';
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function closeAdminExamEditor() {
        const form = document.getElementById('adminExamEditorForm');
        if (form) form.classList.add('hidden');
    }

    async function saveAdminExam() {
        const examId = (document.getElementById('adminExamIdInput').value || '').trim();
        let groups, answers;
        try {
            groups = JSON.parse(document.getElementById('adminExamGroupsInput').value || '[]');
            answers = JSON.parse(document.getElementById('adminExamAnswersInput').value || '{}');
        } catch (e) {
            toast('JSON câu hỏi hoặc đáp án không đúng cú pháp.', 'error');
            return;
        }
        const payload = {
            title: document.getElementById('adminExamTitleInput').value.trim(),
            topic: document.getElementById('adminExamTopicInput').value.trim(),
            rankTier: Number(document.getElementById('adminExamTierSelect').value || 1),
            paragraphs: document.getElementById('adminExamParagraphsInput').value,
            questionGroups: groups,
            answers,
        };
        const url = examId ? `/api/admin/arena/exams/${encodeURIComponent(examId)}` : '/api/admin/arena/exams';
        const method = examId ? 'PUT' : 'POST';
        try {
            const res = await fetch(url, {
                method,
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (!res.ok) {
                toast(data.error || 'Không thể lưu đề thi.', 'error');
                return;
            }
            toast(examId ? `Đã cập nhật đề ${examId}!` : `Đã thêm đề mới ${data.exam?.id || ''}!`, 'success');
            closeAdminExamEditor();
            openAdminExamsModal();
        } catch (e) {
            toast('Lỗi kết nối khi lưu đề.', 'error');
        }
    }

    // ---- IN-MATCH READING ROOM & TACTICAL QUESTION RENDERERS ----
    function stopTimer() {
        if (state.timerHandle) {
            clearInterval(state.timerHandle);
            state.timerHandle = null;
        }
    }

    function setActiveQuestion(num) {
        const total = state.exam ? state.exam.totalQuestions : 13;
        const safeNum = Math.max(1, Math.min(total, Number(num) || 1));
        state.activeQuestionNum = safeNum;
        updateMatchProgressUI();
    }

    function updateMatchProgressUI() {
        const answered = Object.values(state.answers).filter((v) => String(v || '').trim() !== '').length;
        const total = state.exam ? state.exam.totalQuestions : 13;
        const cntEl = document.getElementById('arenaAnsweredCount');
        if (cntEl) cntEl.textContent = `${answered}/${total} câu`;
        for (let i = 1; i <= total; i++) {
            const done = String(state.answers[i] || '').trim() !== '';
            const isCur = Number(state.activeQuestionNum) === i;
            const isLinked = state.highlights.some((h) => Number(h.linkedQ) === i);
            const pill = document.getElementById(`arenaNavQ_${i}`);
            if (pill) {
                pill.classList.toggle('is-answered', done);
                pill.classList.toggle('is-current', isCur);
                pill.classList.toggle('is-linked', isLinked);
            }
            const card = document.getElementById(`arenaQItem_${i}`);
            if (card) {
                card.classList.toggle('is-active', isCur);
            }
        }
    }

    function renderGapBody(bodyMarkdown) {
        // Safely escape first, then replace **N** ________ with live <input> controls
        const escaped = esc(bodyMarkdown || '');
        const withInputs = escaped.replace(/\*\*(\d{1,2})\*\*\s*_+/g, (_, numStr) => {
            const n = Number(numStr);
            return `<span class="inline-flex items-center gap-1 mx-0.5 align-baseline"><span class="arena-badge badge-cyan font-mono">${n}</span><input type="text" id="arenaInput_${n}" data-qnum="${n}" onfocus="window.IeltsArena.setActiveQuestion(${n})" oninput="window.IeltsArena.setAnswer(${n}, this.value)" autocomplete="off" spellcheck="false" placeholder="..." class="arena-input w-28 sm:w-32 px-2.5 py-0.5 rounded-lg text-xs sm:text-sm font-extrabold"></span>`;
        });
        return withInputs
            .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
            .replace(/\*(.+?)\*/g, '<i>$1</i>')
            .split('\n')
            .map((line) => {
                const t = line.trim();
                if (!t) return '<div class="h-2"></div>';
                if (t.startsWith('- ')) return `<div class="pl-3 py-1 leading-7">• ${t.slice(2)}</div>`;
                return `<p class="leading-7 py-0.5">${t}</p>`;
            })
            .join('');
    }

    function renderQuestionNavigator(totalQuestions) {
        const navEl = document.getElementById('arenaQuestionNav');
        if (!navEl) return;
        navEl.innerHTML = Array.from({ length: totalQuestions }, (_, idx) => {
            const n = idx + 1;
            return `<button type="button" id="arenaNavQ_${n}" onclick="window.IeltsArena.scrollToQuestion(${n})" class="arena-q-nav-pill w-7 h-7 rounded-lg text-xs font-extrabold font-mono transition-colors">${n}</button>`;
        }).join('');
    }

    function renderQuestions(ex) {
        const qBox = document.getElementById('arenaQuestionsBody');
        if (!qBox || !ex) return;
        qBox.innerHTML = (ex.questionGroups || [])
            .map((g) => {
                let inner = '';
                if (g.type === 'gap') {
                    const firstNum = g.questions && g.questions[0] ? g.questions[0].num : 1;
                    inner = `<div id="arenaQGroup_${firstNum}" class="arena-q-card text-xs sm:text-sm rounded-2xl p-3.5">${renderGapBody(g.bodyMarkdown)}</div>`;
                } else if (g.type === 'tfng' || g.type === 'ynng') {
                    const opts = g.options || ['TRUE', 'FALSE', 'NOT GIVEN'];
                    inner = (g.questions || [])
                        .map((q) => {
                            const isCur = Number(state.activeQuestionNum) === Number(q.num);
                            const curVal = state.answers[q.num] || '';
                            return `
                            <div id="arenaQItem_${q.num}" onclick="window.IeltsArena.setActiveQuestion(${q.num})" class="arena-q-card ${isCur ? 'is-active' : ''} p-3.5 rounded-2xl space-y-2.5">
                                <div class="flex items-start justify-between gap-2">
                                    <div class="text-xs sm:text-sm font-bold" style="color:var(--arena-ink)"><span class="font-extrabold font-mono mr-1.5" style="color:var(--arena-primary)">${q.num}.</span>${escInlineMd(q.prompt)}</div>
                                    <span id="arenaQLinkSlot_${q.num}" class="shrink-0"></span>
                                </div>
                                <div class="flex flex-col gap-1.5">
                                    ${opts
                                        .map((opt) => {
                                            const sel = curVal === opt;
                                            return `<button type="button" data-qopt="${q.num}" data-val="${esc(opt)}" aria-pressed="${sel}" onclick="event.stopPropagation(); window.IeltsArena.pickOption(${q.num}, '${esc(opt)}')" class="arena-q-option ${sel ? 'is-selected' : ''} w-full text-left px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-colors flex items-center gap-2.5"><span class="w-3.5 h-3.5 rounded-full border-2 border-current opacity-70 shrink-0"></span><span>${esc(opt)}</span></button>`;
                                        })
                                        .join('')}
                                </div>
                            </div>`;
                        })
                        .join('');
                } else if (g.type === 'mcq') {
                    inner = (g.questions || [])
                        .map((q) => {
                            const isCur = Number(state.activeQuestionNum) === Number(q.num);
                            const curVal = state.answers[q.num] || '';
                            return `
                            <div id="arenaQItem_${q.num}" onclick="window.IeltsArena.setActiveQuestion(${q.num})" class="arena-q-card ${isCur ? 'is-active' : ''} p-3.5 rounded-2xl space-y-2">
                                <div class="flex items-start justify-between gap-2">
                                    <div class="text-xs sm:text-sm font-bold" style="color:var(--arena-ink)"><span class="font-extrabold font-mono mr-1.5" style="color:var(--arena-primary)">${q.num}.</span>${escInlineMd(q.prompt)}</div>
                                    <span id="arenaQLinkSlot_${q.num}" class="shrink-0"></span>
                                </div>
                                <div class="space-y-1.5">
                                    ${(q.options || [])
                                        .map((o) => {
                                            const sel = curVal === o.key;
                                            return `<button type="button" data-qopt="${q.num}" data-val="${esc(o.key)}" aria-pressed="${sel}" onclick="event.stopPropagation(); window.IeltsArena.pickOption(${q.num}, '${esc(o.key)}')" class="arena-q-option ${sel ? 'is-selected' : ''} w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition-colors"><b class="mr-1.5 font-mono">${esc(o.key)}.</b>${esc(o.text)}</button>`;
                                        })
                                        .join('')}
                                </div>
                            </div>`;
                        })
                        .join('');
                } else if (g.type === 'matching') {
                    const shared = g.sharedOptions || [];
                    const refBox = shared.length
                        ? `<div class="arena-subcard-accent p-3 rounded-2xl space-y-1 text-xs font-semibold" style="color:var(--arena-ink)">
                               ${shared.map((o) => `<div><b class="font-mono" style="color:var(--arena-primary)">${esc(o.key)}.</b> ${esc(o.text)}</div>`).join('')}
                           </div>`
                        : '';
                    const qRows = (g.questions || [])
                        .map((q) => {
                            const isCur = Number(state.activeQuestionNum) === Number(q.num);
                            return `
                            <div id="arenaQItem_${q.num}" onclick="window.IeltsArena.setActiveQuestion(${q.num})" class="arena-q-card ${isCur ? 'is-active' : ''} p-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div class="text-xs sm:text-sm font-bold" style="color:var(--arena-ink)"><span class="font-extrabold font-mono mr-1.5" style="color:var(--arena-primary)">${q.num}.</span>${escInlineMd(q.prompt)} <span id="arenaQLinkSlot_${q.num}" class="ml-1"></span></div>
                                <select id="arenaSelect_${q.num}" onfocus="window.IeltsArena.setActiveQuestion(${q.num})" onchange="window.IeltsArena.setAnswer(${q.num}, this.value)" class="arena-input shrink-0 px-3 py-1.5 rounded-xl text-xs font-extrabold">
                                    <option value="">-- Chọn --</option>
                                    ${shared.map((o) => `<option value="${esc(o.key)}">${esc(o.key)}</option>`).join('')}
                                </select>
                            </div>`;
                        })
                        .join('');
                    inner = refBox + qRows;
                }
                return `
                    <div class="arena-q-group space-y-2.5">
                        <div class="border-l-4 pl-2.5" style="border-color:var(--arena-primary)">
                            <h4 class="text-xs sm:text-sm font-extrabold" style="color:var(--arena-ink)">${esc(g.heading)}</h4>
                            ${g.instruction ? `<p class="text-[11px] font-semibold mt-0.5" style="color:var(--arena-ink-2)">${escInlineMd(g.instruction)}</p>` : ''}
                        </div>
                        <div class="space-y-2">${inner}</div>
                    </div>
                `;
            })
            .join('');
    }

    function renderMatchScreen() {
        const ex = state.exam;
        if (!ex) return;

        const isSoloPractice = !state.isRanked && !state.isLivePvp;
        document.getElementById('arenaMatchTitle').textContent = `Đề ${String(ex.number).padStart(2, '0')}: ${ex.title}`;
        document.getElementById('arenaMatchMeta').textContent = isSoloPractice
            ? `${ex.rankLabel} · Band ${ex.bandTarget} · Tập luyện (0 RP)`
            : `${ex.rankLabel} · Band ${ex.bandTarget} · ${state.isRanked ? 'Đấu Rank 1v1' : 'Tập luyện (0 RP)'} · Đối thủ: ${state.opponent?.name || 'Đối thủ'}`;
        document.getElementById('arenaTimerText').textContent = formatClock(state.timeLeftSec);

        // Render Reading Passage on Warm Academic Paper (#FAF8F3 -> dark stone ink #1C1917)
        const passageEl = document.getElementById('arenaPassageBody');
        if (passageEl) {
            passageEl.innerHTML = (ex.paragraphs || [])
                .map((p) => {
                    const safe = escInlineMd(p);
                    return `<p class="mb-4 text-[#1C1917]">${safe}</p>`;
                })
                .join('');
        }
        applyPassageFontSize();

        renderQuestionNavigator(ex.totalQuestions);
        renderQuestions(ex);
        updateMatchProgressUI();
    }

    function stopProgressPolling() {
        if (state.progressHandle) {
            clearInterval(state.progressHandle);
            state.progressHandle = null;
        }
    }

    function stopQueuePolling() {
        if (state.queueHandle) {
            clearInterval(state.queueHandle);
            state.queueHandle = null;
        }
    }

    function setQueueUI(active, waitSec = 0) {
        const btn = document.getElementById('btnArenaQuickMatch');
        const panel = document.getElementById('arenaQueuePanel');
        const timerEl = document.getElementById('arenaQueueTimer');
        const subEl = document.getElementById('arenaQueueSubtext');
        if (btn) btn.classList.toggle('hidden', active);
        if (panel) panel.classList.toggle('hidden', !active);
        if (timerEl) timerEl.textContent = formatClock(waitSec);
        if (subEl) {
            if (waitSec < 15) subEl.textContent = 'Đang tìm đối thủ cùng bậc Rank...';
            else if (waitSec < 35) subEl.textContent = 'Đang mở rộng phạm vi tìm đối thủ (±1 bậc)...';
            else subEl.textContent = 'Đang mở rộng tìm kiếm toàn sảnh (±2 bậc)...';
        }
    }

    function setReadyModalUI(visible, info = {}) {
        const modal = document.getElementById('arenaReadyModal');
        if (!modal) return;
        modal.classList.toggle('hidden', !visible);
        if (!visible) {
            if (state.readyCheckActive) {
                state.readyCheckActive = false;
                stopTitleFlash();
            }
            return;
        }
        if (!state.readyCheckActive) {
            state.readyCheckActive = true;
            playMatchFoundChime();
            startTitleFlash();
        }
        const rem = Math.max(0, Number(info.remainingSec ?? 15));
        const cdEl = document.getElementById('arenaReadyCountdown');
        const barEl = document.getElementById('arenaReadyBar');
        const meSt = document.getElementById('arenaReadyMeStatus');
        const oppSt = document.getElementById('arenaReadyOppStatus');
        const meSlot = document.getElementById('arenaReadyMeSlot');
        const oppSlot = document.getElementById('arenaReadyOppSlot');
        const accBtn = document.getElementById('btnArenaReadyAccept');

        if (cdEl) cdEl.textContent = `${rem}s`;
        if (barEl) barEl.style.width = `${Math.min(100, Math.round((rem / 15) * 100))}%`;
        if (meSt) {
            meSt.textContent = info.myReady ? '✓ Đã sẵn sàng' : 'Chưa xác nhận';
            meSt.className = 'text-[11px] font-extrabold';
            meSt.style.color = info.myReady ? 'var(--arena-emerald)' : 'var(--arena-ink-2)';
        }
        if (oppSt) {
            oppSt.textContent = info.opponentReady ? '✓ Đã sẵn sàng' : 'Đang chờ...';
            oppSt.className = 'text-[11px] font-extrabold';
            oppSt.style.color = info.opponentReady ? 'var(--arena-emerald)' : 'var(--arena-ink-2)';
        }
        if (meSlot) {
            meSlot.classList.add('arena-subcard');
            meSlot.classList.toggle('arena-subcard-accent', Boolean(info.myReady));
        }
        if (oppSlot) {
            oppSlot.classList.add('arena-subcard');
            oppSlot.classList.toggle('arena-subcard-accent', Boolean(info.opponentReady));
        }
        if (accBtn) {
            accBtn.disabled = Boolean(info.myReady);
            accBtn.textContent = info.myReady ? 'ĐÃ SẴN SÀNG ✓' : 'SẴN SÀNG';
        }
    }

    async function joinQueue(opts = {}) {
        stopQueuePolling();
        const reqMode = opts.mode || (state.loggedIn ? (state.selectedLobbyMode || 'ranked') : 'practice');
        try {
            const res = await fetch('/api/arena/queue/join', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode: reqMode }),
            });
            const data = await res.json();
            if (!res.ok) {
                toast(data.error || 'Không thể vào hàng chờ tìm trận.', 'error');
                return;
            }
            state.queueRoomId = null;
            try { localStorage.setItem('vocabDaily_arenaQueueActive', '1'); } catch (e) {}
            setQueueUI(true, data.waitSec || 0);
            state.queueHandle = setInterval(pollQueueStatus, 1200);
            pollQueueStatus();
        } catch (e) {
            toast('Lỗi kết nối khi tìm trận.', 'error');
        }
    }

    async function cancelQueue() {
        stopQueuePolling();
        setQueueUI(false);
        setReadyModalUI(false);
        state.queueRoomId = null;
        try { localStorage.removeItem('vocabDaily_arenaQueueActive'); } catch (e) {}
        try {
            await fetch('/api/arena/queue/cancel', { method: 'POST', credentials: 'same-origin' });
        } catch (e) {}
    }

    async function pollQueueStatus() {
        try {
            const res = await fetch('/api/arena/queue/status', { credentials: 'same-origin', cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json();
            if (data.state === 'queued') {
                state.queueRoomId = null;
                setReadyModalUI(false);
                setQueueUI(true, data.waitSec || 0);
            } else if (data.state === 'ready_check') {
                state.queueRoomId = data.roomId;
                setReadyModalUI(true, data);
            } else if (data.state === 'matched' && data.matchPayload) {
                stopQueuePolling();
                setQueueUI(false);
                setReadyModalUI(false);
                state.queueRoomId = null;
                enterMatchFromPayload(data.matchPayload);
            } else {
                stopQueuePolling();
                setQueueUI(false);
                setReadyModalUI(false);
                try { localStorage.removeItem('vocabDaily_arenaQueueActive'); } catch (e) {}
            }
        } catch (e) {}
    }

    async function respondReady(accept) {
        if (!state.queueRoomId) return;
        try {
            const res = await fetch('/api/arena/ready', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ roomId: state.queueRoomId, accept: Boolean(accept) }),
            });
            const data = await res.json();
            if (!accept) {
                stopQueuePolling();
                setQueueUI(false);
                setReadyModalUI(false);
                state.queueRoomId = null;
                toast('Bạn đã hủy trận đấu.', 'info');
                return;
            }
            if (data.state === 'matched' && data.matchPayload) {
                stopQueuePolling();
                setQueueUI(false);
                setReadyModalUI(false);
                state.queueRoomId = null;
                enterMatchFromPayload(data.matchPayload);
            } else if (data.state === 'ready_check') {
                setReadyModalUI(true, data);
            }
        } catch (e) {
            toast('Lỗi kết nối khi xác nhận sẵn sàng.', 'error');
        }
    }

    async function pollOpponentProgress() {
        if (!state.matchId) return;
        const answered = Object.values(state.answers || {}).filter((v) => String(v || '').trim() !== '').length;
        try {
            const res = await fetch('/api/arena/match/progress', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ matchId: state.matchId, answeredCount: answered }),
            });
            if (!res.ok) return;
            const data = await res.json();
            if (!data.tracked) return;
            const pill = document.getElementById('arenaOppProgressPill');
            if (pill) {
                pill.classList.remove('hidden');
                pill.textContent = data.opponentSubmitted
                    ? `${data.opponentName}: Đã nộp bài`
                    : `${data.opponentName}: ${data.opponentAnswered}/${data.totalQuestions}`;
            }
            updateOpponentFooterBar(data.opponentName, data.opponentAnswered, data.totalQuestions, data.opponentSubmitted);
            if (state.pendingOpponent && data.finalized && data.finalResult) {
                state.pendingOpponent = false;
                stopProgressPolling();
                renderResultScreen(data.finalResult);
                loadProfile();
                toast('Đối thủ đã hoàn thành! Đã cập nhật kết quả & điểm RP.', 'success');
            } else if (state.pendingOpponent && !data.finalized) {
                const oppScoreEl = document.getElementById('arenaDuelOppScore');
                if (oppScoreEl) oppScoreEl.textContent = `Đang làm (${data.opponentAnswered}/${data.totalQuestions})`;
            }
        } catch (e) {}
    }

    function updateOpponentFooterBar(oppName, oppAnswered, totalQ, submitted = false) {
        const nameEl = document.getElementById('arenaOppFooterName');
        const countEl = document.getElementById('arenaOppFooterCount');
        const barEl = document.getElementById('arenaOppProgressBar');
        const total = Math.max(1, Number(totalQ) || 13);
        const done = submitted ? total : Math.max(0, Math.min(total, Number(oppAnswered) || 0));
        if (nameEl) nameEl.textContent = `Đối thủ: ${oppName || 'Đối thủ'}`;
        if (countEl) countEl.textContent = submitted ? 'Đã nộp ✓' : `${done}/${total}`;
        if (barEl) barEl.style.width = `${Math.round((done / total) * 100)}%`;
    }

    function enterMatchFromPayload(data) {
        stopTimer();
        stopProgressPolling();
        try { localStorage.removeItem('vocabDaily_arenaQueueActive'); } catch (e) {}
        state.matchId = data.matchId;
        state.isRanked = Boolean(data.isRanked);
        state.isLivePvp = Boolean(data.isLivePvp);
        state.exam = data.exam;
        state.opponent = data.opponent || { name: data.opponentName || 'Đối thủ' };
        state.answers = {};
        state.timeLeftSec = Number(data.timeLimitSec) || 1200;
        state.tabSwitches = 0;
        state.submitting = false;
        state.pendingOpponent = false;
        state.activeQuestionNum = 1;
        state.highlights = [];
        state.nextHighlightSeq = 1;
        hideSelectionPopover();
        renderNotesPanel();

        const isSoloPractice = !state.isRanked && !state.isLivePvp;
        const pill = document.getElementById('arenaOppProgressPill');
        const oppFooterWrap = document.getElementById('arenaOppFooterWrap');
        if (isSoloPractice) {
            if (pill) pill.classList.add('hidden');
            if (oppFooterWrap) oppFooterWrap.classList.add('hidden');
        } else {
            if (pill) {
                pill.textContent = `${state.opponent.name}: 0/${data.exam?.totalQuestions || 13}`;
                pill.classList.remove('hidden');
            }
            if (oppFooterWrap) oppFooterWrap.classList.remove('hidden');
            updateOpponentFooterBar(state.opponent.name, 0, data.exam?.totalQuestions || 13, false);
        }

        if (data.practiceReason) toast(data.practiceReason, 'info');
        renderMatchScreen();
        restoreMatchAnswersDraft(state.matchId);
        setView('arenaMatchView');

        if (!isSoloPractice) {
            state.progressHandle = setInterval(pollOpponentProgress, 4000);
        }
        state.timerHandle = setInterval(() => {
            state.timeLeftSec = Math.max(0, state.timeLeftSec - 1);
            const el = document.getElementById('arenaTimerText');
            if (el) {
                el.textContent = formatClock(state.timeLeftSec);
                el.classList.toggle('text-rose-500', state.timeLeftSec <= 120);
            }
            if (state.timeLeftSec <= 0) {
                stopTimer();
                toast('Hết 20 phút — Hệ thống đang tự động nộp bài!', 'info');
                submitMatch(true);
            }
        }, 1000);
    }

    async function startMatch(opts = {}) {
        try {
            const res = await fetch('/api/arena/start', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    examId: opts.examId || '',
                    rankKey: opts.rankKey || '',
                    mode: opts.mode || 'ranked',
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                toast(data.error || 'Không thể bắt đầu trận đấu.', 'error');
                return;
            }
            enterMatchFromPayload(data);
        } catch (e) {
            toast('Lỗi kết nối khi tìm trận Đấu trường.', 'error');
        }
    }

    async function submitMatch(isAuto = false) {
        if (!state.matchId || state.submitting) return;
        if (!isAuto) {
            const answered = Object.values(state.answers).filter((v) => String(v || '').trim() !== '').length;
            const total = state.exam ? state.exam.totalQuestions : 13;
            const ok = await openArenaDialog({
                mode: 'confirm',
                title: 'Nộp bài Đấu trường',
                message: answered < total
                    ? `Bạn mới làm ${answered}/${total} câu. Bạn có chắc chắn muốn nộp bài ngay không?`
                    : 'Xác nhận nộp bài và chấm điểm trận Đấu trường?',
                confirmText: 'Nộp bài',
                danger: answered < total,
            });
            if (!ok) return;
        }
        state.submitting = true;
        stopTimer();
        try {
            const res = await fetch('/api/arena/submit', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    matchId: state.matchId,
                    answers: state.answers,
                    tabSwitches: state.tabSwitches,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                toast(data.error || 'Không thể nộp bài.', 'error');
                state.submitting = false;
                return;
            }
            clearMatchAnswersDraft(state.matchId);
            renderResultScreen(data);
            setView('arenaResultView');
            loadProfile();
        } catch (e) {
            toast('Lỗi kết nối khi nộp bài.', 'error');
            state.submitting = false;
        }
    }

    function formatDateShort(tsSec) {
        if (!tsSec) return '';
        try {
            const d = new Date(Number(tsSec) * 1000);
            const dd = String(d.getDate()).padStart(2, '0');
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const hh = String(d.getHours()).padStart(2, '0');
            const mi = String(d.getMinutes()).padStart(2, '0');
            return `${dd}/${mm} · ${hh}:${mi}`;
        } catch (e) {
            return '';
        }
    }

    function renderHistoryList(matches) {
        const listEl = document.getElementById('arenaHistoryList');
        const countEl = document.getElementById('arenaHistoryCount');
        if (!listEl) return;
        const rows = Array.isArray(matches) ? matches : [];
        if (countEl) countEl.textContent = `${rows.length} trận`;

        if (!state.loggedIn) {
            listEl.innerHTML = '<div class="text-center py-6 text-xs font-semibold" style="color:var(--arena-ink-2)">Đăng nhập để lưu lịch sử đấu và xem lại giải thích từng đề.</div>';
            return;
        }
        if (!rows.length) {
            listEl.innerHTML = '<div class="text-center py-6 text-xs font-semibold" style="color:var(--arena-ink-2)">Chưa có trận đấu nào. Bấm "TÌM TRẬN NGAY" để bắt đầu!</div>';
            return;
        }

        const outcomeStyles = {
            win: { label: 'THẮNG', cls: 'arena-badge badge-emerald' },
            tie_win: { label: 'THẮNG HÒA', cls: 'arena-badge badge-cyan' },
            draw: { label: 'HÒA', cls: 'arena-badge badge-gold' },
            tie_loss: { label: 'THUA HÒA', cls: 'arena-badge badge-crimson' },
            loss: { label: 'THUA', cls: 'arena-badge badge-crimson' },
        };

        listEl.innerHTML = rows.map((m) => {
            const st = outcomeStyles[m.outcome] || { label: 'XONG', cls: 'arena-badge badge-muted' };
            const rpDelta = Number(m.rpDelta || 0);
            const rpStr = m.isRanked ? `${rpDelta > 0 ? '+' : ''}${rpDelta} RP` : 'Tập luyện';
            const rpTone = rpDelta > 0 ? 'var(--arena-emerald)' : (rpDelta < 0 ? 'var(--arena-crimson)' : 'var(--arena-ink-2)');
            const title = m.examTitle || m.examId || 'Đề Reading';
            return `
                <div class="arena-subcard p-3 rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-left">
                    <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="${st.cls}">${st.label}</span>
                            <span class="text-xs font-extrabold truncate" style="color:var(--arena-ink)">${esc(title)}</span>
                            ${m.bandTarget ? `<span class="arena-badge badge-cyan font-mono">Band ${esc(m.bandTarget)}</span>` : ''}
                        </div>
                        <div class="text-[11px] font-semibold flex flex-wrap items-center gap-x-2.5 gap-y-0.5" style="color:var(--arena-ink-2)">
                            <span>Điểm: <b class="font-mono" style="color:var(--arena-ink)">${m.correctCount}/${m.totalQuestions}</b> vs ${esc(m.ghostName || 'Đối thủ')} (${m.ghostCorrect}/${m.totalQuestions})</span>
                            <span class="font-mono">${formatClock(m.durationSec)}</span>
                            <span class="font-extrabold font-mono" style="color:${rpTone}">${rpStr}</span>
                            <span>${formatDateShort(m.submittedAt)}</span>
                        </div>
                    </div>
                    <button type="button" onclick="window.IeltsArena.openMatchReview(${Number(m.id)})"
                        class="arena-btn-secondary px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition shrink-0">
                        Xem lại &amp; Giải thích
                    </button>
                </div>
            `;
        }).join('');
    }

    async function openMatchReview(matchId) {
        try {
            const res = await fetch(`/api/arena/history/${encodeURIComponent(matchId)}`, {
                credentials: 'same-origin',
                cache: 'no-store',
            });
            const data = await res.json();
            if (!res.ok) {
                toast(data.error || 'Không thể tải lịch sử trận đấu.', 'error');
                return;
            }
            renderResultScreen(data, { fromHistory: true });
            setView('arenaResultView');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (e) {
            toast('Lỗi kết nối khi tải chi tiết trận đấu.', 'error');
        }
    }

    function renderReviewPassage(exam, highlightParaIdx = null, highlightQuote = '') {
        const titleEl = document.getElementById('arenaResPassageTitle');
        const bodyEl = document.getElementById('arenaResPassageBody');
        if (!bodyEl) return;
        const paras = (exam && Array.isArray(exam.paragraphs)) ? exam.paragraphs : [];
        if (titleEl) {
            titleEl.textContent = exam && exam.title ? `Bài đọc: ${exam.title}` : 'Bài đọc gốc';
        }
        if (!paras.length) {
            bodyEl.innerHTML = '<p class="text-xs text-[#57534E]">Không có dữ liệu bài đọc cho trận này.</p>';
            return;
        }
        // Rendered inside #arenaResPassagePane (warm #FAF8F3 academic reading paper)
        bodyEl.innerHTML = paras.map((p, idx) => {
            const isTarget = highlightParaIdx === idx;
            let htmlText = escInlineMd(p);
            if (isTarget && highlightQuote) {
                const mdQuote = escInlineMd(highlightQuote);
                const rawQuote = esc(highlightQuote);
                const matchStr = (mdQuote && htmlText.includes(mdQuote))
                    ? mdQuote
                    : ((rawQuote && htmlText.includes(rawQuote)) ? rawQuote : '');
                if (matchStr) {
                    htmlText = htmlText.replace(
                        matchStr,
                        `<mark class="arena-hl arena-hl-yellow font-bold px-1 rounded">${matchStr}</mark>`
                    );
                }
            }
            return `
                <div id="arenaResPara_${idx}" class="p-3.5 rounded-xl border transition ${isTarget ? 'border-amber-500 bg-amber-100/75 ring-2 ring-amber-400/50' : 'border-[#D6D0C4] bg-[#F5F1E8]'}">
                    <div class="text-[10px] font-extrabold uppercase tracking-wider ${isTarget ? 'text-amber-900' : 'text-[#57534E]'} mb-1">Đoạn ${idx + 1}</div>
                    <p class="leading-relaxed text-[#1C1917]">${htmlText}</p>
                </div>
            `;
        }).join('');
    }

    function renderReviewList() {
        const reviewEl = document.getElementById('arenaResReviewList');
        const headingEl = document.getElementById('arenaResReviewHeading');
        if (!reviewEl) return;
        const details = state.lastReviewDetails || [];
        const filter = state.reviewFilter || 'all';
        const filtered = details.filter((d) => {
            if (filter === 'wrong') return !d.isCorrect;
            if (filter === 'correct') return d.isCorrect;
            return true;
        });

        const wrongCount = details.filter((d) => !d.isCorrect).length;
        const okCount = details.length - wrongCount;
        if (headingEl) {
            headingEl.textContent = `Giải thích chi tiết (${okCount}/${details.length} đúng)`;
        }

        document.querySelectorAll('[data-review-filter]').forEach((btn) => {
            const active = btn.getAttribute('data-review-filter') === filter;
            btn.classList.add('arena-tab-btn');
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', String(active));
        });

        if (!filtered.length) {
            reviewEl.innerHTML = `<div class="text-center py-6 text-xs font-bold" style="color:var(--arena-ink-2)">${filter === 'wrong' ? 'Tuyệt vời! Bạn không sai câu nào trong đề này.' : 'Không có câu nào trong mục lọc này.'}</div>`;
            return;
        }

        reviewEl.innerHTML = filtered.map((d) => {
            const badge = d.isCorrect
                ? '<span class="arena-badge badge-emerald">✓ Đúng</span>'
                : '<span class="arena-badge badge-crimson">✕ Sai</span>';
            const hasEvidence = d.evidenceParagraphIndex !== null && d.evidenceParagraphIndex !== undefined;
            const evidenceBtn = hasEvidence
                ? `<button type="button" onclick="window.IeltsArena.jumpToEvidence(${Number(d.num)})" class="arena-btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition">Xem dẫn chứng (${esc(d.evidenceParagraphLabel || ('Đoạn ' + (Number(d.evidenceParagraphIndex) + 1)))})</button>`
                : '';
            return `
                <div id="arenaResQ_${Number(d.num)}" class="arena-review-card ${d.isCorrect ? 'is-correct' : 'is-wrong'} p-4 rounded-xl space-y-2 text-left">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            <span class="text-xs font-extrabold font-mono" style="color:var(--arena-ink)">Câu ${d.num}</span>
                            ${badge}
                        </div>
                        ${evidenceBtn}
                    </div>
                    ${d.questionPrompt ? `<div class="text-xs font-semibold leading-snug" style="color:var(--arena-ink)">${esc(d.questionPrompt)}</div>` : ''}
                    <div class="arena-subcard flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold rounded-lg px-3 py-2">
                        <span style="color:var(--arena-ink-2)">Bạn chọn: <b class="font-mono" style="color:${d.isCorrect ? 'var(--arena-emerald)' : 'var(--arena-crimson)'}">${esc(d.userAnswer || '(bỏ trống)')}</b></span>
                        <span style="color:var(--arena-ink-2)">Đáp án chuẩn: <b class="font-mono" style="color:var(--arena-gold)">${esc(d.correctAnswer)}</b></span>
                    </div>
                    ${d.explanationVi ? `<div class="text-xs leading-relaxed" style="color:var(--arena-ink-2)"><span class="font-extrabold" style="color:var(--arena-gold)">Giải thích:</span> ${esc(d.explanationVi)}</div>` : ''}
                    ${d.evidenceQuote ? `<div class="arena-subcard-accent text-[11px] border-l-2 px-3 py-1.5 rounded-r-lg italic" style="border-left-color:var(--arena-primary);color:var(--arena-ink)">“${esc(d.evidenceQuote)}”</div>` : ''}
                </div>
            `;
        }).join('');
    }

    function hideBackToQBtn() {
        state.lastEvidenceQNum = null;
        const btn = document.getElementById('btnArenaBackToQ');
        if (btn) btn.classList.add('hidden');
    }

    function jumpBackToReviewQ() {
        const qNum = state.lastEvidenceQNum;
        hideBackToQBtn();
        if (!qNum) return;
        const card = document.getElementById(`arenaResQ_${qNum}`);
        if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            flashElement(card);
        }
    }

    function jumpToEvidence(questionNum) {
        const qNum = Number(questionNum);
        const d = (state.lastReviewDetails || []).find((x) => Number(x.num) === qNum);
        if (!d || d.evidenceParagraphIndex === null || d.evidenceParagraphIndex === undefined) return;
        renderReviewPassage(state.lastReviewExam, Number(d.evidenceParagraphIndex), d.evidenceQuote || '');
        const el = document.getElementById(`arenaResPara_${Number(d.evidenceParagraphIndex)}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        state.lastEvidenceQNum = qNum;
        const backBtn = document.getElementById('btnArenaBackToQ');
        if (backBtn) {
            backBtn.textContent = `↩ Về câu ${qNum}`;
            backBtn.classList.remove('hidden');
        }
    }

    function renderTypeBreakdown(details) {
        const box = document.getElementById('arenaResTypeBreakdown');
        if (!box) return;
        const buckets = [
            { key: 'tfng', label: 'TFNG / YNNG', match: (t) => t === 'tfng' || t === 'ynng', correct: 0, total: 0 },
            { key: 'gap', label: 'Điền từ', match: (t) => t === 'gap', correct: 0, total: 0 },
            { key: 'mcqm', label: 'Trắc nghiệm / Nối', match: (t) => t === 'mcq' || t === 'matching', correct: 0, total: 0 },
        ];
        (details || []).forEach((d) => {
            const t = String(d.questionType || '').toLowerCase();
            const b = buckets.find((x) => x.match(t));
            if (b) {
                b.total += 1;
                if (d.isCorrect) b.correct += 1;
            }
        });
        const active = buckets.filter((b) => b.total > 0);
        if (!active.length) {
            box.classList.add('hidden');
            box.innerHTML = '';
            return;
        }
        box.innerHTML = active.map((b) => {
            const pct = Math.round((b.correct / b.total) * 100);
            const badgeCls = pct >= 80
                ? 'badge-emerald'
                : pct >= 50
                    ? 'badge-gold'
                    : 'badge-crimson';
            return `
                <div class="arena-subcard px-3 py-2 rounded-xl flex items-center justify-between gap-2">
                    <span class="text-[11px] font-extrabold truncate" style="color:var(--arena-ink)">${esc(b.label)}</span>
                    <span class="arena-badge ${badgeCls} font-mono shrink-0">${b.correct}/${b.total} (${pct}%)</span>
                </div>
            `;
        }).join('');
        box.classList.remove('hidden');
    }

    function setReviewFilter(mode) {
        state.reviewFilter = mode || 'all';
        renderReviewList();
    }

    function renderResultScreen(data, opts = {}) {
        const g = data.grading || { correctCount: 0, totalQuestions: 13, scorePct: 0, details: [] };
        const out = data.outcome || { outcome: 'draw', rpDelta: 0, speedBonus: 0, streakBonus: 0 };
        const opp = data.opponent || { name: 'Đối thủ', correctCount: 0, durationSec: 900 };
        const match = data.match || { durationSec: 0, isRanked: false };
        const rank = data.rank || state.rank || { label: 'Đồng', key: 'bronze' };
        const exam = data.exam || state.exam || null;

        state.lastReviewExam = exam;
        state.lastReviewDetails = g.details || [];
        state.reviewFilter = 'all';

        const outcomeMeta = {
            win: { title: 'CHIẾN THẮNG!', cls: 'text-emerald-400 drop-shadow-[0_0_22px_rgba(16,185,129,0.55)]' },
            tie_win: { title: 'THẮNG HÒA NHỜ TỐC ĐỘ!', cls: 'text-amber-300 drop-shadow-[0_0_20px_rgba(245,158,11,0.5)]' },
            draw: { title: 'HÒA TUYỆT ĐỐI', cls: 'text-sky-300 drop-shadow-[0_0_18px_rgba(56,189,248,0.45)]' },
            tie_loss: { title: 'THUA HÒA DO THỜI GIAN', cls: 'text-rose-400 drop-shadow-[0_0_18px_rgba(255,70,85,0.45)]' },
            loss: { title: 'THẤT BẠI', cls: 'text-rose-500 drop-shadow-[0_0_22px_rgba(255,59,92,0.55)]' },
            pending: { title: 'ĐÃ NỘP BÀI · ĐANG CHỜ ĐỐI THỦ...', cls: 'text-sky-300 drop-shadow-[0_0_18px_rgba(56,189,248,0.45)]' },
        }[out.outcome] || { title: 'HOÀN THÀNH', cls: 'arena-rank-title-gold' };

        state.pendingOpponent = Boolean(data.pendingOpponent);
        if (!state.pendingOpponent) {
            stopProgressPolling();
        } else if (!state.progressHandle) {
            state.progressHandle = setInterval(pollOpponentProgress, 3000);
        }

        const prevRankKey = state.rank ? state.rank.key : 'bronze';
        const prevDiv = state.rank ? (state.rank.division || '') : 'III';
        const prevLabel = state.rank ? (state.rank.divisionLabel || state.rank.label) : 'Đồng III';

        const rankUpEl = document.getElementById('arenaRankUpBanner');
        if (rankUpEl) {
            const promoted = !opts.fromHistory && match.isRanked && out.rpDelta > 0 && (rank.key !== prevRankKey || (rank.division || '') !== prevDiv);
            if (promoted) {
                const newLabel = rank.divisionLabel || rank.label;
                rankUpEl.textContent = `THĂNG HẠNG: ${prevLabel.toUpperCase()} → ${newLabel.toUpperCase()}!`;
                rankUpEl.classList.remove('hidden');
            } else {
                rankUpEl.classList.add('hidden');
            }
        }

        applyRankAtmosphere(rank.key || 'bronze');
        const resEmblem = document.getElementById('arenaResEmblem');
        if (resEmblem) resEmblem.innerHTML = emblemSvg(rank.key || 'bronze', 96);

        const titleEl = document.getElementById('arenaResTitle');
        if (titleEl) {
            titleEl.textContent = opts.fromHistory ? `XEM LẠI · ${outcomeMeta.title}` : outcomeMeta.title;
            titleEl.className = `text-2xl sm:text-3xl font-extrabold tracking-wide ${outcomeMeta.cls}`;
        }

        const examMetaEl = document.getElementById('arenaResExamMeta');
        if (examMetaEl) {
            examMetaEl.textContent = exam && exam.title
                ? `${exam.title}${exam.bandTarget ? ' · Band ' + exam.bandTarget : ''}`
                : '';
        }

        const rpSign = out.rpDelta > 0 ? `+${out.rpDelta}` : String(out.rpDelta);
        const rpParts = [];
        if (match.isRanked) {
            rpParts.push(`${rpSign} RP`);
            if (out.speedBonus > 0) rpParts.push(`thưởng nộp sớm +${out.speedBonus}`);
            if (out.streakBonus > 0) rpParts.push(`chuỗi thắng +${out.streakBonus}`);
            if (out.antiFarmCapped) rpParts.push('giới hạn chống farm đề dưới bậc');
            if (out.tabPenaltyApplied) rpParts.push('giảm 50% do chuyển tab nhiều');
        } else {
            rpParts.push('Chế độ Tập luyện (0 RP)');
        }
        document.getElementById('arenaResRpSummary').textContent = `${rpParts.join(' · ')} · Band trận này: ${Number(data.matchBand || 5.0).toFixed(1)} · Bậc hiện tại: ${rank.divisionLabel || rank.label}`;

        document.getElementById('arenaDuelYouScore').textContent = `${g.correctCount}/${g.totalQuestions} câu (${g.scorePct}%)`;
        document.getElementById('arenaDuelYouTime').textContent = `Thời gian: ${formatClock(match.durationSec)}`;
        document.getElementById('arenaDuelOppName').textContent = opp.name;
        document.getElementById('arenaDuelOppScore').textContent = data.pendingOpponent
            ? `Đang làm (${opp.answeredCount || 0}/${g.totalQuestions})`
            : `${opp.correctCount}/${g.totalQuestions} câu`;
        document.getElementById('arenaDuelOppTime').textContent = data.pendingOpponent
            ? 'Tự cập nhật RP ngay khi đối thủ nộp bài'
            : `Thời gian: ${formatClock(opp.durationSec)}`;

        hideBackToQBtn();
        renderReviewPassage(exam, null, '');
        renderTypeBreakdown(g.details || []);
        renderReviewList();
    }

    // ---- 4-COLOR HIGHLIGHTER & WARM PAPER NOTES ----
    function hideSelectionPopover() {
        const pop = document.getElementById('arenaSelectionPopover');
        if (pop) pop.classList.add('hidden');
        const revPop = document.getElementById('arenaReviewSavePopover');
        if (revPop) revPop.classList.add('hidden');
    }

    function getPassageSelectionRange() {
        const passageEl = document.getElementById('arenaPassageBody');
        const sel = window.getSelection ? window.getSelection() : null;
        if (!passageEl || !sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
        const range = sel.getRangeAt(0);
        if (!passageEl.contains(range.commonAncestorContainer)) return null;
        const text = String(sel.toString() || '').trim();
        if (!text) return null;
        return { range, text, sel };
    }

    function wrapRangeWithMarks(range, hlId, color) {
        const passageEl = document.getElementById('arenaPassageBody');
        if (!passageEl) return false;
        const textNodes = [];
        const walker = document.createTreeWalker(passageEl, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
            if (!node.nodeValue || !node.nodeValue.trim()) continue;
            if (range.intersectsNode(node)) {
                textNodes.push(node);
            }
        }
        if (!textNodes.length) return false;
        textNodes.forEach((tn) => {
            const startOffset = tn === range.startContainer ? range.startOffset : 0;
            const endOffset = tn === range.endContainer ? range.endOffset : tn.nodeValue.length;
            if (endOffset <= startOffset) return;
            const target = tn.splitText(startOffset);
            target.splitText(endOffset - startOffset);
            const mark = document.createElement('mark');
            mark.className = `arena-hl arena-hl-${color}`;
            mark.dataset.hlId = hlId;
            mark.title = 'Bấm để sửa ghi chú, gắn câu hỏi hoặc xóa bôi';
            mark.addEventListener('click', (ev) => {
                ev.stopPropagation();
                editHighlightItem(hlId);
            });
            target.parentNode.insertBefore(mark, target);
            mark.appendChild(target);
        });
        return true;
    }

    async function createHighlightFromSelection(color = 'yellow', askNote = false, askLink = false) {
        const info = getPassageSelectionRange();
        if (!info) {
            toast('Hãy bôi đen một đoạn chữ trong bài đọc trước.', 'info');
            return null;
        }
        const hlId = `hl_${state.nextHighlightSeq++}`;
        const ok = wrapRangeWithMarks(info.range, hlId, color);
        info.sel.removeAllRanges();
        hideSelectionPopover();
        if (!ok) return null;

        let note = '';
        let linkedQ = null;
        const maxQ = state.exam ? state.exam.totalQuestions : 13;
        if (askNote) {
            const input = await openArenaDialog({
                mode: 'prompt',
                title: 'Ghi chú đoạn đánh dấu',
                message: 'Nhập ghi chú ngắn cho đoạn vừa bôi màu:',
                placeholder: 'Ví dụ: Paraphrase cho câu 4...',
                defaultValue: '',
                confirmText: 'Lưu ghi chú',
            });
            if (input !== null) note = input.trim().slice(0, 240);
        }
        if (askLink) {
            const qRaw = await openArenaDialog({
                mode: 'prompt',
                inputType: 'number',
                min: 1,
                max: maxQ,
                title: 'Gắn liên kết câu hỏi',
                message: `Nhập số thứ tự câu hỏi muốn gắn (1–${maxQ}):`,
                defaultValue: String(state.activeQuestionNum || 1),
                confirmText: 'Gắn câu',
            });
            const qNum = Number(qRaw);
            if (qRaw !== null && Number.isInteger(qNum) && qNum >= 1 && qNum <= maxQ) linkedQ = qNum;
        }

        const item = { id: hlId, color, text: info.text.slice(0, 140), note, linkedQ };
        state.highlights.push(item);
        syncHighlightBadges();
        renderNotesPanel();
        return item;
    }

    async function editHighlightItem(hlId) {
        const item = state.highlights.find((h) => h.id === hlId);
        if (!item) return;
        const maxQ = state.exam ? state.exam.totalQuestions : 13;
        const action = await openArenaDialog({
            mode: 'prompt',
            title: 'Chỉnh sửa đoạn đánh dấu',
            message: `Đoạn đã bôi: "${item.text}"\nCâu liên kết: ${item.linkedQ ? 'Câu ' + item.linkedQ : '(chưa gắn)'}\nNhập ghi chú mới (gõ "xoa" để bỏ bôi, hoặc "#4" để gắn câu 4):`,
            defaultValue: item.note || '',
            placeholder: 'Ghi chú, "#4" hoặc "xoa"...',
            confirmText: 'Cập nhật',
        });
        if (action === null) return;
        const trimmed = action.trim();
        if (trimmed.toLowerCase() === 'xoa' || trimmed.toLowerCase() === 'xóa') {
            removeHighlight(hlId);
            return;
        }
        const mLink = trimmed.match(/^#(\d{1,2})$/);
        if (mLink) {
            const qNum = Number(mLink[1]);
            if (qNum >= 1 && qNum <= maxQ) {
                item.linkedQ = qNum;
                syncHighlightBadges();
                renderNotesPanel();
                toast(`Đã gắn đoạn đánh dấu với Câu ${qNum}.`, 'success');
                return;
            }
        }
        item.note = trimmed.slice(0, 240);
        syncHighlightBadges();
        renderNotesPanel();
    }

    function removeHighlight(hlId) {
        document.querySelectorAll(`mark[data-hl-id="${hlId}"]`).forEach((mark) => {
            const parent = mark.parentNode;
            while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
            mark.remove();
        });
        state.highlights = state.highlights.filter((h) => h.id !== hlId);
        syncHighlightBadges();
        renderNotesPanel();
    }

    function clearAllHighlights() {
        [...state.highlights].forEach((h) => removeHighlight(h.id));
    }

    function flashElement(el) {
        if (!el) return;
        el.classList.add('arena-flash-ring', 'arena-flash-target');
        setTimeout(() => el.classList.remove('arena-flash-ring', 'arena-flash-target'), 1200);
    }

    function jumpToHighlight(hlId) {
        const mark = document.querySelector(`mark[data-hl-id="${hlId}"]`);
        if (mark) {
            mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
            flashElement(mark);
        }
    }

    function syncHighlightBadges() {
        state.highlights.forEach((h) => {
            const tip = [
                h.linkedQ ? `Liên kết Câu ${h.linkedQ}` : '',
                h.note ? `Ghi chú: ${h.note}` : '',
                'Bấm để sửa/xóa',
            ].filter(Boolean).join(' · ');
            document.querySelectorAll(`mark[data-hl-id="${h.id}"]`).forEach((m) => {
                m.title = tip;
                m.classList.toggle('has-note', Boolean(h.note));
            });
        });

        const total = state.exam ? state.exam.totalQuestions : 13;
        for (let q = 1; q <= total; q++) {
            const slot = document.getElementById(`arenaQLinkSlot_${q}`);
            if (!slot) continue;
            const linked = state.highlights.find((h) => Number(h.linkedQ) === q);
            if (linked) {
                slot.innerHTML = `<button type="button" onclick="event.stopPropagation(); window.IeltsArena.jumpToHighlight('${esc(linked.id)}')" title="Nhảy tới đoạn đã đánh dấu trong bài đọc" class="arena-badge badge-cyan cursor-pointer">← Đoạn đánh dấu</button>`;
            } else {
                slot.innerHTML = '';
            }
        }
        updateMatchProgressUI();
    }

    function renderNotesPanel() {
        const panel = document.getElementById('arenaNotesPanel');
        const list = document.getElementById('arenaNotesList');
        const cnt = document.getElementById('arenaNotesCount');
        if (!panel || !list) return;
        if (cnt) cnt.textContent = String(state.highlights.length);
        if (!state.highlights.length) {
            panel.classList.add('hidden');
            list.innerHTML = '';
            return;
        }
        panel.classList.remove('hidden');
        const colorDot = { yellow: '#fef08a', green: '#bbf7d0', blue: '#bfdbfe', pink: '#fbcfe8' };
        // Sits on the warm #FAF8F3 academic paper pane -> dark stone #1C1917 / #57534E ink
        list.innerHTML = state.highlights
            .map((h) => {
                const linkBtn = h.linkedQ
                    ? `<button type="button" onclick="window.IeltsArena.scrollToQuestion(${Number(h.linkedQ)})" class="px-2 py-0.5 rounded-full bg-amber-200/80 hover:bg-amber-300/80 border border-amber-500/40 text-amber-950 text-[10px] font-extrabold">→ Câu ${Number(h.linkedQ)}</button>`
                    : `<button type="button" onclick="window.IeltsArena.linkHighlightToQuestion('${esc(h.id)}')" class="px-2 py-0.5 rounded-full bg-[#EFECE4] hover:bg-[#E5E0D4] border border-[#D6D0C4] text-[#57534E] text-[10px] font-bold">↗ Gắn câu</button>`;
                return `
                    <div class="arena-paper-note p-2.5 rounded-xl flex items-start justify-between gap-2 text-xs">
                        <div class="min-w-0 space-y-0.5 cursor-pointer" onclick="window.IeltsArena.jumpToHighlight('${esc(h.id)}')">
                            <div class="flex items-center gap-1.5">
                                <span class="w-2.5 h-2.5 rounded-full shrink-0 border border-stone-500/50" style="background:${colorDot[h.color] || '#fef08a'}"></span>
                                <span class="font-bold text-[#1C1917] truncate">"${esc(h.text)}"</span>
                            </div>
                            ${h.note ? `<div class="text-[11px] font-semibold text-[#57534E] pl-4">${esc(h.note)}</div>` : ''}
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            ${linkBtn}
                            <button type="button" onclick="window.IeltsArena.editHighlightItem('${esc(h.id)}')" class="px-1.5 py-0.5 rounded bg-[#EFECE4] hover:bg-[#E5E0D4] border border-[#D6D0C4] text-[10px] font-bold text-[#1C1917]">Sửa</button>
                            <button type="button" onclick="window.IeltsArena.removeHighlight('${esc(h.id)}')" class="px-1.5 py-0.5 rounded bg-rose-100 hover:bg-rose-200 border border-rose-300 text-[10px] font-bold text-rose-800" aria-label="Xóa đánh dấu">×</button>
                        </div>
                    </div>
                `;
            })
            .join('');
    }

    document.addEventListener('mouseup', () => {
        const pop = document.getElementById('arenaSelectionPopover');
        const revPop = document.getElementById('arenaReviewSavePopover');
        const info = getPassageSelectionRange();
        if (info && pop) {
            if (revPop) revPop.classList.add('hidden');
            const rect = info.range.getBoundingClientRect();
            pop.classList.remove('hidden');
            const popW = pop.offsetWidth || 240;
            const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left + rect.width / 2 - popW / 2));
            const top = Math.max(12, rect.top - 48);
            pop.style.left = `${left}px`;
            pop.style.top = `${top}px`;
            return;
        }
        if (pop) pop.classList.add('hidden');

        // Post-match Review passage word selection -> show "+ Lưu từ vào Sổ tay"
        const resPassage = document.getElementById('arenaResPassageBody');
        const sel = window.getSelection ? window.getSelection() : null;
        if (revPop && resPassage && sel && sel.rangeCount > 0 && !sel.isCollapsed) {
            const range = sel.getRangeAt(0);
            const txt = String(sel.toString() || '').trim();
            if (txt && resPassage.contains(range.commonAncestorContainer)) {
                const rect = range.getBoundingClientRect();
                revPop.classList.remove('hidden');
                const popW = revPop.offsetWidth || 180;
                const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left + rect.width / 2 - popW / 2));
                const top = Math.max(12, rect.top - 46);
                revPop.style.left = `${left}px`;
                revPop.style.top = `${top}px`;
                return;
            }
        }
        if (revPop) revPop.classList.add('hidden');
    });

    async function saveSelectedPassageWord() {
        const selObj = window.getSelection ? window.getSelection() : null;
        const sel = selObj ? String(selObj.toString() || '').trim() : '';
        const clean = sel.replace(/[^a-zA-Z\s'-]/g, '').trim();
        if (!clean || clean.length < 2 || clean.length > 50) {
            toast('Hãy bôi đen 1 từ hoặc cụm từ tiếng Anh trong bài đọc trước.', 'info');
            return;
        }

        // Capture sentence context before modal steals focus/selection
        let sentenceCtx = '';
        try {
            const anchorText = selObj && selObj.anchorNode ? (selObj.anchorNode.textContent || '') : '';
            const paraEl = selObj && selObj.anchorNode && selObj.anchorNode.parentElement
                ? selObj.anchorNode.parentElement.closest('p')
                : null;
            const paraText = (paraEl ? paraEl.textContent : anchorText).replace(/\s+/g, ' ').trim();
            if (paraText) {
                const sentences = paraText.split(/(?<=[.!?])\s+/);
                const hit = sentences.find((s) => s.toLowerCase().includes(clean.toLowerCase()));
                sentenceCtx = (hit || paraText).slice(0, 220);
            }
        } catch (e) {}

        const useWindowDeck = typeof window.vocabDeck !== 'undefined' && Array.isArray(window.vocabDeck);
        let deckList = null;
        if (useWindowDeck) {
            deckList = window.vocabDeck;
        } else {
            try {
                const raw = localStorage.getItem(DECK_STORAGE_KEY);
                const parsed = raw ? JSON.parse(raw) : [];
                deckList = Array.isArray(parsed) ? parsed : [];
            } catch (e) {
                toast('Không thể đọc bộ nhớ sổ tay trình duyệt.', 'error');
                return;
            }
        }

        if (deckList.some((w) => String(w.word || '').toLowerCase() === clean.toLowerCase())) {
            toast(`"${clean}" đã có trong sổ tay của bạn.`, 'info');
            return;
        }

        hideSelectionPopover();
        const meaningRaw = await openArenaDialog({
            mode: 'prompt',
            title: `Lưu từ "${clean}" vào Sổ tay`,
            message: sentenceCtx
                ? `Ngữ cảnh: "${sentenceCtx}"\nNhập nghĩa tiếng Việt ngắn gọn (hoặc nhấn Enter để lưu):`
                : `Nhập nghĩa tiếng Việt ngắn gọn cho "${clean}" (hoặc nhấn Enter để lưu):`,
            defaultValue: '',
            placeholder: 'Ví dụ: bền vững, khai thác...',
            confirmText: 'Lưu từ',
        });
        if (meaningRaw === null) return;

        const meaning = meaningRaw.trim() || `Từ lưu từ Đấu trường IELTS (${state.exam ? state.exam.title : 'Reading'})`;
        const nextId = deckList.reduce((m, w) => Math.max(m, Number(w.id) || 0), 0) + 1;
        const newEntry = {
            id: nextId,
            word: clean,
            pos: 'n',
            phonetic: '',
            meaning,
            example: sentenceCtx,
            topic: 'Đấu trường IELTS',
            mastery: 0,
            masteryStreak: 0,
            lastReviewedAt: 0,
            nextReviewAt: 0,
            wrongCount: 0,
            reviewCount: 0,
            addedAt: Date.now(),
        };
        deckList.unshift(newEntry);

        if (useWindowDeck) {
            if (typeof window.saveDeckToStorage === 'function') window.saveDeckToStorage();
            toast(`Đã lưu "${clean}" vào Sổ tay (Cấp 0)!`, 'success');
        } else {
            try {
                localStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(deckList));
                toast(`Đã lưu "${clean}" vào Sổ tay (Cấp 0)!`, 'success');
            } catch (e) {
                toast('Không thể lưu từ vào bộ nhớ trình duyệt.', 'error');
                return;
            }
            if (state.loggedIn) {
                try {
                    const stRes = await fetch('/api/vocab/state', { credentials: 'same-origin', cache: 'no-store' });
                    if (stRes.ok) {
                        const stData = await stRes.json();
                        const remoteState = (stData && stData.state && typeof stData.state === 'object') ? stData.state : {};
                        const remoteDeck = Array.isArray(remoteState.deck) ? remoteState.deck : null;
                        if (remoteDeck && remoteDeck.length > 0) {
                            if (!remoteDeck.some((w) => String(w.word || '').toLowerCase() === clean.toLowerCase())) {
                                const rNextId = remoteDeck.reduce((m, w) => Math.max(m, Number(w.id) || 0), 0) + 1;
                                const mergedDeck = [{ ...newEntry, id: rNextId }, ...remoteDeck];
                                try {
                                    localStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(mergedDeck));
                                } catch (e) {}
                                await fetch('/api/vocab/state', {
                                    method: 'PUT',
                                    credentials: 'same-origin',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ ...remoteState, deck: mergedDeck }),
                                });
                            }
                        } else {
                            await fetch('/api/vocab/state', {
                                method: 'PUT',
                                credentials: 'same-origin',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ ...remoteState, deck: deckList }),
                            });
                        }
                    }
                } catch (e) {}
            }
        }
    }

    function hydrateStudyBridgePill() {
        const pill = document.getElementById('arenaStudyDuePill');
        if (!pill) return;
        let dueCount = 0;
        try {
            const raw = localStorage.getItem(DECK_STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : null;
            if (Array.isArray(parsed)) {
                const now = Date.now();
                dueCount = parsed.filter((w) => {
                    if (!w || typeof w !== 'object' || w.dormant) return false;
                    const lvl = Number(w.mastery !== undefined ? w.mastery : w.level) || 0;
                    if (lvl < 1) return false;
                    const nextAt = Number(w.nextReviewAt !== undefined ? w.nextReviewAt : w.nextReview) || 0;
                    return nextAt <= now;
                }).length;
            }
        } catch (e) {
            dueCount = 0;
        }
        if (dueCount > 0) {
            pill.textContent = `${dueCount} từ đến hạn`;
            pill.classList.remove('hidden');
        } else {
            pill.textContent = '';
            pill.classList.add('hidden');
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        initArenaTheme();
        hydrateStudyBridgePill();
        if (state.pendingInviteId) {
            switchRightTab('friends');
        }
        if (document.getElementById('arenaHeroEmblem')) {
            setView('arenaLobbyView');
            loadProfile();
        }
    });

    window.addEventListener('focus', hydrateStudyBridgePill);
    window.addEventListener('storage', (e) => {
        if (!e || !e.key || e.key === DECK_STORAGE_KEY) {
            hydrateStudyBridgePill();
        }
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden && state.matchId && !state.submitting) {
            state.tabSwitches += 1;
            if (state.tabSwitches >= 3) {
                toast(`Cảnh báo rời tab lần ${state.tabSwitches}: rời tab quá 3 lần sẽ bị giảm 50% RP trận này.`, 'error');
            }
        }
    });

    document.addEventListener('keydown', (e) => {
        if (!state.matchId || state.submitting) return;
        if (e.altKey && ['1', '2', '3', '4'].includes(e.key)) {
            const colors = { '1': 'yellow', '2': 'green', '3': 'blue', '4': 'pink' };
            e.preventDefault();
            createHighlightFromSelection(colors[e.key], false, false);
        }
    });

    function downloadRankShareCard() {
        const rank = state.rank || { key: 'bronze', divisionLabel: 'Đồng III', tier: 1 };
        const prof = state.profile || { rp: 0, bandEstimate: 5.0, wins: 0, matchesPlayed: 0 };
        const meta = window.RankEmblems ? window.RankEmblems.meta(rank.key) : { name: 'ĐỒNG', color: '#D97706' };
        const fullRankName = `${meta.name}${rank.division ? ' ' + rank.division : ''}`;

        const canvas = document.createElement('canvas');
        canvas.width = 1200;
        canvas.height = 630;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Tactical obsidian-navy esports backdrop
        ctx.fillStyle = '#070B14';
        ctx.fillRect(0, 0, 1200, 630);
        const grad = ctx.createRadialGradient(310, 315, 20, 310, 315, 360);
        grad.addColorStop(0, meta.glow || 'rgba(56, 189, 248, 0.4)');
        grad.addColorStop(1, 'rgba(7, 11, 20, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1200, 630);

        // Border frame
        ctx.strokeStyle = meta.color || '#38BDF8';
        ctx.lineWidth = 4;
        ctx.strokeRect(24, 24, 1152, 582);

        // Right-side typography
        ctx.fillStyle = '#38BDF8';
        ctx.font = '800 24px sans-serif';
        ctx.fillText('VOCABDAILY · IELTS READING ARENA', 540, 140);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 72px sans-serif';
        ctx.fillText(fullRankName, 540, 235);

        ctx.fillStyle = meta.color || '#F59E0B';
        ctx.font = '800 42px monospace';
        ctx.fillText(`${Number(prof.rp || 0).toLocaleString('en-US')} RP   ·   BAND ${Number(prof.bandEstimate || 5.0).toFixed(1)}`, 540, 310);

        ctx.fillStyle = '#CBD5E1';
        ctx.font = '700 26px sans-serif';
        ctx.fillText(`Thắng ${prof.wins || 0}/${prof.matchesPlayed || 0} trận · Chuỗi thắng ${prof.winStreak || 0}`, 540, 385);

        if (state.userId) {
            ctx.fillStyle = '#122036';
            ctx.fillRect(540, 435, 480, 58);
            ctx.strokeStyle = '#2D527C';
            ctx.lineWidth = 2;
            ctx.strokeRect(540, 435, 480, 58);
            ctx.fillStyle = '#FBBF24';
            ctx.font = '800 22px monospace';
            ctx.fillText(`THÁCH ĐẤU · ID #${state.userId}`, 566, 472);

            ctx.fillStyle = '#94A3B8';
            ctx.font = '600 18px monospace';
            ctx.fillText(`${window.location.host}/arena?invite=${state.userId}`, 540, 535);
        }

        // Draw SVG Rank Emblem onto left side
        const rawSvg = emblemSvg(rank.key, 320);
        const svgStr = rawSvg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
        const img = new Image();
        img.onload = () => {
            ctx.drawImage(img, 145, 155, 320, 320);
            const a = document.createElement('a');
            a.download = `vocabdaily-rank-${rank.key}.png`;
            a.href = canvas.toDataURL('image/png');
            a.click();
            toast('Đã tải ảnh khoe Rank (PNG)!', 'success');
        };
        img.onerror = () => {
            const a = document.createElement('a');
            a.download = `vocabdaily-rank-${rank.key}.png`;
            a.href = canvas.toDataURL('image/png');
            a.click();
            toast('Đã tải ảnh khoe Rank (PNG)!', 'success');
        };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
    }

    function copyChallengeLink() {
        const baseUrl = `${window.location.origin}/arena`;
        const shareUrl = state.userId ? `${baseUrl}?invite=${state.userId}` : baseUrl;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(shareUrl)
                .then(() => toast(state.userId ? `Đã sao chép link thách đấu (#${state.userId})!` : 'Đã sao chép link Đấu trường!', 'success'))
                .catch(() => toast(shareUrl, 'info'));
        } else {
            toast(shareUrl, 'info');
        }
    }

    function initChallengeInviteFromUrl() {
        try {
            const params = new URLSearchParams(window.location.search || '');
            const inviteId = String(params.get('invite') || '').replace(/[^0-9]/g, '');
            if (!inviteId) return;
            state.pendingInviteId = inviteId;
            switchRightTab('friends');
            const input = document.getElementById('arenaFriendIdInput');
            if (input && !input.value) input.value = inviteId;
            const banner = document.getElementById('arenaInviteBanner');
            const textEl = document.getElementById('arenaInviteBannerText');
            if (banner && textEl) {
                textEl.textContent = `Người chơi #${inviteId} gửi lời mời thách đấu IELTS Reading & kết bạn Duo!`;
                banner.classList.remove('hidden');
            }
        } catch (e) {}
    }

    function acceptChallengeInvite() {
        const inviteId = state.pendingInviteId || '';
        if (!inviteId) return;
        if (!state.loggedIn) {
            window.location.href = `/?auth=login&next=${encodeURIComponent('/arena?invite=' + inviteId)}`;
            return;
        }
        switchRightTab('friends');
        const input = document.getElementById('arenaFriendIdInput');
        if (input) input.value = inviteId;
        sendFriendRequest();
        const banner = document.getElementById('arenaInviteBanner');
        if (banner) banner.classList.add('hidden');
    }

    function syncFullModeButtons() {
        const isFull = document.body.classList.contains('arena-is-full');
        ['btnArenaFullMode', 'btnArenaReviewFullMode'].forEach((id) => {
            const btn = document.getElementById(id);
            if (!btn) return;
            btn.setAttribute('aria-pressed', isFull ? 'true' : 'false');
            btn.textContent = isFull ? '⤢ Thu gọn' : '⛶ Toàn màn hình';
        });
    }

    function toggleFullMode(forceVal = null) {
        const next = forceVal !== null ? Boolean(forceVal) : !document.body.classList.contains('arena-is-full');
        document.body.classList.toggle('arena-is-full', next);
        syncFullModeButtons();
        try {
            if (next && document.documentElement.requestFullscreen && !document.fullscreenElement) {
                document.documentElement.requestFullscreen().catch(() => {});
            } else if (!next && document.fullscreenElement && document.exitFullscreen) {
                document.exitFullscreen().catch(() => {});
            }
        } catch (e) {}
    }

    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement && document.body.classList.contains('arena-is-full')) {
            document.body.classList.remove('arena-is-full');
            syncFullModeButtons();
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'f' && e.key !== 'F') return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = ((document.activeElement && document.activeElement.tagName) || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        const matchVis = !document.getElementById('arenaMatchView')?.classList.contains('hidden');
        const resVis = !document.getElementById('arenaResultView')?.classList.contains('hidden');
        if (matchVis || resVis) {
            e.preventDefault();
            toggleFullMode();
        }
    });

    function resumePendingMatchOrQueue() {
        try {
            const raw = sessionStorage.getItem('vocabDaily_pendingMatch');
            if (raw) {
                sessionStorage.removeItem('vocabDaily_pendingMatch');
                const payload = JSON.parse(raw);
                if (payload && payload.matchId && payload.exam) {
                    setTimeout(() => enterMatchFromPayload(payload), 60);
                    return;
                }
            }
            if (localStorage.getItem('vocabDaily_arenaQueueActive') === '1') {
                setQueueUI(true, 0);
                state.queueHandle = setInterval(pollQueueStatus, 1200);
                pollQueueStatus();
            }
        } catch (e) {}
    }

    initChallengeInviteFromUrl();
    window.addEventListener('DOMContentLoaded', resumePendingMatchOrQueue);

    window.IeltsArena = {
        switchLobbyView,
        switchLobbySubView: switchLobbyView,
        selectLobbyMode,
        startSelectedMode,
        switchRightTab,
        renderRankQuests,
        setActiveQuestion,
        downloadRankShareCard,
        copyChallengeLink,
        acceptChallengeInvite,
        openMatchReview,
        setReviewFilter,
        jumpToEvidence,
        jumpBackToReviewQ,
        toggleFullMode,
        joinQueue,
        cancelQueue,
        respondReady,
        openRulesModal() {
            const m = document.getElementById('arenaRulesModal');
            if (m) m.classList.remove('hidden');
        },
        closeRulesModal() {
            const m = document.getElementById('arenaRulesModal');
            if (m) m.classList.add('hidden');
        },
        switchLeaderboardTab,
        refreshLeaderboard: loadLeaderboard,
        sendFriendRequest,
        respondFriend,
        removeFriend,
        copyMyFriendId,
        challengeFriend,
        openAdminExamsModal,
        closeAdminExamsModal,
        openAdminExamEditor,
        closeAdminExamEditor,
        saveAdminExam,
        onEnterTab() {
            if (state.matchId && !state.submitting) {
                setView('arenaMatchView');
                return;
            }
            setView('arenaLobbyView');
            loadProfile();
        },
        setRankFilter,
        adjustPassageFont,
        toggleArenaTheme,
        startMatch,
        submitMatch,
        setAnswer(num, val) {
            state.activeQuestionNum = Number(num) || state.activeQuestionNum;
            state.answers[num] = String(val || '').trim();
            saveMatchAnswersDraft();
            updateMatchProgressUI();
        },
        pickOption(num, val) {
            state.activeQuestionNum = Number(num) || state.activeQuestionNum;
            state.answers[num] = val;
            document.querySelectorAll(`[data-qopt="${num}"]`).forEach((btn) => {
                const active = btn.dataset.val === val;
                btn.classList.toggle('is-selected', active);
                btn.setAttribute('aria-pressed', String(active));
            });
            saveMatchAnswersDraft();
            updateMatchProgressUI();
        },
        scrollToQuestion(num) {
            const total = state.exam ? state.exam.totalQuestions : 13;
            const safeNum = Math.max(1, Math.min(total, Number(num) || 1));
            state.activeQuestionNum = safeNum;
            updateMatchProgressUI();
            const target = document.getElementById(`arenaQItem_${safeNum}`) || document.getElementById(`arenaInput_${safeNum}`);
            if (target) {
                target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                flashElement(target);
                if (target.tagName === 'INPUT') target.focus();
            }
        },
        stepQuestion(delta) {
            const total = state.exam ? state.exam.totalQuestions : 13;
            const next = Math.max(1, Math.min(total, (state.activeQuestionNum || 1) + Number(delta || 0)));
            this.scrollToQuestion(next);
        },
        applyHighlight(color) {
            createHighlightFromSelection(color || 'yellow', false, false);
        },
        applyHighlightWithNote() {
            createHighlightFromSelection('yellow', true, false);
        },
        applyHighlightAndLink() {
            createHighlightFromSelection('blue', false, true);
        },
        async linkHighlightToQuestion(hlId) {
            const item = state.highlights.find((h) => h.id === hlId);
            if (!item) return;
            const maxQ = state.exam ? state.exam.totalQuestions : 13;
            const qRaw = await openArenaDialog({
                mode: 'prompt',
                inputType: 'number',
                min: 1,
                max: maxQ,
                title: 'Gắn liên kết câu hỏi',
                message: `Gắn liên kết tới câu hỏi số mấy (1–${maxQ})?`,
                defaultValue: String(item.linkedQ || state.activeQuestionNum || 1),
                confirmText: 'Gắn câu',
            });
            const qNum = Number(qRaw);
            if (qRaw !== null && Number.isInteger(qNum) && qNum >= 1 && qNum <= maxQ) {
                item.linkedQ = qNum;
                syncHighlightBadges();
                renderNotesPanel();
                toast(`Đã gắn đoạn đánh dấu với Câu ${qNum}.`, 'success');
            }
        },
        editHighlightItem,
        removeHighlight,
        clearAllHighlights,
        jumpToHighlight,
        async exitMatchToLobby() {
            if (state.matchId && !state.submitting) {
                const ok = await openArenaDialog({
                    mode: 'confirm',
                    title: 'Thoát khỏi trận đấu?',
                    message: 'Bạn đang trong trận Đấu trường. Thoát ra sẽ hủy lượt này — bạn có chắc muốn thoát?',
                    confirmText: 'Thoát trận',
                    danger: true,
                });
                if (!ok) return;
            }
            clearMatchAnswersDraft(state.matchId);
            stopTimer();
            stopProgressPolling();
            stopQueuePolling();
            setQueueUI(false);
            setReadyModalUI(false);
            state.matchId = null;
            state.submitting = false;
            state.pendingOpponent = false;
            toggleFullMode(false);
            setView('arenaLobbyView');
            loadProfile();
        },
        saveSelectedPassageWord,
        hydrateStudyBridgePill,
    };
})();
