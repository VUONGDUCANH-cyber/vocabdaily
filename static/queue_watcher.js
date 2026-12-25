/**
 * Global Background Matchmaking Queue Watcher for VocabDaily (/).
 * Keeps a player's Arena queue alive while they study Flashcards, review words,
 * or browse Courses on `/`. Pops the 15s Ready Check modal + chime right over `/`
 * and hands off straight into `/arena?join=1` when both players accept.
 */
(function () {
    'use strict';

    const QUEUE_FLAG_KEY = 'vocabDaily_arenaQueueActive';
    const PENDING_MATCH_KEY = 'vocabDaily_pendingMatch';

    let pollTimer = null;
    let currentRoomId = null;
    let readyAlertedRoomId = null;
    let titleFlashTimer = null;
    const baseTitle = document.title;

    function fmtClock(sec) {
        const s = Math.max(0, Math.floor(Number(sec) || 0));
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    }

    function playChime() {
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            const ctx = new AC();
            const now = ctx.currentTime;
            [523.25, 659.25, 783.99].forEach((freq, i) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, now + i * 0.11);
                gain.gain.setValueAtTime(0.001, now + i * 0.11);
                gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.11 + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.28);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + i * 0.11);
                osc.stop(now + i * 0.11 + 0.3);
            });
            setTimeout(() => { try { ctx.close(); } catch (e) {} }, 900);
        } catch (e) {}
    }

    function stopTitleFlash() {
        if (titleFlashTimer) {
            clearInterval(titleFlashTimer);
            titleFlashTimer = null;
        }
        document.title = baseTitle;
    }

    function startTitleFlash() {
        if (titleFlashTimer) return;
        let on = false;
        titleFlashTimer = setInterval(() => {
            on = !on;
            document.title = on ? '⚡ ĐÃ TÌM THẤY TRẬN! — VocabDaily' : baseTitle;
        }, 900);
    }

    function ensurePill() {
        let el = document.getElementById('globalQueuePill');
        if (el) return el;
        el = document.createElement('div');
        el.id = 'globalQueuePill';
        el.className = 'hidden fixed left-4 bottom-20 md:bottom-5 z-50 rounded-2xl bg-white border-2 border-[#0D9488] shadow-xl px-3.5 py-2.5 flex items-center gap-3 text-xs';
        el.innerHTML = `
            <span class="w-2.5 h-2.5 rounded-full bg-[#0D9488] animate-ping shrink-0"></span>
            <div class="leading-tight">
                <div class="font-extrabold text-[#0F2926]">Đang tìm trận Arena</div>
                <div id="globalQueueTimer" class="text-[11px] font-extrabold text-[#0F766E] font-mono">00:00</div>
            </div>
            <a href="/arena" class="px-2.5 py-1 rounded-lg bg-[#E6F4F0] hover:bg-[#D1ECE5] text-[#0F766E] font-extrabold">Về sảnh</a>
            <button type="button" id="btnGlobalQueueCancel" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold">Hủy</button>
        `;
        document.body.appendChild(el);
        const cancelBtn = el.querySelector('#btnGlobalQueueCancel');
        if (cancelBtn) cancelBtn.addEventListener('click', cancelBackgroundQueue);
        return el;
    }

    function ensureReadyModal() {
        let el = document.getElementById('globalReadyModal');
        if (el) return el;
        el = document.createElement('div');
        el.id = 'globalReadyModal';
        el.className = 'hidden fixed inset-0 z-[70] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.innerHTML = `
            <div class="w-full max-w-md rounded-2xl bg-white border-2 border-[#0D9488] shadow-2xl p-6 text-center space-y-4">
                <div class="space-y-1">
                    <div class="inline-flex items-center px-3 py-1 rounded-full bg-teal-50 border border-teal-300 text-[#0F766E] text-[11px] font-extrabold">ĐÃ TÌM THẤY ĐỐI THỦ ARENA</div>
                    <h3 class="text-xl font-extrabold text-[#0F2926]">Trận đấu đã sẵn sàng!</h3>
                    <p class="text-xs font-semibold text-[#557470]">Xác nhận trong <b id="globalReadySec" class="text-[#D97706] font-mono">15s</b> để vào đề 20 phút ngay.</p>
                </div>
                <div class="w-full h-2.5 rounded-full bg-[#E6F4F0] border border-[#CBE5DF] overflow-hidden">
                    <div id="globalReadyBar" class="h-full bg-[#0D9488] transition-all duration-300" style="width: 100%;"></div>
                </div>
                <div class="grid grid-cols-2 gap-3 text-xs">
                    <div class="p-3 rounded-xl bg-[#F2FAF8] border border-[#CBE5DF]">
                        <div class="font-extrabold text-[#0F2926]">Bạn</div>
                        <div id="globalReadyMe" class="text-[11px] font-bold text-[#557470]">Chưa xác nhận</div>
                    </div>
                    <div class="p-3 rounded-xl bg-[#F2FAF8] border border-[#CBE5DF]">
                        <div class="font-extrabold text-[#0F2926]">Đối thủ</div>
                        <div id="globalReadyOpp" class="text-[11px] font-bold text-[#557470]">Đang chờ...</div>
                    </div>
                </div>
                <div class="flex items-center gap-2.5">
                    <button type="button" id="btnGlobalReadyDecline" class="flex-1 py-2.5 rounded-xl bg-[#F2FAF8] hover:bg-rose-50 border border-[#CBE5DF] text-xs font-extrabold text-rose-700">Từ chối</button>
                    <button type="button" id="btnGlobalReadyAccept" class="flex-[2] py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-extrabold">SẴN SÀNG</button>
                </div>
            </div>
        `;
        document.body.appendChild(el);
        el.querySelector('#btnGlobalReadyDecline')?.addEventListener('click', () => respondGlobalReady(false));
        el.querySelector('#btnGlobalReadyAccept')?.addEventListener('click', () => respondGlobalReady(true));
        return el;
    }

    function stopWatcher(clearFlag) {
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
        stopTitleFlash();
        currentRoomId = null;
        readyAlertedRoomId = null;
        document.getElementById('globalQueuePill')?.classList.add('hidden');
        document.getElementById('globalReadyModal')?.classList.add('hidden');
        if (clearFlag) {
            try { localStorage.removeItem(QUEUE_FLAG_KEY); } catch (e) {}
        }
    }

    async function cancelBackgroundQueue() {
        stopWatcher(true);
        try {
            await fetch('/api/arena/queue/cancel', { method: 'POST', credentials: 'same-origin' });
        } catch (e) {}
    }

    function launchMatchOnArena(matchPayload) {
        stopWatcher(true);
        try {
            sessionStorage.setItem(PENDING_MATCH_KEY, JSON.stringify(matchPayload));
        } catch (e) {}
        window.location.href = '/arena?join=1';
    }

    async function respondGlobalReady(accept) {
        if (!currentRoomId) return;
        try {
            const res = await fetch('/api/arena/ready', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ roomId: currentRoomId, accept: Boolean(accept) }),
            });
            const data = await res.json();
            if (!accept) {
                stopWatcher(true);
                return;
            }
            if (data.state === 'matched' && data.matchPayload) {
                launchMatchOnArena(data.matchPayload);
            } else if (data.state === 'ready_check') {
                updateReadyModal(data);
            }
        } catch (e) {}
    }

    function updateReadyModal(data) {
        const modal = ensureReadyModal();
        modal.classList.remove('hidden');
        const rem = Math.max(0, Number(data.remainingSec ?? 15));
        const secEl = document.getElementById('globalReadySec');
        const barEl = document.getElementById('globalReadyBar');
        const meEl = document.getElementById('globalReadyMe');
        const oppEl = document.getElementById('globalReadyOpp');
        const accBtn = document.getElementById('btnGlobalReadyAccept');
        if (secEl) secEl.textContent = `${rem}s`;
        if (barEl) barEl.style.width = `${Math.min(100, Math.round((rem / 15) * 100))}%`;
        if (meEl) {
            meEl.textContent = data.myReady ? '✓ Đã sẵn sàng' : 'Chưa xác nhận';
            meEl.className = `text-[11px] font-extrabold ${data.myReady ? 'text-emerald-700' : 'text-[#557470]'}`;
        }
        if (oppEl) {
            oppEl.textContent = data.opponentReady ? '✓ Đã sẵn sàng' : 'Đang chờ...';
            oppEl.className = `text-[11px] font-extrabold ${data.opponentReady ? 'text-emerald-700' : 'text-[#557470]'}`;
        }
        if (accBtn) {
            accBtn.disabled = Boolean(data.myReady);
            accBtn.textContent = data.myReady ? 'ĐÃ SẴN SÀNG ✓' : 'SẴN SÀNG';
        }
    }

    async function pollBackgroundQueue() {
        try {
            const res = await fetch('/api/arena/queue/status', { credentials: 'same-origin', cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json();
            if (data.state === 'queued') {
                currentRoomId = null;
                readyAlertedRoomId = null;
                stopTitleFlash();
                document.getElementById('globalReadyModal')?.classList.add('hidden');
                const pill = ensurePill();
                pill.classList.remove('hidden');
                const tEl = document.getElementById('globalQueueTimer');
                if (tEl) tEl.textContent = fmtClock(data.waitSec || 0);
            } else if (data.state === 'ready_check') {
                currentRoomId = data.roomId;
                ensurePill().classList.remove('hidden');
                if (readyAlertedRoomId !== data.roomId) {
                    readyAlertedRoomId = data.roomId;
                    playChime();
                    startTitleFlash();
                }
                updateReadyModal(data);
            } else if (data.state === 'matched' && data.matchPayload) {
                launchMatchOnArena(data.matchPayload);
            } else {
                stopWatcher(true);
            }
        } catch (e) {}
    }

    window.addEventListener('DOMContentLoaded', () => {
        try {
            if (localStorage.getItem(QUEUE_FLAG_KEY) !== '1') return;
        } catch (e) {
            return;
        }
        pollBackgroundQueue();
        pollTimer = setInterval(pollBackgroundQueue, 1800);
    });
})();
