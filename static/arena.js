/**
 * VocabDaily — IELTS Reading Solo Rank Arena (36 Standardized Exams, 8 Rank Tiers incl. Top-100 Immortal)
 * Zero inline scripts; all dynamic text escaped via esc().
 */
(function () {
    'use strict';

    const DEFAULT_DOC_TITLE = document.title || 'IELTS Reading Arena | VocabDaily';
    const THEME_KEY = 'vocabdaily_arena_theme';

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
        leaderboard: [],
        tierLeaderboard: [],
        lbTab: 'tier', // 'tier' | 'global'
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

    // In-app Jade-White dialog modal (replaces all native window.confirm / window.prompt)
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
            ? 'px-5 py-2 rounded-xl bg-[#D91B42] hover:bg-[#BE123C] text-white text-xs font-extrabold transition-colors'
            : 'px-5 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-extrabold transition-colors';

        if (isPrompt && inputWrap && inputEl) {
            inputWrap.classList.remove('hidden');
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
            // Crisp 3-note ascending Jade-bell arpeggio (C5 -> E5 -> G5)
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
                    btn.classList.toggle('bg-[#0D9488]', active);
                    btn.classList.toggle('text-white', active);
                    btn.classList.toggle('border-[#0D9488]', active);
                    btn.classList.toggle('bg-white', !active);
                    btn.classList.toggle('text-neutral-700', !active);
                });
            });
            if (restored > 0) {
                updateMatchProgressUI();
                toast(`Đã khôi phục ${restored} đáp án đã lưu của trận này.`, 'info');
            }
        } catch (e) {}
    }

    function renderTierInfoCard(tierKey) {
        const card = document.getElementById('arenaTierInfoCard');
        if (!card) return;
        if (!tierKey || state.selectedTierInfoKey === tierKey) {
            state.selectedTierInfoKey = null;
            card.classList.add('hidden');
            card.innerHTML = '';
            return;
        }
        const tier = (state.tiers || []).find((t) => t.key === tierKey);
        if (!tier) return;
        state.selectedTierInfoKey = tierKey;
        const meta = window.RankEmblems ? window.RankEmblems.meta(tier.key) : { name: tier.label, color: '#D97706' };
        const rpRange = tier.key === 'immortal'
            ? 'Top 100 toàn server · ≥ 2000 RP'
            : (tier.maxRp == null ? '2000+ RP' : `${tier.minRp} – ${tier.maxRp} RP`);
        const diffDesc = TIER_DIFFICULTY_INFO[tier.key] || 'Đề IELTS Reading tiêu chuẩn 20 phút · 13 câu.';
        card.innerHTML = `
            <div class="flex items-start gap-3 min-w-0">
                <div class="shrink-0">${emblemSvg(tier.key, 44)}</div>
                <div class="space-y-1 min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="text-xs sm:text-sm font-extrabold" style="color:${meta.color}">${esc(meta.name)}</span>
                        <span class="px-2 py-0.5 rounded-md bg-[#E6F4F0] border border-[#B6DCD3] text-[10px] font-extrabold text-[#0F766E] font-mono">Band ${esc(tier.band || '5.0+')}</span>
                        <span class="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-400/50 text-[10px] font-extrabold text-[#D97706] font-mono">${esc(rpRange)}</span>
                    </div>
                    <p class="text-xs font-semibold text-[#335450] leading-relaxed">${esc(diffDesc)}</p>
                </div>
            </div>
            <button type="button" onclick="window.IeltsArena.setRankFilter('')" aria-label="Đóng thông tin bậc Rank" class="w-7 h-7 rounded-lg bg-white hover:bg-[#E6F4F0] border border-[#B6DCD3] text-[#335450] text-xs font-extrabold shrink-0">✕</button>
        `;
        card.classList.remove('hidden');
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
        if (window.RankEmblems && typeof window.RankEmblems.render === 'function') {
            return window.RankEmblems.render(rankKey, size, extraClass);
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
            state.profile = data.profile || {};
            state.rank = data.rank || { key: 'bronze', label: '🥉 Đồng', tier: 1, band: '4.5–5.0', minRp: 0, maxRp: 199 };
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
            renderFriends();
        } catch (e) {}
    }

    function renderLobby() {
        const prof = state.profile || { rp: 0, bandEstimate: 5.0, matchesPlayed: 0, wins: 0, winStreak: 0, globalRank: null };
        const rank = state.rank || { label: '🥉 Đồng', band: '4.5–5.0', minRp: 0, maxRp: 199, key: 'bronze' };

        const elLabel = document.getElementById('arenaRankLabel');
        const elRp = document.getElementById('arenaRankRp');
        const elBand = document.getElementById('arenaBandEst');
        const elStats = document.getElementById('arenaStatsText');
        const elBar = document.getElementById('arenaRpBar');
        const elNext = document.getElementById('arenaNextTierText');
        const elGuestNotice = document.getElementById('arenaGuestNotice');

        applyRankAtmosphere(rank.key);
        const heroEmblem = document.getElementById('arenaHeroEmblem');
        if (heroEmblem) heroEmblem.innerHTML = emblemSvg(rank.key, 148);
        const miniEmblem = document.getElementById('hudMiniEmblem');
        if (miniEmblem) miniEmblem.innerHTML = emblemSvg(rank.key, 34);
        const hudPill = document.getElementById('hudPlayerPill');
        if (hudPill) hudPill.textContent = `${prof.rp} RP`;
        const tierTag = document.getElementById('arenaHeroTierTag');
        const divSuffix = rank.division ? ` ${rank.division}` : '';
        const cleanRankName = (window.RankEmblems ? window.RankEmblems.meta(rank.key).name : rank.label) + divSuffix;
        if (tierTag) tierTag.textContent = `TIER ${rank.tier || 1} / 8${rank.division ? ` · BẬC ${rank.division}` : ''}`;

        if (elLabel) elLabel.textContent = cleanRankName;
        if (elRp) elRp.textContent = `${prof.rp} RP`;
        if (elBand) elBand.textContent = `Band ${Number(prof.bandEstimate || 5.0).toFixed(1)}`;
        if (elStats) {
            const rankPosText = prof.globalRank ? `Hạng #${prof.globalRank}` : 'Chưa xếp hạng';
            elStats.textContent = `${rankPosText} · ${prof.matchesPlayed} trận · ${prof.wins} thắng · Chuỗi thắng ${prof.winStreak}`;
        }
        if (elGuestNotice) elGuestNotice.classList.toggle('hidden', state.loggedIn);
        const quickBtn = document.getElementById('btnArenaQuickMatch');
        if (quickBtn) {
            quickBtn.textContent = state.loggedIn ? 'TÌM TRẬN RANK · 20:00' : 'LUYỆN TẬP THỬ · 20:00 (0 RP)';
        }

        // Render 8-Tier Rank Ladder Showcase (with III -> II -> I sub-division info)
        const ladderEl = document.getElementById('arenaTierLadder');
        if (ladderEl && state.tiers.length) {
            ladderEl.innerHTML = state.tiers
                .map((t) => {
                    const isCur = t.key === rank.key;
                    const meta = window.RankEmblems ? window.RankEmblems.meta(t.key) : { name: t.label, color: '#D97706' };
                    const hasDivs = t.tier <= 6;
                    const rpRange = t.key === 'immortal' ? 'Top 100 · 2000+' : (t.maxRp == null ? '2000+ RP' : `${t.minRp}–${t.maxRp} RP`);
                    const divHint = isCur && rank.division ? `Đang ở ${rank.division}` : (hasDivs ? 'III · II · I' : 'Đỉnh cao');
                    return `
                        <button type="button" onclick="window.IeltsArena.setRankFilter('${esc(t.key)}')" class="tier-card ${isCur ? 'is-current' : ''} p-3 flex flex-col items-center text-center gap-1">
                            ${emblemSvg(t.key, 56)}
                            <div class="text-[11px] font-extrabold tracking-tight" style="color:${meta.color}">${esc(meta.name)}</div>
                            <div class="text-[10px] font-extrabold ${isCur ? 'text-[#D97706]' : 'text-[#335450]'} font-mono">${esc(divHint)}</div>
                            <div class="text-[10px] font-bold text-[#64827E] font-mono">${esc(rpRange)}</div>
                        </button>
                    `;
                })
                .join('');
        }

        renderHistoryList(prof.recentMatches || []);

        if (elBar && elNext) {
            if (rank.key === 'immortal') {
                elBar.style.width = '100%';
                elNext.textContent = 'Bạn đang ở Top 100 Immortal toàn server!';
            } else if (rank.divMaxRp == null) {
                elBar.style.width = '100%';
                elNext.textContent = 'Đạt Top 100 điểm cao nhất toàn server để lên bậc IMMORTAL';
            } else {
                const dMin = Number(rank.divMinRp != null ? rank.divMinRp : rank.minRp);
                const dMax = Number(rank.divMaxRp != null ? rank.divMaxRp : rank.maxRp);
                const span = Math.max(1, (dMax + 1) - dMin);
                const pct = Math.min(100, Math.max(0, Math.round(((prof.rp - dMin) / span) * 100)));
                elBar.style.width = `${pct}%`;
                const nextName =
                    rank.division === 'III'
                        ? `${window.RankEmblems ? window.RankEmblems.meta(rank.key).name : rank.label} II`
                        : rank.division === 'II'
                            ? `${window.RankEmblems ? window.RankEmblems.meta(rank.key).name : rank.label} I`
                            : 'bậc Rank tiếp theo';
                elNext.textContent = `Còn ${Math.max(0, (dMax + 1) - prof.rp)} RP để lên ${nextName} (${prof.rp - dMin}/${span} RP)`;
            }
        }

        // Render rank filter pills
        const filterBox = document.getElementById('arenaRankFilters');
        if (filterBox) {
            const pills = [{ key: 'ALL', label: `Tất cả (${state.exams.length})` }].concat(
                state.tiers.map((t) => ({
                    key: t.key,
                    label: `${t.label} (${state.exams.filter((e) => e.rankKey === t.key).length})`,
                }))
            );
            filterBox.innerHTML = pills
                .map((p) => {
                    const active = state.selectedRankFilter === p.key;
                    const cls = active
                        ? 'bg-[#0D9488] text-white border-[#0D9488]'
                        : 'bg-white text-[#335450] border-[#273046] hover:border-[#0D9488]';
                    return `<button type="button" onclick="window.IeltsArena.setRankFilter('${esc(p.key)}')" class="px-3.5 py-1.5 rounded-lg border text-xs font-extrabold whitespace-nowrap transition-colors ${cls}">${esc(p.label)}</button>`;
                })
                .join('');
        }

        renderExamGrid();
    }

    function renderExamGrid() {
        const grid = document.getElementById('arenaExamGrid');
        if (!grid) return;
        const list =
            state.selectedRankFilter === 'ALL'
                ? state.exams
                : state.exams.filter((e) => e.rankKey === state.selectedRankFilter);
        if (!list.length) {
            grid.innerHTML = '<div class="col-span-full text-center py-8 text-sm font-bold text-[#557470]">Chưa có đề nào trong bậc này.</div>';
            return;
        }
        grid.innerHTML = list
            .map((ex) => {
                const playedBadge = ex.playedRanked
                    ? '<span class="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-400/40 text-emerald-800 text-[10px] font-extrabold">Đã đánh Rank</span>'
                    : '<span class="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-400/40 text-amber-800 text-[10px] font-extrabold">Tính RP</span>';
                const btnLabel = ex.playedRanked ? 'Luyện lại (0 RP)' : 'Vào trận Rank · 20p';
                const modeArg = ex.playedRanked ? 'practice' : 'ranked';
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
                            <h4 class="text-sm font-extrabold text-[#0F2926] leading-snug">Đề ${String(ex.number).padStart(2, '0')}: ${esc(ex.title)}</h4>
                            <p class="text-[11px] font-semibold text-[#557470]">${esc(ex.topic)} · ${ex.wordCount} từ · ${ex.totalQuestions} câu · 20 phút</p>
                        </div>
                        <div class="flex items-center gap-2 pt-1">
                            <button type="button" onclick="window.IeltsArena.startMatch({ examId: '${esc(ex.id)}', mode: '${modeArg}' })"
                                class="flex-1 py-2.5 px-3 rounded-xl ${ex.playedRanked ? 'bg-[#1E263B] hover:bg-[#2A3552] text-[#1E3A38] border border-[#B6DCD3]' : 'bg-[#FF3B5C] hover:bg-[#E11D48] text-[#0F2926]'} text-xs font-extrabold transition-colors">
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
            box.innerHTML = `<div class="text-center py-8 px-2 text-xs font-bold text-[#557470]">${state.lbTab === 'tier' ? 'Ghế Top 1 bậc này đang trống — đánh 1 trận để ghi tên đầu tiên!' : 'Ghế Top 1 đang trống — đánh 1 trận Rank để mở màn mùa giải!'}</div>`;
            return;
        }
        box.innerHTML = rows
            .map((r, idx) => {
                const pos = state.lbTab === 'tier' ? idx + 1 : r.rankPos;
                const isMe = state.userId && Number(r.userId) === Number(state.userId);
                const meta = window.RankEmblems ? window.RankEmblems.meta(r.rankKey) : { name: r.rankLabel, color: '#D97706' };
                return `
                    <div class="rounded-xl px-2.5 py-2 border ${isMe ? 'bg-amber-50 border-amber-400/60' : 'bg-[#F2FAF8] border-[#CBE5DF]'} flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2 min-w-0">
                            <span class="w-6 text-[11px] font-extrabold font-mono ${pos <= 3 ? 'text-[#D97706]' : 'text-[#557470]'} shrink-0">#${pos}</span>
                            ${emblemSvg(r.rankKey, 26)}
                            <div class="min-w-0">
                                <div class="text-xs font-extrabold text-[#0F2926] truncate">${esc(r.displayName)}${isMe ? ' (Bạn)' : ''}</div>
                                <div class="text-[10px] font-bold truncate" style="color:${meta.color}">${esc(r.divisionLabel || meta.name)}</div>
                            </div>
                        </div>
                        <div class="text-right shrink-0">
                            <div class="text-xs font-extrabold text-[#D97706] font-mono">${r.rp} RP</div>
                            <div class="text-[10px] font-bold text-[#557470]">${r.wins}W</div>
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
            b.classList.toggle('bg-[#0D9488]', active);
            b.classList.toggle('text-white', active);
            b.classList.toggle('text-[#335450]', !active);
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
            body.innerHTML = '<div class="text-center py-8 px-2 text-xs font-bold text-[#557470]">Đăng nhập để xem mã ID và kết bạn đấu Duo.</div>';
            return;
        }

        const parts = [];
        if (incoming.length) {
            parts.push(`<div class="space-y-1.5"><div class="text-[11px] font-extrabold text-amber-800">Lời mời kết bạn (${incoming.length})</div>${incoming.map((u) => `
                <div class="rounded-xl p-2.5 bg-amber-50 border border-amber-400/40 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                        <div class="text-xs font-extrabold text-[#0F2926] truncate">${esc(u.displayName)} <span class="text-[#557470] font-mono">#${u.userId}</span></div>
                        <div class="text-[10px] font-bold text-amber-800">${esc(u.divisionLabel)} · ${u.rp} RP</div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="window.IeltsArena.respondFriend(${u.userId}, true)" class="px-2 py-1 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-extrabold">Nhận</button>
                        <button type="button" onclick="window.IeltsArena.respondFriend(${u.userId}, false)" class="px-2 py-1 rounded-lg bg-[#E6F4F0] text-[#335450] text-[11px] font-extrabold">✕</button>
                    </div>
                </div>
            `).join('')}</div>`);
        }

        if (friends.length) {
            parts.push(`<div class="space-y-1.5"><div class="text-[11px] font-extrabold text-[#557470]">Danh sách bạn bè</div>${friends.map((u) => `
                <div class="rounded-xl p-2.5 bg-[#F2FAF8] border border-[#CBE5DF] flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                        ${emblemSvg(u.rankKey, 28)}
                        <div class="min-w-0">
                            <div class="text-xs font-extrabold text-[#0F2926] truncate">${esc(u.displayName)} <span class="text-[#64827E] font-mono">#${u.userId}</span></div>
                            <div class="text-[10px] font-bold text-[#557470]">${esc(u.divisionLabel)} · ${u.rp} RP</div>
                        </div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="window.IeltsArena.challengeFriend(${Number(u.userId)})" class="px-2 py-1 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-[10px] font-extrabold transition-colors">Thách đấu</button>
                        <button type="button" onclick="window.IeltsArena.removeFriend(${u.userId})" title="Hủy kết bạn" aria-label="Hủy kết bạn" class="px-1.5 py-0.5 rounded text-[#64827E] hover:text-rose-700 text-xs font-extrabold">✕</button>
                    </div>
                </div>
            `).join('')}</div>`);
        } else if (!incoming.length) {
            parts.push('<div class="text-center py-6 px-2 text-xs font-bold text-[#557470]">Chưa có bạn bè nào. Nhập mã ID ở trên để kết bạn!</div>');
        }

        if (outgoing.length) {
            parts.push(`<div class="space-y-1 pt-1"><div class="text-[10px] font-bold text-[#64827E]">Đã gửi lời mời (${outgoing.length}): ${outgoing.map((u) => `#${u.userId}`).join(', ')}</div></div>`);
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
                <div class="rounded-xl p-3.5 bg-[#F2FAF8] border border-[#CBE5DF] flex flex-col justify-between gap-2.5">
                    <div>
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-[11px] font-extrabold text-[#D97706]">${esc(ex.rankLabel || '')} · Band ${esc(ex.bandTarget)}</span>
                            <span class="text-[10px] font-mono text-[#557470]">${esc(ex.id)} · ${ex.totalQuestions} câu</span>
                        </div>
                        <div class="text-xs sm:text-sm font-extrabold text-[#0F2926] mt-1">${esc(ex.title)}</div>
                        <div class="text-[11px] text-[#557470] mt-0.5">${esc(ex.topic)} · ${ex.wordCount || 0} từ</div>
                    </div>
                    <div class="flex items-center gap-2">
                        <button type="button" onclick="window.IeltsArena.closeAdminExamsModal(); window.IeltsArena.startMatch({ examId: '${esc(ex.id)}', mode: 'practice' })" class="flex-1 py-1.5 px-2.5 rounded-lg bg-[#D91B42] hover:bg-[#BE123C] text-white text-xs font-extrabold">Test đề</button>
                        <button type="button" onclick="window.IeltsArena.openAdminExamEditor('${esc(ex.id)}')" class="flex-1 py-1.5 px-2.5 rounded-lg bg-[#E6F4F0] hover:bg-[#D1ECE5] border border-[#B6DCD3] text-[#1E3A38] text-xs font-extrabold">Sửa đề</button>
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

    function stopTimer() {
        if (state.timerHandle) {
            clearInterval(state.timerHandle);
            state.timerHandle = null;
        }
    }

    function updateMatchProgressUI() {
        const answered = Object.values(state.answers).filter((v) => String(v || '').trim() !== '').length;
        const total = state.exam ? state.exam.totalQuestions : 13;
        const cntEl = document.getElementById('arenaAnsweredCount');
        if (cntEl) cntEl.textContent = `${answered}/${total} câu`;
        for (let i = 1; i <= total; i++) {
            const pill = document.getElementById(`arenaNavQ_${i}`);
            if (pill) {
                const done = String(state.answers[i] || '').trim() !== '';
                pill.classList.toggle('bg-[#0D9488]', done);
                pill.classList.toggle('text-white', done);
                pill.classList.toggle('bg-neutral-100', !done);
                pill.classList.toggle('text-neutral-600', !done);
            }
        }
    }

    function renderGapBody(bodyMarkdown) {
        // Safely escape first, then replace **N** ________ with live <input> controls
        const escaped = esc(bodyMarkdown || '');
        const withInputs = escaped.replace(/\*\*(\d{1,2})\*\*\s*_+/g, (_, numStr) => {
            const n = Number(numStr);
            return `<span class="inline-flex items-center gap-1 mx-0.5 align-baseline"><span class="px-1.5 py-0.5 rounded bg-[#E6F4F0] text-[#0F766E] text-[11px] font-extrabold">${n}</span><input type="text" id="arenaInput_${n}" data-qnum="${n}" oninput="window.IeltsArena.setAnswer(${n}, this.value)" autocomplete="off" spellcheck="false" placeholder="..." class="w-28 sm:w-32 px-2 py-0.5 rounded-lg border-2 border-[#B6DCD3] bg-white text-xs sm:text-sm font-extrabold text-[#0F2926] focus:outline-none focus:border-[#0D9488]"></span>`;
        });
        const formatted = withInputs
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
        return formatted;
    }

    function renderMatchScreen() {
        const ex = state.exam;
        if (!ex) return;

        document.getElementById('arenaMatchTitle').textContent = `Đề ${String(ex.number).padStart(2, '0')}: ${ex.title}`;
        document.getElementById('arenaMatchMeta').textContent = `${ex.rankLabel} · Band ${ex.bandTarget} · ${state.isRanked ? '⚔️ Đấu Rank' : '🎯 Luyện tập (0 RP)'} · Đối thủ: ${state.opponent?.name || 'Đối thủ'}`;
        document.getElementById('arenaTimerText').textContent = formatClock(state.timeLeftSec);

        // Render Reading Passage (Left Pane)
        const passageEl = document.getElementById('arenaPassageBody');
        passageEl.innerHTML = ex.paragraphs
            .map((p) => {
                const safe = esc(p).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
                return `<p class="mb-4 text-[#0F2926]">${safe}</p>`;
            })
            .join('');
        applyPassageFontSize();

        // Render Question Navigator (1..13)
        const navEl = document.getElementById('arenaQuestionNav');
        navEl.innerHTML = Array.from({ length: ex.totalQuestions }, (_, idx) => {
            const n = idx + 1;
            return `<button type="button" id="arenaNavQ_${n}" onclick="window.IeltsArena.scrollToQuestion(${n})" class="w-7 h-7 rounded-lg bg-neutral-100 text-neutral-600 text-xs font-extrabold transition-colors">${n}</button>`;
        }).join('');

        // Render Question Groups (Right Pane)
        const qBox = document.getElementById('arenaQuestionsBody');
        qBox.innerHTML = ex.questionGroups
            .map((g) => {
                let inner = '';
                if (g.type === 'gap') {
                    inner = `<div id="arenaQGroup_${g.questions[0]?.num || 1}" class="text-xs sm:text-sm text-neutral-800 bg-neutral-50 rounded-2xl p-3.5 border border-neutral-200">${renderGapBody(g.bodyMarkdown)}</div>`;
                } else if (g.type === 'tfng' || g.type === 'ynng') {
                    const opts = g.options || ['TRUE', 'FALSE', 'NOT GIVEN'];
                    inner = g.questions
                        .map(
                            (q) => `
                            <div id="arenaQItem_${q.num}" class="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-2.5">
                                <div class="flex items-start justify-between gap-2">
                                    <div class="text-xs sm:text-sm font-bold text-neutral-800"><span class="text-[#0F766E] font-extrabold mr-1">${q.num}.</span>${esc(q.prompt)}</div>
                                    <span id="arenaQLinkSlot_${q.num}" class="shrink-0"></span>
                                </div>
                                <div class="flex flex-col gap-1.5">
                                    ${opts
                                        .map(
                                            (opt) => `<button type="button" data-qopt="${q.num}" data-val="${esc(opt)}" onclick="window.IeltsArena.pickOption(${q.num}, '${esc(opt)}')" class="w-full text-left px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs sm:text-sm font-extrabold text-neutral-700 hover:border-[#0D9488] transition-colors flex items-center gap-2.5"><span class="w-3.5 h-3.5 rounded-full border-2 border-current opacity-60 shrink-0"></span><span>${esc(opt)}</span></button>`
                                        )
                                        .join('')}
                                </div>
                            </div>`
                        )
                        .join('');
                } else if (g.type === 'mcq') {
                    inner = g.questions
                        .map(
                            (q) => `
                            <div id="arenaQItem_${q.num}" class="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-2">
                                <div class="flex items-start justify-between gap-2">
                                    <div class="text-xs sm:text-sm font-bold text-neutral-800"><span class="text-[#0F766E] font-extrabold mr-1">${q.num}.</span>${esc(q.prompt)}</div>
                                    <span id="arenaQLinkSlot_${q.num}" class="shrink-0"></span>
                                </div>
                                <div class="space-y-1.5">
                                    ${(q.options || [])
                                        .map(
                                            (o) => `<button type="button" data-qopt="${q.num}" data-val="${esc(o.key)}" onclick="window.IeltsArena.pickOption(${q.num}, '${esc(o.key)}')" class="w-full text-left px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:border-[#0D9488] transition-colors"><b class="mr-1.5">${esc(o.key)}.</b>${esc(o.text)}</button>`
                                        )
                                        .join('')}
                                </div>
                            </div>`
                        )
                        .join('');
                } else if (g.type === 'matching') {
                    const shared = g.sharedOptions || [];
                    const refBox = shared.length
                        ? `<div class="p-3 rounded-2xl bg-[#F2FAF8] border border-[#CBE5DF] space-y-1 text-xs font-semibold text-[#0F2926]">
                               ${shared.map((o) => `<div><b class="text-[#0F766E]">${esc(o.key)}.</b> ${esc(o.text)}</div>`).join('')}
                           </div>`
                        : '';
                    const qRows = g.questions
                        .map(
                            (q) => `
                            <div id="arenaQItem_${q.num}" class="p-3 rounded-2xl bg-neutral-50 border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div class="text-xs sm:text-sm font-bold text-neutral-800"><span class="text-[#0F766E] font-extrabold mr-1">${q.num}.</span>${esc(q.prompt)} <span id="arenaQLinkSlot_${q.num}" class="ml-1"></span></div>
                                <select id="arenaSelect_${q.num}" onchange="window.IeltsArena.setAnswer(${q.num}, this.value)" class="shrink-0 px-3 py-1.5 rounded-xl border-2 border-[#B6DCD3] bg-white text-xs font-extrabold text-[#0F2926] focus:outline-none focus:border-[#0D9488]">
                                    <option value="">-- Chọn --</option>
                                    ${shared.map((o) => `<option value="${esc(o.key)}">${esc(o.key)}</option>`).join('')}
                                </select>
                            </div>`
                        )
                        .join('');
                    inner = refBox + qRows;
                }
                return `
                    <div class="space-y-2.5">
                        <div class="border-l-4 border-[#0D9488] pl-2.5">
                            <h4 class="text-xs sm:text-sm font-extrabold text-neutral-900">${esc(g.heading)}</h4>
                            ${g.instruction ? `<p class="text-[11px] font-semibold text-neutral-500 mt-0.5">${esc(g.instruction)}</p>` : ''}
                        </div>
                        <div class="space-y-2">${inner}</div>
                    </div>
                `;
            })
            .join('');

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
            meSt.className = `text-[11px] font-extrabold ${info.myReady ? 'text-emerald-700' : 'text-[#557470]'}`;
        }
        if (oppSt) {
            oppSt.textContent = info.opponentReady ? '✓ Đã sẵn sàng' : 'Đang chờ...';
            oppSt.className = `text-[11px] font-extrabold ${info.opponentReady ? 'text-emerald-700' : 'text-[#557470]'}`;
        }
        if (meSlot) meSlot.classList.toggle('border-emerald-400', Boolean(info.myReady));
        if (oppSlot) oppSlot.classList.toggle('border-emerald-400', Boolean(info.opponentReady));
        if (accBtn) {
            accBtn.disabled = Boolean(info.myReady);
            accBtn.textContent = info.myReady ? 'ĐÃ SẴN SÀNG ✓' : 'SẴN SÀNG';
        }
    }

    async function joinQueue(opts = {}) {
        stopQueuePolling();
        try {
            const res = await fetch('/api/arena/queue/join', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode: opts.mode || 'ranked' }),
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

        const pill = document.getElementById('arenaOppProgressPill');
        if (pill) {
            pill.textContent = `${state.opponent.name}: 0/${data.exam?.totalQuestions || 13}`;
            pill.classList.remove('hidden');
        }
        updateOpponentFooterBar(state.opponent.name, 0, data.exam?.totalQuestions || 13, false);

        if (data.practiceReason) toast(data.practiceReason, 'info');
        renderMatchScreen();
        restoreMatchAnswersDraft(state.matchId);
        setView('arenaMatchView');

        state.progressHandle = setInterval(pollOpponentProgress, 4000);
        state.timerHandle = setInterval(() => {
            state.timeLeftSec = Math.max(0, state.timeLeftSec - 1);
            const el = document.getElementById('arenaTimerText');
            if (el) {
                el.textContent = formatClock(state.timeLeftSec);
                el.classList.toggle('text-rose-600', state.timeLeftSec <= 120);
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
            listEl.innerHTML = '<div class="text-center py-6 text-xs font-semibold text-[#557470]">Đăng nhập để lưu lịch sử đấu và xem lại giải thích từng đề.</div>';
            return;
        }
        if (!rows.length) {
            listEl.innerHTML = '<div class="text-center py-6 text-xs font-semibold text-[#557470]">Chưa có trận đấu nào. Bấm "TÌM TRẬN RANK" để bắt đầu!</div>';
            return;
        }

        const outcomeStyles = {
            win: { label: 'THẮNG', cls: 'bg-emerald-50 text-emerald-800 border-emerald-400/40' },
            tie_win: { label: 'THẮNG HÒA', cls: 'bg-teal-50 text-[#0F766E] border-teal-300' },
            draw: { label: 'HÒA', cls: 'bg-amber-50 text-amber-800 border-amber-400/40' },
            tie_loss: { label: 'THUA HÒA', cls: 'bg-orange-500/15 text-orange-300 border-orange-400/40' },
            loss: { label: 'THUA', cls: 'bg-rose-500/15 text-rose-700 border-rose-400/40' },
        };

        listEl.innerHTML = rows.map((m) => {
            const st = outcomeStyles[m.outcome] || { label: 'XONG', cls: 'bg-slate-700/40 text-[#335450] border-slate-600' };
            const rpDelta = Number(m.rpDelta || 0);
            const rpStr = m.isRanked ? `${rpDelta > 0 ? '+' : ''}${rpDelta} RP` : 'Luyện tập';
            const rpCls = rpDelta > 0 ? 'text-emerald-700' : (rpDelta < 0 ? 'text-rose-700' : 'text-[#557470]');
            const title = m.examTitle || m.examId || 'Đề Reading';
            return `
                <div class="p-3 rounded-xl bg-[#F2FAF8] border border-[#CBE5DF] hover:border-[#0D9488] transition flex flex-wrap items-center justify-between gap-2.5 text-left">
                    <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="px-2 py-0.5 rounded border text-[10px] font-extrabold ${st.cls}">${st.label}</span>
                            <span class="text-xs font-extrabold text-[#0F2926] truncate">${esc(title)}</span>
                            ${m.bandTarget ? `<span class="text-[10px] font-bold text-[#0F766E] font-mono">Band ${esc(m.bandTarget)}</span>` : ''}
                        </div>
                        <div class="text-[11px] font-semibold text-[#557470] flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                            <span>Điểm: <b class="text-[#0F2926] font-mono">${m.correctCount}/${m.totalQuestions}</b> vs ${esc(m.ghostName || 'Đối thủ')} (${m.ghostCorrect}/${m.totalQuestions})</span>
                            <span class="font-mono">${formatClock(m.durationSec)}</span>
                            <span class="font-extrabold font-mono ${rpCls}">${rpStr}</span>
                            <span>${formatDateShort(m.submittedAt)}</span>
                        </div>
                    </div>
                    <button type="button" onclick="window.IeltsArena.openMatchReview(${Number(m.id)})"
                        class="px-3 py-1.5 rounded-lg bg-[#E6F4F0] hover:bg-[#0D9488] text-[#0F766E] hover:text-white border border-[#B6DCD3] text-[11px] font-extrabold transition shrink-0">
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
            bodyEl.innerHTML = '<p class="text-xs text-[#557470]">Không có dữ liệu bài đọc cho trận này.</p>';
            return;
        }
        bodyEl.innerHTML = paras.map((p, idx) => {
            const isTarget = highlightParaIdx === idx;
            let htmlText = esc(p);
            if (isTarget && highlightQuote) {
                const escapedQuote = esc(highlightQuote);
                if (escapedQuote && htmlText.includes(escapedQuote)) {
                    htmlText = htmlText.replace(
                        escapedQuote,
                        `<mark class="bg-[#0D9488] text-white font-bold px-1 rounded">${escapedQuote}</mark>`
                    );
                }
            }
            return `
                <div id="arenaResPara_${idx}" class="p-3.5 rounded-xl border transition ${isTarget ? 'border-[#0D9488] bg-amber-50 ring-2 ring-teal-400/40' : 'border-[#CBE5DF] bg-[#F2FAF8]'}">
                    <div class="text-[10px] font-extrabold uppercase tracking-wider ${isTarget ? 'text-[#D97706]' : 'text-[#557470]'} mb-1">Đoạn ${idx + 1}</div>
                    <p class="leading-relaxed">${htmlText}</p>
                </div>
            `;
        }).join('');
    }

    function renderReviewDetailsList() {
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
            btn.className = active
                ? 'px-2.5 py-1 rounded-lg bg-[#0D9488] text-white text-[11px] font-extrabold'
                : 'px-2.5 py-1 rounded-lg bg-[#E6F4F0] text-[#335450] border border-[#B6DCD3] text-[11px] font-extrabold';
        });

        if (!filtered.length) {
            reviewEl.innerHTML = `<div class="text-center py-6 text-xs font-bold text-[#557470]">${filter === 'wrong' ? 'Tuyệt vời! Bạn không sai câu nào trong đề này.' : 'Không có câu nào trong mục lọc này.'}</div>`;
            return;
        }

        reviewEl.innerHTML = filtered.map((d) => {
            const badge = d.isCorrect
                ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-400/50 text-emerald-800 text-[11px] font-extrabold">✓ Đúng</span>'
                : '<span class="px-2 py-0.5 rounded-full bg-rose-100 border border-rose-400/50 text-rose-700 text-[11px] font-extrabold">✕ Sai</span>';
            const hasEvidence = d.evidenceParagraphIndex !== null && d.evidenceParagraphIndex !== undefined;
            const evidenceBtn = hasEvidence
                ? `<button type="button" onclick="window.IeltsArena.jumpToEvidence(${Number(d.num)})" class="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-300 text-[#0F766E] text-[11px] font-extrabold transition">Xem dẫn chứng (${esc(d.evidenceParagraphLabel || ('Đoạn ' + (Number(d.evidenceParagraphIndex) + 1)))})</button>`
                : '';
            return `
                <div id="arenaResQ_${Number(d.num)}" class="p-4 rounded-xl border ${d.isCorrect ? 'border-emerald-500/35 bg-emerald-50/70' : 'border-rose-500/40 bg-rose-50/70'} space-y-2 text-left">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            <span class="text-xs font-extrabold text-[#0F2926] font-mono">Câu ${d.num}</span>
                            ${badge}
                        </div>
                        ${evidenceBtn}
                    </div>
                    ${d.questionPrompt ? `<div class="text-xs font-semibold text-[#1E3A38] leading-snug">${esc(d.questionPrompt)}</div>` : ''}
                    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold bg-[#F2FAF8] border border-[#CBE5DF] rounded-lg px-3 py-2">
                        <span class="text-[#557470]">Bạn chọn: <b class="${d.isCorrect ? 'text-emerald-800' : 'text-rose-700'}">${esc(d.userAnswer || '(bỏ trống)')}</b></span>
                        <span class="text-[#557470]">Đáp án chuẩn: <b class="text-[#D97706]">${esc(d.correctAnswer)}</b></span>
                    </div>
                    ${d.explanationVi ? `<div class="text-xs text-[#1E3A38] leading-relaxed"><span class="font-extrabold text-[#D97706]">Giải thích:</span> ${esc(d.explanationVi)}</div>` : ''}
                    ${d.evidenceQuote ? `<div class="text-[11px] text-[#0F5C56] bg-teal-50 border-l-2 border-[#0D9488] px-3 py-1.5 rounded-r-lg italic">“${esc(d.evidenceQuote)}”</div>` : ''}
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
            const tone = pct >= 80
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : pct >= 50
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-rose-50 border-rose-300 text-rose-700';
            return `
                <div class="px-3 py-2 rounded-xl border ${tone} flex items-center justify-between gap-2">
                    <span class="text-[11px] font-extrabold truncate">${esc(b.label)}</span>
                    <span class="text-xs font-extrabold font-mono shrink-0">${b.correct}/${b.total} (${pct}%)</span>
                </div>
            `;
        }).join('');
        box.classList.remove('hidden');
    }

    function setReviewFilter(mode) {
        state.reviewFilter = mode || 'all';
        renderReviewDetailsList();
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
            win: { title: 'CHIẾN THẮNG!', cls: 'text-emerald-700' },
            tie_win: { title: 'THẮNG HÒA NHỜ TỐC ĐỘ!', cls: 'text-[#0F766E]' },
            draw: { title: 'HÒA TUYỆT ĐỐI', cls: 'text-amber-700' },
            tie_loss: { title: 'THUA HÒA DO THỜI GIAN', cls: 'text-orange-700' },
            loss: { title: 'THẤT BẠI', cls: 'text-rose-700' },
            pending: { title: 'ĐÃ NỘP BÀI · ĐANG CHỜ ĐỐI THỦ...', cls: 'text-[#0D9488]' },
        }[out.outcome] || { title: 'HOÀN THÀNH', cls: 'text-[#0F2926]' };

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

        const resEmblem = document.getElementById('arenaResEmblem');
        if (resEmblem) resEmblem.innerHTML = emblemSvg(rank.key || 'bronze', 92);

        const titleEl = document.getElementById('arenaResTitle');
        if (titleEl) {
            titleEl.textContent = opts.fromHistory ? `XEM LẠI · ${outcomeMeta.title}` : outcomeMeta.title;
            titleEl.className = `text-2xl sm:text-3xl font-extrabold ${outcomeMeta.cls}`;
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
            rpParts.push('Chế độ Luyện tập (0 RP)');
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
        renderReviewDetailsList();
    }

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
                max: 13,
                title: 'Gắn liên kết câu hỏi',
                message: 'Nhập số thứ tự câu hỏi muốn gắn (1–13):',
                defaultValue: String(state.activeQuestionNum || 1),
                confirmText: 'Gắn câu',
            });
            const qNum = Number(qRaw);
            if (qRaw !== null && Number.isInteger(qNum) && qNum >= 1 && qNum <= 13) linkedQ = qNum;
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
            if (qNum >= 1 && qNum <= 13) {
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
        el.classList.add('arena-flash-ring');
        setTimeout(() => el.classList.remove('arena-flash-ring'), 1200);
    }

    function jumpToHighlight(hlId) {
        const mark = document.querySelector(`mark[data-hl-id="${hlId}"]`);
        if (mark) {
            mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
            flashElement(mark);
        }
    }

    function syncHighlightBadges() {
        // Update tooltips on marks
        state.highlights.forEach((h) => {
            const tip = [
                h.linkedQ ? `Liên kết Câu ${h.linkedQ}` : '',
                h.note ? `Ghi chú: ${h.note}` : '',
                'Bấm để sửa/xóa',
            ].filter(Boolean).join(' · ');
            document.querySelectorAll(`mark[data-hl-id="${h.id}"]`).forEach((m) => {
                m.title = tip;
            });
        });

        // Update arrow link badges on Questions (1..13)
        for (let q = 1; q <= 13; q++) {
            const slot = document.getElementById(`arenaQLinkSlot_${q}`);
            if (!slot) continue;
            const linked = state.highlights.find((h) => h.linkedQ === q);
            if (linked) {
                slot.innerHTML = `<button type="button" onclick="window.IeltsArena.jumpToHighlight('${esc(linked.id)}')" title="Nhảy tới đoạn đã đánh dấu trong bài đọc" class="px-2 py-0.5 rounded-full bg-sky-100 hover:bg-sky-200 text-sky-800 text-[10px] font-extrabold">← Đoạn đánh dấu</button>`;
            } else {
                slot.innerHTML = '';
            }
        }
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
        list.innerHTML = state.highlights
            .map((h) => {
                const linkBtn = h.linkedQ
                    ? `<button type="button" onclick="window.IeltsArena.scrollToQuestion(${h.linkedQ})" class="px-2 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-extrabold">→ Câu ${h.linkedQ}</button>`
                    : `<button type="button" onclick="window.IeltsArena.linkHighlightToQuestion('${esc(h.id)}')" class="px-2 py-0.5 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-600 text-[10px] font-bold">↗ Gắn câu</button>`;
                return `
                    <div class="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200 flex items-start justify-between gap-2 text-xs">
                        <div class="min-w-0 space-y-0.5 cursor-pointer" onclick="window.IeltsArena.jumpToHighlight('${esc(h.id)}')">
                            <div class="flex items-center gap-1.5">
                                <span class="w-2.5 h-2.5 rounded-full shrink-0 border border-neutral-400/50" style="background:${colorDot[h.color] || '#fef08a'}"></span>
                                <span class="font-bold text-neutral-800 truncate">"${esc(h.text)}"</span>
                            </div>
                            ${h.note ? `<div class="text-[11px] font-semibold text-neutral-600 pl-4">📝 ${esc(h.note)}</div>` : ''}
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            ${linkBtn}
                            <button type="button" onclick="window.IeltsArena.editHighlightItem('${esc(h.id)}')" class="px-1.5 py-0.5 rounded bg-white border border-neutral-200 text-[10px] font-bold text-neutral-600">Sửa</button>
                            <button type="button" onclick="window.IeltsArena.removeHighlight('${esc(h.id)}')" class="px-1.5 py-0.5 rounded bg-white border border-rose-200 text-[10px] font-bold text-rose-600">×</button>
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
                const raw = localStorage.getItem('vocabDaily_deck');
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
        deckList.unshift({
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
        });

        if (useWindowDeck) {
            if (typeof window.saveDeckToStorage === 'function') window.saveDeckToStorage();
            toast(`Đã lưu "${clean}" vào Sổ tay (Cấp 0)!`, 'success');
        } else {
            try {
                localStorage.setItem('vocabDaily_deck', JSON.stringify(deckList));
                toast(`Đã lưu "${clean}" vào Sổ tay (Cấp 0)!`, 'success');
            } catch (e) {
                toast('Không thể lưu từ vào bộ nhớ trình duyệt.', 'error');
            }
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        initArenaTheme();
        if (document.getElementById('arenaHeroEmblem')) {
            setView('arenaLobbyView');
            loadProfile();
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

        // Tactical dark backdrop
        ctx.fillStyle = '#080A0F';
        ctx.fillRect(0, 0, 1200, 630);
        const grad = ctx.createRadialGradient(310, 315, 20, 310, 315, 360);
        grad.addColorStop(0, meta.glow || 'rgba(13, 148, 136, 0.35)');
        grad.addColorStop(1, 'rgba(8, 10, 15, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1200, 630);

        // Border frame
        ctx.strokeStyle = meta.color || '#0D9488';
        ctx.lineWidth = 4;
        ctx.strokeRect(24, 24, 1152, 582);

        // Right-side typography
        ctx.fillStyle = '#14B8A6';
        ctx.font = '800 24px sans-serif';
        ctx.fillText('VOCABDAILY · IELTS READING ARENA', 540, 140);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 72px sans-serif';
        ctx.fillText(fullRankName, 540, 235);

        ctx.fillStyle = meta.color || '#D97706';
        ctx.font = '800 42px monospace';
        ctx.fillText(`${prof.rp || 0} RP   ·   BAND ${Number(prof.bandEstimate || 5.0).toFixed(1)}`, 540, 310);

        ctx.fillStyle = '#CBD5E1';
        ctx.font = '700 26px sans-serif';
        ctx.fillText(`Thắng ${prof.wins || 0}/${prof.matchesPlayed || 0} trận · Chuỗi thắng ${prof.winStreak || 0}`, 540, 385);

        if (state.userId) {
            ctx.fillStyle = '#181E2E';
            ctx.fillRect(540, 435, 480, 58);
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 2;
            ctx.strokeRect(540, 435, 480, 58);
            ctx.fillStyle = '#D97706';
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
        if (state.guest) {
            window.location.href = `/?auth=login&next=${encodeURIComponent('/arena?invite=' + inviteId)}`;
            return;
        }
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
        const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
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
        setRankFilter(tierKey) {
            renderTierInfoCard(tierKey);
        },
        adjustPassageFont,
        toggleArenaTheme,
        switchLobbySubView() {},
        startMatch,
        submitMatch,
        setAnswer(num, val) {
            state.answers[num] = String(val || '').trim();
            saveMatchAnswersDraft();
            updateMatchProgressUI();
        },
        pickOption(num, val) {
            state.answers[num] = val;
            document.querySelectorAll(`[data-qopt="${num}"]`).forEach((btn) => {
                const active = btn.dataset.val === val;
                btn.classList.toggle('bg-[#0D9488]', active);
                btn.classList.toggle('text-white', active);
                btn.classList.toggle('border-[#0D9488]', active);
                btn.classList.toggle('bg-white', !active);
                btn.classList.toggle('text-neutral-700', !active);
            });
            saveMatchAnswersDraft();
            updateMatchProgressUI();
        },
        scrollToQuestion(num) {
            const total = state.exam ? state.exam.totalQuestions : 13;
            const safeNum = Math.max(1, Math.min(total, Number(num) || 1));
            state.activeQuestionNum = safeNum;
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
            const qRaw = await openArenaDialog({
                mode: 'prompt',
                inputType: 'number',
                min: 1,
                max: 13,
                title: 'Gắn liên kết câu hỏi',
                message: 'Gắn liên kết tới câu hỏi số mấy (1–13)?',
                defaultValue: String(item.linkedQ || state.activeQuestionNum || 1),
                confirmText: 'Gắn câu',
            });
            const qNum = Number(qRaw);
            if (qRaw !== null && Number.isInteger(qNum) && qNum >= 1 && qNum <= 13) {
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
    };
})();
