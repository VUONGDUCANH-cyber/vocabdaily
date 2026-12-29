/**
 * VocabDaily — 4 IELTS Vocabulary Courses Storefront & Daily Planner (Band 4.5, 6.0, 7.0, 8.0+)
 * Loads batches on demand from /api/courses & /api/courses/<id>/batch and hands off into Cấp 0 Flashcard.
 */
(function () {
    'use strict';

    const STORAGE_KEY = 'vocabDaily_courses_v1';
    const PROGRESS_STORAGE_KEY = 'vocabDaily_courseProgress_v1';
    const ONBOARD_KEY = 'vocabDaily_onboarded_v1';
    const ACTIVE_COURSE_KEY = 'vocabDaily_active_course_v1';

    const state = {
        courses: [],
        loaded: false,
        activeCourseId: null,
        plans: {}, // { [courseId]: { mode, topics, totalDays, currentDay, completedDays: [] } }
        roadmapPage: 0,
        loadingBatch: false,
        topicQuery: '',
        previews: {}, // { [courseId]: Array<{w, p, m}> }
        previewOpen: {}, // { [courseId]: boolean }
        previewLoading: {}, // { [courseId]: boolean }
    };

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizePlanEntry(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const totalDays = Math.max(1, Math.min(365, parseInt(raw.totalDays, 10) || 30));
        const currentDay = Math.max(1, Math.min(totalDays, parseInt(raw.currentDay, 10) || 1));
        const completedDays = Array.isArray(raw.completedDays)
            ? Array.from(new Set(raw.completedDays.map((d) => parseInt(d, 10)).filter((d) => d >= 1 && d <= totalDays))).sort((a, b) => a - b)
            : [];
        return {
            mode: raw.mode === 'topics' ? 'topics' : 'full',
            topics: Array.isArray(raw.topics) ? raw.topics.map((t) => String(t || '').trim()).filter(Boolean) : [],
            totalDays,
            currentDay,
            completedDays,
            updatedAt: Math.max(0, parseInt(raw.updatedAt, 10) || 0),
        };
    }

    function loadPlans() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(PROGRESS_STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : {};
            if (parsed && typeof parsed === 'object') state.plans = parsed;
        } catch (e) {
            state.plans = {};
        }
    }

    function getProgressState() {
        loadPlans();
        const out = {};
        Object.keys(state.plans || {}).forEach((cid) => {
            const norm = normalizePlanEntry(state.plans[cid]);
            if (norm) out[cid] = norm;
        });
        return out;
    }

    function savePlans() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state.plans));
            const out = {};
            Object.keys(state.plans || {}).forEach((cid) => {
                const norm = normalizePlanEntry(state.plans[cid]);
                if (norm) out[cid] = norm;
            });
            localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(out));
        } catch (e) {}
    }

    function applyProgressState(remoteProgress) {
        if (!remoteProgress || typeof remoteProgress !== 'object') return false;
        loadPlans();
        let changed = false;
        Object.keys(remoteProgress).forEach((cid) => {
            const r = normalizePlanEntry(remoteProgress[cid]);
            if (!r) return;
            const l = normalizePlanEntry(state.plans[cid]);
            if (!l) {
                state.plans[cid] = r;
                changed = true;
                return;
            }
            const remoteWins = r.currentDay > l.currentDay || (r.currentDay === l.currentDay && r.updatedAt > l.updatedAt);
            const winner = remoteWins ? r : l;
            const mergedDone = Array.from(new Set([...(l.completedDays || []), ...(r.completedDays || [])]))
                .filter((d) => d >= 1 && d <= winner.totalDays)
                .sort((a, b) => a - b);
            const next = {
                mode: winner.mode,
                topics: winner.topics.slice(),
                totalDays: winner.totalDays,
                currentDay: winner.currentDay,
                completedDays: mergedDone,
                updatedAt: Math.max(l.updatedAt, r.updatedAt),
            };
            if (JSON.stringify(next) !== JSON.stringify(l)) {
                state.plans[cid] = next;
                changed = true;
            }
        });
        if (changed) {
            savePlans();
            updateDailyCourseNudge();
            if (state.loaded) renderStorefront();
        }
        return changed;
    }

    async function syncProgressWithServer(pushLocal = false) {
        try {
            const getRes = await fetch('/api/vocab/state', {
                method: 'GET',
                cache: 'no-store',
                credentials: 'same-origin',
            });
            if (getRes.status === 401 || !getRes.ok) return;
            const payload = await getRes.json();
            const remoteState = payload && payload.state ? payload.state : null;
            if (!remoteState || !Array.isArray(remoteState.deck)) return;
            const remoteProgress = remoteState.courseProgress && typeof remoteState.courseProgress === 'object'
                ? remoteState.courseProgress
                : {};
            applyProgressState(remoteProgress);
            const localProgress = getProgressState();
            const hasDiff = JSON.stringify(localProgress) !== JSON.stringify(remoteProgress);
            if (!pushLocal && !hasDiff) return;
            if (!Object.keys(localProgress).length) return;
            await fetch('/api/vocab/state', {
                method: 'PUT',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    deck: remoteState.deck,
                    streakCount: remoteState.streakCount || 0,
                    writingHistory: Array.isArray(remoteState.writingHistory) ? remoteState.writingHistory : [],
                    dailyGoal: remoteState.dailyGoal || 15,
                    dailyLog: remoteState.dailyLog || {},
                    courseProgress: localProgress,
                }),
            });
        } catch (e) {}
    }

    function getCourse(id) {
        return state.courses.find((c) => c.id === id) || null;
    }

    function getPlan(course) {
        if (!course) return null;
        if (!state.plans[course.id]) {
            state.plans[course.id] = {
                mode: 'full',
                topics: course.topics.slice(0, 3).map((t) => t.name),
                totalDays: course.recommendedDays,
                currentDay: 1,
                completedDays: [],
            };
        }
        return state.plans[course.id];
    }

    function computeSelectedTotalWords(course, plan) {
        if (plan.mode !== 'topics' || !plan.topics.length) return course.totalWords;
        const allowed = new Set(plan.topics);
        return course.topics.reduce((sum, t) => sum + (allowed.has(t.name) ? t.count : 0), 0);
    }

    function evaluatePaceClient(totalWords, totalDays) {
        const safeDays = Math.max(1, Math.min(365, Number(totalDays) || 1));
        const wpd = totalWords > 0 ? Math.ceil(totalWords / safeDays) : 0;
        const estMin = Math.max(5, Math.round(wpd * 0.6));
        if (wpd <= 25) {
            return { wpd, estMin, level: 'comfortable', badgeCls: 'bg-emerald-100 text-emerald-900 border-emerald-500', label: 'Vừa sức — Dễ duy trì mỗi ngày' };
        }
        if (wpd <= 50) {
            return { wpd, estMin, level: 'intensive', badgeCls: 'bg-amber-100 text-amber-900 border-amber-500', label: 'Tăng tốc — Cần học đều mỗi ngày' };
        }
        return { wpd, estMin, level: 'overload', badgeCls: 'bg-rose-100 text-rose-900 border-rose-500', label: 'Quá tải — Nên tăng số ngày hoặc chọn lọc chủ đề' };
    }

    async function loadCatalog() {
        loadPlans();
        if (state.loaded && state.courses.length) {
            renderStorefront();
            return;
        }
        try {
            const res = await fetch('/api/courses', { cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json();
            state.courses = Array.isArray(data.courses) ? data.courses : [];
            state.loaded = true;
            renderStorefront();
        } catch (e) {
            const grid = document.getElementById('coursesGrid');
            if (grid) grid.innerHTML = '<div class="col-span-full text-center py-8 text-sm font-bold text-rose-600">Không thể tải danh sách khóa học.</div>';
        }
    }

    function renderStorefront() {
        const grid = document.getElementById('coursesGrid');
        if (!grid) return;
        grid.innerHTML = state.courses
            .map((c) => {
                const plan = getPlan(c);
                const doneCount = Array.isArray(plan.completedDays) ? plan.completedDays.length : 0;
                const pct = Math.min(100, Math.round((doneCount / Math.max(1, plan.totalDays)) * 100));
                const isSelected = state.activeCourseId === c.id;
                const recWpd = Math.ceil(c.totalWords / c.recommendedDays);
                const freePill = c.id === 'b45'
                    ? '<span class="px-2 py-0.5 rounded-md bg-[#16A34A] border border-[#F2DFC1] text-white text-[10px] font-extrabold">MIỄN PHÍ TRỌN BỘ</span>'
                    : '<span class="px-2 py-0.5 rounded-md bg-[#FFF2CC] border border-[#F2DFC1] text-[#111111] text-[10px] font-extrabold">MIỄN PHÍ BETA</span>';
                const isPreviewOpen = Boolean(state.previewOpen[c.id]);
                const isPreviewLoading = Boolean(state.previewLoading[c.id]);
                const previewWords = Array.isArray(state.previews[c.id]) ? state.previews[c.id] : [];
                const previewBox = isPreviewOpen
                    ? `
                        <div class="rounded-xl bg-[#FFFBF2] border border-[#F2DFC1] p-2.5 space-y-1.5">
                            <div class="flex items-center justify-between gap-2 text-[11px] font-extrabold text-[#B45309]">
                                <span>10 từ mẫu · Ngày 1</span>
                                <button type="button" onclick="window.VocabCourses.togglePreview('${esc(c.id)}')" class="text-neutral-500 hover:text-neutral-900">Ẩn ✕</button>
                            </div>
                            ${isPreviewLoading
                                ? '<div class="py-3 text-center text-[11px] font-bold text-neutral-500">Đang tải từ mẫu...</div>'
                                : previewWords.length
                                    ? `<ul class="divide-y divide-[#F2DFC1]/70 max-h-48 overflow-y-auto pr-1">${previewWords.map((item) => `
                                        <li class="py-1 flex items-baseline justify-between gap-2 text-[11px]">
                                            <span class="font-extrabold text-[#0F2926] shrink-0">${esc(item.w)}${item.p ? ` <span class="font-semibold text-neutral-500">(${esc(item.p)})</span>` : ''}</span>
                                            <span class="font-semibold text-neutral-600 text-right truncate">${esc(item.m)}</span>
                                        </li>`).join('')}</ul>`
                                    : '<div class="py-2 text-center text-[11px] font-bold text-rose-600">Không có dữ liệu từ mẫu.</div>'}
                        </div>
                    `
                    : '';
                return `
                    <article class="bento-card course-tier-card course-band-${esc(c.id)} w-[305px] sm:w-[345px] shrink-0 snap-start p-5 flex flex-col justify-between gap-4 ${isSelected ? 'ring-2 ring-[#F59E0B] is-selected' : ''}">
                        <div class="space-y-2.5">
                            <div class="flex items-center justify-between gap-2">
                                <span class="px-2.5 py-0.5 rounded-md border border-[#F2DFC1] text-[11px] font-extrabold font-mono tabular-nums tracking-wide text-white" style="background:${esc(c.accentColor)}">${esc(c.band)}</span>
                                ${freePill}
                            </div>
                            <h3 class="text-base sm:text-lg font-extrabold text-neutral-900 leading-snug">${esc(c.title)}</h3>
                            <p class="text-xs font-semibold text-neutral-600 leading-relaxed">${esc(c.tagline)}</p>
                            <div class="rounded-xl bg-[#FFFBF2] border border-[#F2DFC1] p-3 text-xs font-semibold text-neutral-700 leading-relaxed">
                                <span class="text-amber-800 font-extrabold">Chiến lược:</span> ${esc(c.strategy)}
                            </div>
                        </div>

                        <div class="space-y-3 pt-1">
                            <div class="grid grid-cols-3 gap-2 text-center">
                                <div class="rounded-xl bg-amber-50/70 border border-[#F2DFC1]/70 px-2 py-2">
                                    <div class="text-[10px] font-bold text-neutral-600">Từ vựng</div>
                                    <div class="text-xs font-extrabold font-mono tabular-nums text-neutral-900 mt-0.5">${c.totalWords.toLocaleString('vi-VN')}</div>
                                </div>
                                <div class="rounded-xl bg-amber-50/70 border border-[#F2DFC1]/70 px-2 py-2">
                                    <div class="text-[10px] font-bold text-neutral-600">Chủ đề</div>
                                    <div class="text-xs font-extrabold font-mono tabular-nums text-neutral-900 mt-0.5">${c.topicCount}</div>
                                </div>
                                <div class="rounded-xl bg-amber-50 border border-amber-300 px-2 py-2">
                                    <div class="text-[10px] font-bold text-amber-900 whitespace-nowrap">Khuyến nghị</div>
                                    <div class="text-xs font-extrabold font-mono tabular-nums text-amber-950 whitespace-nowrap mt-0.5">${c.recommendedDays} ngày</div>
                                </div>
                            </div>

                            ${doneCount > 0 ? `
                                <div class="space-y-1">
                                    <div class="flex justify-between text-[11px] font-extrabold text-neutral-700">
                                        <span>Tiến độ: Ngày <span class="font-mono tabular-nums">${doneCount}/${plan.totalDays}</span></span>
                                        <span class="font-mono tabular-nums">${pct}%</span>
                                    </div>
                                    <div class="h-2 rounded-full bg-amber-100 border border-[#F2DFC1] overflow-hidden">
                                        <div class="h-full bg-[#22C55E]" style="width:${pct}%"></div>
                                    </div>
                                </div>
                            ` : `<div class="text-xs font-bold text-neutral-600 text-center">Tốc độ gợi ý: <span class="font-mono tabular-nums font-extrabold text-neutral-800">~${recWpd}</span> từ/ngày</div>`}

                            ${previewBox}

                            <div class="flex items-center gap-2 pt-1">
                                <button type="button" onclick="window.VocabCourses.togglePreview('${esc(c.id)}')" class="shrink-0 py-2.5 px-3.5 rounded-xl bg-white hover:bg-amber-50 border-2 border-[#F2DFC1] text-[#3B2A1E] text-xs font-extrabold whitespace-nowrap transition-colors">
                                    ${isPreviewOpen ? 'Ẩn từ mẫu' : 'Xem từ mẫu'}
                                </button>
                                <button type="button" onclick="window.VocabCourses.openCourse('${esc(c.id)}')" class="flex-1 py-2.5 px-4 rounded-xl ${isSelected ? 'bg-[#3B2A1E] text-[#FFD23F]' : 'btn-primary'} text-xs sm:text-sm font-extrabold whitespace-nowrap">
                                    ${doneCount > 0 ? `Tiếp tục (Ngày ${plan.currentDay})` : 'Tùy chỉnh & Vào học'}
                                </button>
                            </div>
                        </div>
                    </article>
                `;
            })
            .join('') + `
                <article class="bento-card course-tier-card w-[305px] sm:w-[345px] shrink-0 snap-start p-5 flex flex-col justify-between gap-4">
                    <div class="space-y-2.5">
                        <div class="flex items-center justify-between gap-2">
                            <span class="px-2.5 py-0.5 rounded-md border border-[#F2DFC1] text-[11px] font-extrabold font-mono tabular-nums tracking-wide text-[#3B2314] bg-[#FFD23F]">Thực chiến B1–C1</span>
                            <span class="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 text-[10px] font-extrabold">MIỄN PHÍ</span>
                        </div>
                        <h3 class="text-base sm:text-lg font-extrabold text-neutral-900 leading-snug">Giao tiếp Công sở &amp; Collocations</h3>
                        <p class="text-xs font-semibold text-neutral-600 leading-relaxed">Bộ cụm từ tự nhiên, phrasal verbs và collocations ứng dụng ngay vào email, họp nhóm và nói chuyện hàng ngày.</p>
                        <div class="rounded-xl bg-[#FFFBF2] border border-[#F2DFC1] p-2.5 text-[11px] font-bold text-neutral-700 leading-relaxed">
                            <span class="text-amber-800 font-extrabold">Chiến lược:</span> Nạp theo cụm tự nhiên + 16 bài tập truy xuất chủ động.
                        </div>
                    </div>
                    <div class="space-y-3 pt-1">
                        <div class="grid grid-cols-3 gap-2 text-center">
                            <div class="rounded-lg bg-amber-50/70 border border-[#F2DFC1]/70 px-2 py-1.5">
                                <div class="text-[10px] font-bold text-neutral-600">Từ &amp; Cụm</div>
                                <div class="text-xs font-extrabold font-mono tabular-nums text-neutral-900">90+</div>
                            </div>
                            <div class="rounded-lg bg-amber-50/70 border border-[#F2DFC1]/70 px-2 py-1.5">
                                <div class="text-[10px] font-bold text-neutral-600">Bộ mẫu</div>
                                <div class="text-xs font-extrabold font-mono tabular-nums text-neutral-900">3</div>
                            </div>
                            <div class="rounded-lg bg-amber-50 border border-amber-300 px-2 py-1.5">
                                <div class="text-[10px] font-bold text-amber-900">Khuyến nghị</div>
                                <div class="text-xs font-extrabold font-mono tabular-nums text-amber-950">14 ngày</div>
                            </div>
                        </div>
                        <div class="flex items-center gap-2">
                            <button type="button" onclick="typeof switchTab==='function' && switchTab('learn')" class="flex-1 py-2.5 px-3 rounded-xl btn-primary text-xs sm:text-sm font-extrabold">
                                Mở thư viện bộ mẫu
                            </button>
                        </div>
                    </div>
                </article>
            `;

        if (state.activeCourseId) renderDetailPanel();

        // Render transparent Beta Pricing Preview note below grid (non-blocking, collecting feedback)
        let noteEl = document.getElementById('coursesBetaPricingNote');
        if (!noteEl && grid.parentElement) {
            noteEl = document.createElement('div');
            noteEl.id = 'coursesBetaPricingNote';
            grid.parentElement.appendChild(noteEl);
        }
        if (noteEl) {
            noteEl.className = 'rounded-2xl bg-[#FFFBF2] border-2 border-[#F2DFC1] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3';
            noteEl.innerHTML = `
                <div class="space-y-0.5">
                    <div class="text-xs font-extrabold text-neutral-900">Muốn mở khóa trọn bộ gói 6 / 9 / 12 tháng?</div>
                    <p class="text-[11px] font-semibold text-neutral-600 leading-relaxed">
                        <b>Band 4.5–5.0 miễn phí trọn đời.</b> Xem chi tiết bảng giá ưu đãi và thanh toán QR tự động tại trang Gói học.
                    </p>
                </div>
                <a href="/pricing" class="shrink-0 px-4 py-2 rounded-xl btn-primary text-xs font-extrabold whitespace-nowrap">
                    Xem bảng giá gói học
                </a>
            `;
        }
    }

    async function togglePreview(courseId) {
        const course = getCourse(courseId);
        if (!course) return;
        if (state.previewOpen[courseId]) {
            state.previewOpen[courseId] = false;
            renderStorefront();
            return;
        }
        state.previewOpen[courseId] = true;
        if (Array.isArray(state.previews[courseId]) && state.previews[courseId].length) {
            renderStorefront();
            return;
        }
        state.previewLoading[courseId] = true;
        renderStorefront();
        try {
            const res = await fetch(`/api/courses/${encodeURIComponent(course.id)}/batch`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    mode: 'full',
                    totalDays: course.recommendedDays,
                    day: 1,
                }),
            });
            const data = await res.json();
            if (!res.ok || !Array.isArray(data.words)) {
                throw new Error(data.error || 'Không thể tải từ mẫu.');
            }
            state.previews[courseId] = data.words.slice(0, 10);
        } catch (err) {
            state.previewOpen[courseId] = false;
            if (typeof window.showToast === 'function') window.showToast(err.message || 'Lỗi tải từ mẫu.', 'error');
        } finally {
            state.previewLoading[courseId] = false;
            renderStorefront();
        }
    }

    function openCourse(courseId) {
        const course = getCourse(courseId);
        if (!course) return;
        state.activeCourseId = courseId;
        state.topicQuery = '';
        const plan = getPlan(course);
        state.roadmapPage = Math.floor((Math.max(1, plan.currentDay) - 1) / 14);
        renderStorefront();
        const panel = document.getElementById('courseDetailPanel');
        if (panel) {
            panel.classList.remove('hidden');
            panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    function closeCourseDetail() {
        state.activeCourseId = null;
        const panel = document.getElementById('courseDetailPanel');
        if (panel) panel.classList.add('hidden');
        renderStorefront();
    }

    function renderDetailPanel() {
        const panel = document.getElementById('courseDetailPanel');
        const course = getCourse(state.activeCourseId);
        if (!panel || !course) return;
        const plan = getPlan(course);
        const totalWords = computeSelectedTotalWords(course, plan);
        const pace = evaluatePaceClient(totalWords, plan.totalDays);

        // Suggest smart day count if in topics mode
        const smartRecDays = plan.mode === 'topics'
            ? Math.max(7, Math.min(365, Math.ceil(totalWords / 22)))
            : course.recommendedDays;
        const presets = plan.mode === 'topics'
            ? Array.from(new Set([Math.max(7, Math.round(smartRecDays * 0.7)), smartRecDays, Math.min(365, Math.round(smartRecDays * 1.4))])).sort((a, b) => a - b)
            : course.presetDays;

        const daysPerPage = 14;
        const totalPages = Math.max(1, Math.ceil(plan.totalDays / daysPerPage));
        state.roadmapPage = Math.max(0, Math.min(totalPages - 1, state.roadmapPage));
        const startDay = state.roadmapPage * daysPerPage + 1;
        const endDay = Math.min(plan.totalDays, startDay + daysPerPage - 1);
        const doneSet = new Set(plan.completedDays || []);

        const dayButtons = [];
        for (let d = startDay; d <= endDay; d++) {
            const isCur = d === plan.currentDay;
            const isDone = doneSet.has(d);
            const cls = isCur
                ? 'bg-[#F59E0B] text-white border-[#F2DFC1]'
                : isDone
                    ? 'bg-emerald-100 text-emerald-900 border-emerald-600'
                    : 'bg-white text-neutral-800 border-neutral-300 hover:border-[#F2DFC1]';
            dayButtons.push(`<button type="button" onclick="window.VocabCourses.selectDay(${d})" class="py-2 px-2 rounded-xl border-2 text-xs font-extrabold transition-colors ${cls}">Ngày ${d}${isDone ? ' ✓' : ''}</button>`);
        }

        const renderTopicChipsHtml = () => {
            const q = (state.topicQuery || '').trim().toLowerCase();
            const filtered = q
                ? course.topics.filter((t) => String(t.name || '').toLowerCase().includes(q))
                : course.topics;
            if (!filtered.length) {
                return '<div class="w-full py-3 text-center text-[11px] font-bold text-neutral-500">Không tìm thấy chủ đề phù hợp.</div>';
            }
            return filtered.map((t) => {
                const on = plan.topics.includes(t.name);
                const cls = on
                    ? 'bg-[#FFF2CC] text-[#0F2926] border-[#F59E0B]'
                    : 'bg-white text-neutral-700 border-neutral-300 hover:border-[#F2DFC1]';
                return `<button type="button" onclick="window.VocabCourses.toggleTopic('${esc(t.name)}')" class="px-2.5 py-1 rounded-lg border text-[11px] font-extrabold transition-colors ${cls}">${esc(t.name)} <span class="opacity-70">(${t.count})</span></button>`;
            }).join('');
        };

        const topicSection = plan.mode === 'topics'
            ? `
                <div class="space-y-2 pt-2">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="text-xs font-extrabold text-neutral-800">Chọn chủ đề muốn luyện (${plan.topics.length}/${course.topicCount} chủ đề · ${totalWords.toLocaleString('vi-VN')} từ):</span>
                        <div class="flex items-center gap-1.5">
                            <button type="button" onclick="window.VocabCourses.selectAllTopics()" class="px-2.5 py-1 rounded-lg bg-[#FFF2CC] hover:bg-[#99F6E4] border border-[#F2DFC1] text-[11px] font-extrabold text-[#B45309] transition-colors">Chọn tất cả</button>
                            <button type="button" onclick="window.VocabCourses.clearTopics()" class="px-2.5 py-1 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-300 text-[11px] font-bold text-neutral-700 transition-colors">Bỏ chọn hết</button>
                        </div>
                    </div>
                    <input type="search" id="courseTopicSearch" value="${esc(state.topicQuery)}" oninput="window.VocabCourses.setTopicQuery(this.value)" placeholder="Tìm nhanh chủ đề (vd: Environment, Health, Work...)" class="bento-input w-full px-3 py-1.5 rounded-xl text-xs font-semibold">
                    <div id="courseTopicsList" class="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-2 rounded-xl bg-[#F8F7F2] border border-neutral-300">
                        ${renderTopicChipsHtml()}
                    </div>
                </div>
            `
            : '';

        panel.innerHTML = `
            <div class="bento-card p-5 sm:p-6 space-y-5">
                <div class="flex flex-wrap items-start justify-between gap-3 pb-3 border-b-2 border-neutral-200">
                    <div>
                        <span class="px-2.5 py-0.5 rounded-md border border-[#F2DFC1] text-[11px] font-extrabold text-white" style="background:${esc(course.accentColor)}">${esc(course.band)}</span>
                        <h3 class="text-lg sm:text-xl font-extrabold text-neutral-900 mt-1.5">${esc(course.title)}</h3>
                        <p class="text-xs font-semibold text-neutral-600 mt-0.5">${esc(course.strategy)}</p>
                    </div>
                    <button type="button" onclick="window.VocabCourses.closeCourseDetail()" aria-label="Đóng thiết lập khóa học" class="px-3 py-1.5 rounded-xl border-2 border-[#F2DFC1] bg-white hover:bg-neutral-100 text-xs font-extrabold">Đóng ✕</button>
                </div>

                <!-- Step 1: Full vs Custom Topics -->
                <div class="space-y-2">
                    <div class="text-xs font-extrabold text-neutral-800">1. Phạm vi học:</div>
                    <div class="inline-flex flex-wrap gap-2">
                        <button type="button" onclick="window.VocabCourses.setMode('full')" class="px-4 py-2 rounded-xl border-2 text-xs font-extrabold ${plan.mode === 'full' ? 'bg-[#FFF2CC] border-[#F2DFC1] text-[#111111]' : 'bg-white border-neutral-300 text-neutral-700'}">
                            Học trọn khóa (${course.totalWords.toLocaleString('vi-VN')} từ)
                        </button>
                        <button type="button" onclick="window.VocabCourses.setMode('topics')" class="px-4 py-2 rounded-xl border-2 text-xs font-extrabold ${plan.mode === 'topics' ? 'bg-[#FFF2CC] border-[#F2DFC1] text-[#111111]' : 'bg-white border-neutral-300 text-neutral-700'}">
                            Chọn chủ đề muốn luyện (${course.topicCount} chủ đề)
                        </button>
                    </div>
                    ${topicSection}
                </div>

                <!-- Step 2: Custom Days + Recommended Highlight -->
                <div class="space-y-2.5">
                    <div class="text-xs font-extrabold text-neutral-800">2. Bạn muốn hoàn thành trong bao nhiêu ngày?</div>
                    <div class="flex flex-wrap items-center gap-2">
                        ${presets.map((d) => {
                            const isRec = d === smartRecDays;
                            const isActive = Number(plan.totalDays) === d;
                            const cls = isActive
                                ? 'bg-[#111111] text-[#FACC15] border-[#F2DFC1]'
                                : 'bg-white text-neutral-800 border-neutral-300 hover:border-[#F2DFC1]';
                            return `<button type="button" onclick="window.VocabCourses.setDays(${d})" class="px-3.5 py-2 rounded-xl border-2 text-xs font-extrabold transition-colors ${cls}">${d} ngày${isRec ? ' ★ Khuyến nghị' : ''}</button>`;
                        }).join('')}
                        <label class="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-700 ml-1">
                            <span>Tự chọn:</span>
                            <input type="number" min="7" max="365" value="${plan.totalDays}" onchange="window.VocabCourses.setDays(this.value)" class="bento-input w-20 px-2.5 py-1.5 rounded-xl text-xs font-extrabold text-center">
                            <span>ngày</span>
                        </label>
                    </div>
                    <div class="rounded-xl border-2 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold ${pace.badgeCls}">
                        <span>Tốc độ: <b>~${pace.wpd} từ mới/ngày</b> (~${pace.estMin} phút/ngày)</span>
                        <span>${esc(pace.label)}</span>
                    </div>
                </div>

                <!-- Step 3: Daily Roadmap & Launch CTA -->
                <div class="space-y-3">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-extrabold text-neutral-800">3. Lộ trình theo ngày (Ngày ${startDay}–${endDay} / ${plan.totalDays}):</span>
                        <div class="inline-flex items-center gap-1.5">
                            <button type="button" onclick="window.VocabCourses.shiftRoadmapPage(-1)" ${state.roadmapPage <= 0 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-neutral-300 bg-white text-xs font-extrabold disabled:opacity-40">←</button>
                            <button type="button" onclick="window.VocabCourses.shiftRoadmapPage(1)" ${state.roadmapPage >= totalPages - 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-neutral-300 bg-white text-xs font-extrabold disabled:opacity-40">→</button>
                        </div>
                    </div>
                    <div class="grid grid-cols-3 sm:grid-cols-7 gap-2">${dayButtons.join('')}</div>

                    <div class="pt-2 flex flex-wrap items-center justify-between gap-3">
                        <span class="text-xs font-bold text-neutral-600">Từ của <b>Ngày ${plan.currentDay}</b> sẽ được nạp vào Cấp 0 (Flashcard) và tự hòa vào lịch Ôn tập giờ vàng.</span>
                        <button type="button" id="btnStartCourseDay" onclick="window.VocabCourses.startCourseDay()" ${totalWords === 0 || state.loadingBatch ? 'disabled' : ''} class="btn-primary px-7 py-3 text-sm font-extrabold">
                            ${state.loadingBatch ? 'Đang tải bài học...' : `Học bài Ngày ${plan.currentDay} (~${pace.wpd} từ) →`}
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    async function startCourseDay() {
        const course = getCourse(state.activeCourseId);
        if (!course || state.loadingBatch) return;
        const plan = getPlan(course);
        const totalWords = computeSelectedTotalWords(course, plan);
        if (totalWords <= 0) {
            if (typeof window.showToast === 'function') window.showToast('Hãy chọn ít nhất 1 chủ đề trước khi bắt đầu.', 'error');
            return;
        }
        state.loadingBatch = true;
        renderDetailPanel();
        try {
            const res = await fetch(`/api/courses/${encodeURIComponent(course.id)}/batch`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    mode: plan.mode,
                    topics: plan.topics,
                    totalDays: plan.totalDays,
                    day: plan.currentDay,
                }),
            });
            const data = await res.json();
            if (!res.ok || !Array.isArray(data.words)) {
                throw new Error(data.error || 'Không thể tải bài học.');
            }
            const courseTopicTag = `${course.band} · Ngày ${plan.currentDay}`;
            const added = typeof window.enrollCourseWords === 'function'
                ? window.enrollCourseWords(data.words, courseTopicTag)
                : 0;

            if (!Array.isArray(plan.completedDays)) plan.completedDays = [];
            if (!plan.completedDays.includes(plan.currentDay)) plan.completedDays.push(plan.currentDay);
            if (plan.currentDay < plan.totalDays) plan.currentDay += 1;
            plan.updatedAt = Date.now();
            try { localStorage.setItem(ACTIVE_COURSE_KEY, course.id); } catch (e) {}
            savePlans();
            updateDailyCourseNudge();
            syncProgressWithServer(true);

            if (typeof window.showToast === 'function') {
                window.showToast(
                    added > 0
                        ? `Đã nạp ${added} từ mới (${courseTopicTag}) vào Flashcard!`
                        : `Các từ của ${courseTopicTag} đã có trong sổ tay — mở bài học ngay!`,
                    'success'
                );
            }

            // Switch directly to Học từ mới (Flashcard) filtered to this day's batch
            if (typeof window.switchTab === 'function') window.switchTab('learn');
            const learnSel = document.getElementById('learnTopicSelect');
            if (learnSel) {
                const optExists = Array.from(learnSel.options).some((o) => o.value === courseTopicTag);
                if (optExists) learnSel.value = courseTopicTag;
            }
            if (typeof window.refreshLearnNewTab === 'function') window.refreshLearnNewTab();
            if (added > 0 && typeof window.startLearnNewSession === 'function') {
                window.startLearnNewSession();
            }
        } catch (err) {
            if (typeof window.showToast === 'function') window.showToast(err.message || 'Lỗi tải bài học.', 'error');
        } finally {
            state.loadingBatch = false;
            renderStorefront();
        }
    }

    function updateDailyCourseNudge() {
        loadPlans();
        const banner = document.getElementById('courseDailyNudgeBanner');
        if (!banner) return;
        let cid = '';
        try { cid = localStorage.getItem(ACTIVE_COURSE_KEY) || ''; } catch (e) {}
        const plan = cid && state.plans[cid] ? state.plans[cid] : null;
        if (!plan) {
            banner.classList.add('hidden');
            return;
        }
        const bandNames = { b45: 'Band 4.5–5.0', b6: 'Band 6.0', b7: 'Band 7.0', b8: 'Band 8.0+' };
        const titleEl = document.getElementById('courseDailyNudgeTitle');
        const subEl = document.getElementById('courseDailyNudgeSub');
        const doneCount = Array.isArray(plan.completedDays) ? plan.completedDays.length : 0;
        if (titleEl) titleEl.textContent = `Lộ trình ${bandNames[cid] || cid} · Bài Ngày ${plan.currentDay}/${plan.totalDays} sẵn sàng`;
        if (subEl) subEl.textContent = `Đã hoàn thành ${doneCount} ngày · Bấm để nạp từ hôm nay vào Flashcard.`;
        banner.classList.remove('hidden');
    }

    function pickOnboardingBand(courseId) {
        try {
            localStorage.setItem(ONBOARD_KEY, '1');
            localStorage.setItem(ACTIVE_COURSE_KEY, courseId);
        } catch (e) {}
        const modal = document.getElementById('bandOnboardingModal');
        if (modal) modal.classList.add('hidden');
        if (typeof window.switchPrimaryTab === 'function') window.switchPrimaryTab('courses');
        loadCatalog().then(() => {
            openCourse(courseId);
            updateDailyCourseNudge();
        });
    }

    function dismissOnboarding() {
        try { localStorage.setItem(ONBOARD_KEY, '1'); } catch (e) {}
        const modal = document.getElementById('bandOnboardingModal');
        if (modal) modal.classList.add('hidden');
    }

    function openActiveOrFirst() {
        let cid = 'b45';
        try { cid = localStorage.getItem(ACTIVE_COURSE_KEY) || 'b45'; } catch (e) {}
        if (typeof window.switchPrimaryTab === 'function') window.switchPrimaryTab('courses');
        loadCatalog().then(() => openCourse(cid));
    }

    document.addEventListener('DOMContentLoaded', () => {
        updateDailyCourseNudge();
        syncProgressWithServer(false);
        try {
            const params = new URLSearchParams(window.location.search);
            const already = localStorage.getItem(ONBOARD_KEY);
            if (!already && !params.get('auth')) {
                const modal = document.getElementById('bandOnboardingModal');
                if (modal) setTimeout(() => modal.classList.remove('hidden'), 450);
            }
        } catch (e) {}
    });

    window.VocabCourses = {
        onEnterTab: loadCatalog,
        getProgressState,
        applyProgressState,
        syncProgressWithServer,
        openCourse,
        closeCourseDetail,
        togglePreview,
        pickOnboardingBand,
        dismissOnboarding,
        openActiveOrFirst,
        updateDailyCourseNudge,
        setTopicQuery(q) {
            state.topicQuery = String(q || '');
            const c = getCourse(state.activeCourseId);
            const listEl = document.getElementById('courseTopicsList');
            if (!c || !listEl) return;
            const p = getPlan(c);
            const needle = state.topicQuery.trim().toLowerCase();
            const filtered = needle
                ? c.topics.filter((t) => String(t.name || '').toLowerCase().includes(needle))
                : c.topics;
            listEl.innerHTML = filtered.length
                ? filtered.map((t) => {
                    const on = p.topics.includes(t.name);
                    const cls = on
                        ? 'bg-[#FFF2CC] text-[#0F2926] border-[#F59E0B]'
                        : 'bg-white text-neutral-700 border-neutral-300 hover:border-[#F2DFC1]';
                    return `<button type="button" onclick="window.VocabCourses.toggleTopic('${esc(t.name)}')" class="px-2.5 py-1 rounded-lg border text-[11px] font-extrabold transition-colors ${cls}">${esc(t.name)} <span class="opacity-70">(${t.count})</span></button>`;
                }).join('')
                : '<div class="w-full py-3 text-center text-[11px] font-bold text-neutral-500">Không tìm thấy chủ đề phù hợp.</div>';
        },
        setMode(mode) {
            const c = getCourse(state.activeCourseId);
            if (!c) return;
            const p = getPlan(c);
            p.mode = mode === 'topics' ? 'topics' : 'full';
            if (p.mode === 'topics' && !p.topics.length) {
                p.topics = c.topics.slice(0, 3).map((t) => t.name);
            }
            const tw = computeSelectedTotalWords(c, p);
            p.totalDays = p.mode === 'topics' ? Math.max(7, Math.min(365, Math.ceil(tw / 22))) : c.recommendedDays;
            p.currentDay = 1;
            p.updatedAt = Date.now();
            state.roadmapPage = 0;
            savePlans();
            renderStorefront();
        },
        toggleTopic(name) {
            const c = getCourse(state.activeCourseId);
            if (!c) return;
            const p = getPlan(c);
            const idx = p.topics.indexOf(name);
            if (idx >= 0) p.topics.splice(idx, 1);
            else p.topics.push(name);
            p.updatedAt = Date.now();
            savePlans();
            renderDetailPanel();
        },
        selectAllTopics() {
            const c = getCourse(state.activeCourseId);
            if (!c) return;
            const p = getPlan(c);
            p.topics = c.topics.map((t) => t.name);
            p.updatedAt = Date.now();
            savePlans();
            renderDetailPanel();
        },
        clearTopics() {
            const c = getCourse(state.activeCourseId);
            if (!c) return;
            const p = getPlan(c);
            p.topics = [];
            p.updatedAt = Date.now();
            savePlans();
            renderDetailPanel();
        },
        setDays(val) {
            const c = getCourse(state.activeCourseId);
            if (!c) return;
            const p = getPlan(c);
            p.totalDays = Math.max(7, Math.min(365, parseInt(val, 10) || c.recommendedDays));
            if (p.currentDay > p.totalDays) p.currentDay = p.totalDays;
            p.updatedAt = Date.now();
            savePlans();
            renderStorefront();
        },
        selectDay(d) {
            const c = getCourse(state.activeCourseId);
            if (!c) return;
            const p = getPlan(c);
            p.currentDay = Math.max(1, Math.min(p.totalDays, Number(d) || 1));
            p.updatedAt = Date.now();
            savePlans();
            renderDetailPanel();
        },
        shiftRoadmapPage(delta) {
            state.roadmapPage += Number(delta || 0);
            renderDetailPanel();
        },
        startCourseDay,
    };
})();
