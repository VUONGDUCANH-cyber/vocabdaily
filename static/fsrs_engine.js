/* ==========================================================================
 * FSRS Engine & Anti-Interference Session Planner (UMD: Browser + Node)
 * ========================================================================== */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.FsrsEngine = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const DAY_MS = 24 * 60 * 60 * 1000;
    const MINUTE_MS = 60 * 1000;

    // FSRS default weights (compact 19-param profile, decay = -0.5)
    const DEFAULT_WEIGHTS = Object.freeze({
        w0: 0.40255,  // initial stability Again
        w1: 1.18385,  // initial stability Hard
        w2: 3.173,    // initial stability Good
        w3: 15.69105, // initial stability Easy
        w4: 7.1949,   // initial difficulty base
        w5: 0.5345,   // initial difficulty rating slope
        w6: 1.4604,   // difficulty delta
        w7: 0.0046,   // difficulty mean reversion
        w8: 1.54575,  // recall stability growth
        w9: 0.1192,   // recall stability S decay
        w10: 1.01925, // recall stability R effect
        w11: 1.9395,  // forget stability base
        w12: 0.11,    // forget difficulty power
        w13: 0.29605, // forget stability power
        w14: 2.2698,  // forget R effect
        w15: 0.2315,  // hard penalty
        w16: 2.9898,  // easy bonus
        w17: 0.51655, // short-term same-day stability slope (FSRS-5/6)
        w18: 0.6621,  // short-term same-day stability offset (FSRS-5/6)
        decay: -0.5
    });

    const FACTOR = Math.pow(0.9, 1 / DEFAULT_WEIGHTS.decay) - 1; // 19/81 when decay = -0.5

    const STATE_NEW = 0;
    const STATE_LEARNING = 1;
    const STATE_REVIEW = 2;
    const STATE_RELEARNING = 3;

    const RATING_AGAIN = 1;
    const RATING_HARD = 2;
    const RATING_GOOD = 3;
    const RATING_EASY = 4;

    const FREQUENCY_RANK = {
        ngsl: 0,
        bnc2000: 1,
        awl: 2,
        aswl: 3,
        other: 4
    };

    const PRODUCTIVE_EXERCISES = new Set([
        'meaning_blank',
        'context_blank',
        'collocation_blank',
        'dictation'
    ]);

    const RECEPTIVE_EXERCISES = new Set([
        'context_mcq',
        'meaning_to_word_mcq',
        'audio_to_meaning',
        'word_bank'
    ]);

    const DEFAULT_PREFS = Object.freeze({
        srsEngine: 'fsrs',
        desiredRetention: 0.9,
        eveningAnchorEnabled: true,
        eveningStartHour: 20,
        eveningEndHour: 22,
        directionProfile: 'balanced'
    });

    function clamp(v, lo, hi) {
        return Math.min(hi, Math.max(lo, v));
    }

    function round4(v) {
        return Math.round(v * 10000) / 10000;
    }

    function sanitizePrefs(prefs) {
        const p = (prefs && typeof prefs === 'object') ? prefs : {};
        const engine = String(p.srsEngine || 'fsrs').toLowerCase() === 'legacy' ? 'legacy' : 'fsrs';
        const dirRaw = String(p.directionProfile || 'balanced').toLowerCase();
        const directionProfile = (dirRaw === 'receptive' || dirRaw === 'productive') ? dirRaw : 'balanced';
        const startH = clamp(Math.trunc(Number(p.eveningStartHour ?? 20) || 20), 17, 23);
        const endH = clamp(Math.trunc(Number(p.eveningEndHour ?? 22) || 22), startH, 23);
        const retNum = Number(p.desiredRetention);
        const desiredRetention = Number.isFinite(retNum) ? clamp(retNum, 0.75, 0.98) : 0.9;
        return {
            srsEngine: engine,
            desiredRetention: round4(desiredRetention),
            eveningAnchorEnabled: p.eveningAnchorEnabled !== false,
            eveningStartHour: startH,
            eveningEndHour: endH,
            directionProfile
        };
    }

    function migrateLegacyWordToFsrs(wordObj) {
        const m = clamp(Math.trunc(Number(wordObj?.mastery) || 0), 0, 5);
        const st = clamp(Math.trunc(Number(wordObj?.masteryStreak) || 0), 0, 100);
        if (m === 0) {
            return { state: STATE_NEW, stability: 0, difficulty: 5.0, reps: 0, lapses: 0, step: 0 };
        }
        if (m === 1) {
            return { state: STATE_LEARNING, stability: 0.5, difficulty: 5.5, reps: 1, lapses: 0, step: 0 };
        }
        if (m === 2) {
            return { state: STATE_LEARNING, stability: 1.5, difficulty: 5.3, reps: 2, lapses: 0, step: 1 };
        }
        if (m === 3) {
            return { state: STATE_REVIEW, stability: 3.0, difficulty: 5.0, reps: 3, lapses: 0, step: 0 };
        }
        if (m === 4) {
            return { state: STATE_REVIEW, stability: 7.0, difficulty: 4.6, reps: 4, lapses: 0, step: 0 };
        }
        return {
            state: STATE_REVIEW,
            stability: Math.min(180, 14 + st * 7),
            difficulty: 4.0,
            reps: 5 + st,
            lapses: 0,
            step: 0
        };
    }

    function normalizeFsrs(wordObj) {
        const raw = wordObj?.fsrs;
        if (!raw || typeof raw !== 'object') {
            return migrateLegacyWordToFsrs(wordObj);
        }
        const stability = Number(raw.stability);
        const difficulty = Number(raw.difficulty);
        return {
            state: clamp(Math.trunc(Number(raw.state) || 0), 0, 3),
            stability: Number.isFinite(stability) ? round4(clamp(stability, 0, 36500)) : 0,
            difficulty: Number.isFinite(difficulty) ? round4(clamp(difficulty, 1, 10)) : 5.0,
            reps: Math.max(0, Math.trunc(Number(raw.reps) || 0)),
            lapses: Math.max(0, Math.trunc(Number(raw.lapses) || 0)),
            step: clamp(Math.trunc(Number(raw.step) || 0), 0, 10)
        };
    }

    function retrievability(elapsedDays, stability) {
        if (!stability || stability <= 0) return 0;
        if (elapsedDays <= 0) return 1;
        return clamp(Math.pow(1 + (FACTOR * elapsedDays) / stability, DEFAULT_WEIGHTS.decay), 0, 1);
    }

    function nextIntervalDays(stability, desiredRetention) {
        const s = Math.max(0.1, Number(stability) || 0.1);
        const r = clamp(Number(desiredRetention) || 0.9, 0.75, 0.98);
        const raw = (s / FACTOR) * (Math.pow(r, 1 / DEFAULT_WEIGHTS.decay) - 1);
        return Math.max(1, Math.round(raw));
    }

    function initStability(rating) {
        const map = {
            [RATING_AGAIN]: DEFAULT_WEIGHTS.w0,
            [RATING_HARD]: DEFAULT_WEIGHTS.w1,
            [RATING_GOOD]: DEFAULT_WEIGHTS.w2,
            [RATING_EASY]: DEFAULT_WEIGHTS.w3
        };
        return round4(map[rating] || DEFAULT_WEIGHTS.w2);
    }

    function initDifficulty(rating) {
        const d = DEFAULT_WEIGHTS.w4 - Math.exp(DEFAULT_WEIGHTS.w5 * (rating - 1)) + 1;
        return round4(clamp(d, 1, 10));
    }

    function nextDifficulty(d, rating) {
        const deltaD = -DEFAULT_WEIGHTS.w6 * (rating - 3);
        const dPrime = d + deltaD * ((10 - d) / 9);
        const d0Easy = initDifficulty(RATING_EASY);
        const reverted = DEFAULT_WEIGHTS.w7 * d0Easy + (1 - DEFAULT_WEIGHTS.w7) * dPrime;
        return round4(clamp(reverted, 1, 10));
    }

    function nextRecallStability(d, s, r, rating) {
        const hardPenalty = rating === RATING_HARD ? DEFAULT_WEIGHTS.w15 : 1;
        const easyBonus = rating === RATING_EASY ? DEFAULT_WEIGHTS.w16 : 1;
        const growth = Math.exp(DEFAULT_WEIGHTS.w8) *
            (11 - d) *
            Math.pow(Math.max(0.1, s), -DEFAULT_WEIGHTS.w9) *
            (Math.exp((1 - r) * DEFAULT_WEIGHTS.w10) - 1) *
            hardPenalty *
            easyBonus;
        return round4(clamp(s * (1 + growth), 0.1, 36500));
    }

    function nextShortTermStability(s, rating) {
        const base = Math.max(0.1, Number(s) || 0.1);
        if (rating === RATING_AGAIN) return round4(clamp(base * 0.6, 0.1, 36500));
        const factor = Math.exp(DEFAULT_WEIGHTS.w17 * (rating - 3 + DEFAULT_WEIGHTS.w18));
        const mult = rating === RATING_HARD ? Math.max(1.08, factor) : Math.max(1.2, factor);
        return round4(clamp(base * mult, 0.1, 36500));
    }

    function minStabilityForMastery(mastery) {
        const m = clamp(Math.trunc(Number(mastery) || 0), 0, 5);
        if (m <= 0) return 0;
        if (m === 1) return 0.5;
        if (m === 2) return 1.5;
        if (m === 3) return 3.0;
        if (m === 4) return 7.0;
        return 14.0;
    }

    function nextForgetStability(d, s, r) {
        const nextS = DEFAULT_WEIGHTS.w11 *
            Math.pow(d, -DEFAULT_WEIGHTS.w12) *
            (Math.pow(Math.max(0.1, s) + 1, DEFAULT_WEIGHTS.w13) - 1) *
            Math.exp((1 - r) * DEFAULT_WEIGHTS.w14);
        return round4(clamp(Math.min(nextS, Math.max(0.1, s)), 0.1, 36500));
    }

    function stabilityToLegacyMastery(fsrs) {
        if (!fsrs || fsrs.state === STATE_NEW) return 0;
        if (fsrs.state === STATE_RELEARNING) return 1;
        const s = Number(fsrs.stability) || 0;
        if (s < 1) return 1;
        if (s < 2.5) return 2;
        if (s < 6) return 3;
        if (s < 13) return 4;
        return 5;
    }

    function applyEveningAnchor(targetMs, prefs) {
        const p = sanitizePrefs(prefs);
        if (!p.eveningAnchorEnabled) return targetMs;
        const dt = new Date(targetMs);
        dt.setHours(p.eveningStartHour, 0, 0, 0);
        return dt.getTime();
    }

    function formatIntervalLabel(intervalMs, intervalDays, prefs) {
        if (intervalDays >= 1) {
            const p = sanitizePrefs(prefs);
            const anchorTag = p.eveningAnchorEnabled ? ` (${String(p.eveningStartHour).padStart(2, '0')}:00)` : '';
            return `${intervalDays} ngày${anchorTag}`;
        }
        const mins = Math.max(1, Math.round(intervalMs / MINUTE_MS));
        if (mins < 60) return `${mins} phút`;
        return `${Math.round(mins / 60)} giờ`;
    }

    function ratingLabel(rating) {
        if (rating === RATING_AGAIN) return 'Again';
        if (rating === RATING_HARD) return 'Hard';
        if (rating === RATING_EASY) return 'Easy';
        return 'Good';
    }

    function mapQuizOutcomeToRating(opts) {
        const { isCorrect, isForgot = false, isRetry = false, exerciseType = '', responseMs = 0 } = opts || {};
        if (!isCorrect || isForgot) return RATING_AGAIN;
        if (isRetry) return RATING_HARD;
        if (responseMs > 18000) return RATING_HARD;
        if (PRODUCTIVE_EXERCISES.has(exerciseType) && responseMs > 0 && responseMs <= 5000) {
            return RATING_EASY;
        }
        return RATING_GOOD;
    }

    function reviewCard(wordObj, rating, nowMs, prefs) {
        const now = Number(nowMs) || Date.now();
        const p = sanitizePrefs(prefs);
        const rVal = clamp(Math.trunc(Number(rating) || RATING_GOOD), 1, 4);
        const prev = normalizeFsrs(wordObj);
        const lastMs = Number(wordObj?.lastReviewedAt) || 0;
        const elapsedDays = lastMs > 0 ? Math.max(0, (now - lastMs) / DAY_MS) : 0;

        let next = { ...prev };
        let intervalMs = 10 * MINUTE_MS;
        let intervalDays = 0;

        if (prev.state === STATE_NEW) {
            next.difficulty = initDifficulty(rVal);
            next.stability = initStability(rVal);
            if (rVal === RATING_AGAIN) {
                next.state = STATE_LEARNING;
                next.step = 0;
                intervalMs = 5 * MINUTE_MS;
            } else if (rVal === RATING_HARD) {
                next.state = STATE_LEARNING;
                next.step = 0;
                intervalMs = 10 * MINUTE_MS;
            } else if (rVal === RATING_GOOD) {
                next.state = STATE_REVIEW;
                next.reps += 1;
                intervalDays = Math.max(1, nextIntervalDays(next.stability, p.desiredRetention));
                intervalMs = intervalDays * DAY_MS;
            } else {
                next.state = STATE_REVIEW;
                next.reps += 1;
                intervalDays = Math.max(4, nextIntervalDays(next.stability, p.desiredRetention));
                intervalMs = intervalDays * DAY_MS;
            }
        } else if (prev.state === STATE_LEARNING || prev.state === STATE_RELEARNING) {
            next.difficulty = nextDifficulty(prev.difficulty, rVal);
            if (rVal === RATING_AGAIN) {
                next.stability = Math.max(0.1, round4(prev.stability * 0.6 || DEFAULT_WEIGHTS.w0));
                next.step = 0;
                intervalMs = 5 * MINUTE_MS;
            } else if (rVal === RATING_HARD) {
                next.stability = Math.max(0.4, round4(prev.stability || DEFAULT_WEIGHTS.w1));
                intervalMs = 60 * MINUTE_MS;
            } else if (rVal === RATING_GOOD) {
                next.state = STATE_REVIEW;
                next.step = 0;
                next.reps += 1;
                const baseS = Math.max(0.5, prev.stability);
                const rProb = retrievability(elapsedDays, baseS);
                const longS = nextRecallStability(next.difficulty, baseS, rProb, rVal);
                next.stability = elapsedDays < 1 ? Math.max(longS, nextShortTermStability(baseS, rVal)) : longS;
                intervalDays = Math.max(1, nextIntervalDays(next.stability, p.desiredRetention));
                intervalMs = intervalDays * DAY_MS;
            } else {
                next.state = STATE_REVIEW;
                next.step = 0;
                next.reps += 1;
                const baseS = Math.max(1.0, prev.stability);
                const rProb = retrievability(elapsedDays, baseS);
                const longS = nextRecallStability(next.difficulty, baseS, rProb, rVal);
                next.stability = elapsedDays < 1 ? Math.max(longS, nextShortTermStability(baseS, rVal)) : longS;
                intervalDays = Math.max(3, nextIntervalDays(next.stability, p.desiredRetention));
                intervalMs = intervalDays * DAY_MS;
            }
        } else {
            // STATE_REVIEW
            const baseS = Math.max(0.1, prev.stability);
            const rProb = retrievability(elapsedDays, baseS);
            next.difficulty = nextDifficulty(prev.difficulty, rVal);
            if (rVal === RATING_AGAIN) {
                next.state = STATE_RELEARNING;
                next.lapses += 1;
                next.step = 0;
                next.stability = nextForgetStability(next.difficulty, baseS, rProb);
                intervalMs = 10 * MINUTE_MS;
            } else {
                next.reps += 1;
                const longS = nextRecallStability(next.difficulty, baseS, rProb, rVal);
                next.stability = elapsedDays < 1 ? Math.max(longS, nextShortTermStability(baseS, rVal)) : longS;
                intervalDays = Math.max(1, nextIntervalDays(next.stability, p.desiredRetention));
                intervalMs = intervalDays * DAY_MS;
            }
        }

        let nextReviewAt = now + intervalMs;
        if (intervalDays >= 1) {
            nextReviewAt = applyEveningAnchor(nextReviewAt, p);
        }

        const newMastery = stabilityToLegacyMastery(next);
        const label = `FSRS · ${ratingLabel(rVal)} · Ôn lại sau ${formatIntervalLabel(intervalMs, intervalDays, p)}`;

        return {
            fsrs: next,
            newMastery,
            nextReviewAt,
            intervalDays,
            intervalMs,
            rating: rVal,
            reasonLabel: label
        };
    }

    function wordSimilarity(a, b) {
        const s1 = String(a || '').trim().toLowerCase();
        const s2 = String(b || '').trim().toLowerCase();
        if (!s1 || !s2) return 0;
        if (s1 === s2) return 1;
        const m = s1.length;
        const n = s2.length;
        if (Math.abs(m - n) > Math.max(m, n) * 0.6) return 0;
        const dp = new Array(n + 1);
        for (let j = 0; j <= n; j++) dp[j] = j;
        for (let i = 1; i <= m; i++) {
            let prev = dp[0];
            dp[0] = i;
            for (let j = 1; j <= n; j++) {
                const tmp = dp[j];
                const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
                dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
                prev = tmp;
            }
        }
        return 1 - dp[n] / Math.max(m, n);
    }

    function getClusterKey(wordObj) {
        const explicit = String(wordObj?.semanticCluster || '').trim().toLowerCase();
        if (explicit) return explicit;
        const topic = String(wordObj?.topic || '').trim().toLowerCase();
        if (!topic || topic === 'chưa phân loại' || topic === 'sổ tay cá nhân') return '';
        return topic;
    }

    function getFrequencyRank(wordObj) {
        const band = String(wordObj?.frequencyBand || 'other').trim().toLowerCase();
        return Object.prototype.hasOwnProperty.call(FREQUENCY_RANK, band) ? FREQUENCY_RANK[band] : 4;
    }

    /**
     * Build an anti-interference study session:
     * 1. Reviews sorted by lowest current retrievability R(t, S) first.
     * 2. New words sorted by frequencyBand (NGSL -> BNC2000 -> AWL -> ASWL -> other).
     * 3. Avoids placing same semanticCluster/topic close together (max 1 per cluster for small new sets)
     *    and avoids orthographically similar words adjacent in the same session.
     */
    function buildAntiInterferenceSession(words, sessionSize, nowMs, options = {}) {
        const now = Number(nowMs) || Date.now();
        const size = Math.max(1, Math.trunc(Number(sessionSize) || 12));
        const pool = Array.isArray(words) ? words.filter(w => w && w.word) : [];
        if (pool.length <= 1) return pool.slice(0, size);

        const dueReviews = [];
        const newWords = [];
        const futureReviews = [];

        for (const w of pool) {
            const fsrs = normalizeFsrs(w);
            const nextAt = Number(w.nextReviewAt) || 0;
            const lastAt = Number(w.lastReviewedAt) || 0;
            if (fsrs.state === STATE_NEW && lastAt === 0 && (Number(w.mastery) || 0) === 0) {
                newWords.push({ w, fsrs, freq: getFrequencyRank(w) });
            } else if (nextAt <= now) {
                const elapsedDays = lastAt > 0 ? Math.max(0, (now - lastAt) / DAY_MS) : 1;
                const rProb = retrievability(elapsedDays, Math.max(0.1, fsrs.stability));
                dueReviews.push({ w, fsrs, rProb });
            } else {
                const elapsedDays = lastAt > 0 ? Math.max(0, (now - lastAt) / DAY_MS) : 0;
                const rProb = retrievability(elapsedDays, Math.max(0.1, fsrs.stability));
                futureReviews.push({ w, fsrs, rProb, nextAt });
            }
        }

        // Most likely to be forgotten first
        dueReviews.sort((a, b) => a.rProb - b.rProb);
        // Highest coverage bands first
        newWords.sort((a, b) => a.freq - b.freq);
        // Fallback future items by lowest retrievability
        futureReviews.sort((a, b) => a.rProb - b.rProb);

        const rankedMeta = [];
        for (let i = 0; i < dueReviews.length; i++) {
            const x = dueReviews[i];
            rankedMeta.push({
                w: x.w,
                id: x.w.id,
                isNew: false,
                cluster: getClusterKey(x.w),
                wordLower: String(x.w.word || '').trim().toLowerCase()
            });
        }
        for (let i = 0; i < newWords.length; i++) {
            const x = newWords[i];
            rankedMeta.push({
                w: x.w,
                id: x.w.id,
                isNew: true,
                cluster: getClusterKey(x.w),
                wordLower: String(x.w.word || '').trim().toLowerCase()
            });
        }
        if (options.includeFuture) {
            for (let i = 0; i < futureReviews.length; i++) {
                const x = futureReviews[i];
                rankedMeta.push({
                    w: x.w,
                    id: x.w.id,
                    isNew: false,
                    cluster: getClusterKey(x.w),
                    wordLower: String(x.w.word || '').trim().toLowerCase()
                });
            }
        }

        const minClusterGap = Math.max(1, Number(options.minClusterGap) || 3);
        const maxNewPerCluster = Math.max(1, Number(options.maxNewPerCluster) || 1);
        const simThreshold = Number(options.similarityThreshold) || 0.65;

        const selected = [];
        const selectedClusters = [];
        const selectedWords = [];
        const usedIds = new Set();
        const newClusterCount = new Map();

        function violatesStrict(meta) {
            const cluster = meta.cluster;
            if (cluster && meta.isNew && size <= 15 && (newClusterCount.get(cluster) || 0) >= maxNewPerCluster) {
                return true;
            }
            const cStart = Math.max(0, selectedClusters.length - minClusterGap);
            if (cluster) {
                for (let i = cStart; i < selectedClusters.length; i++) {
                    if (selectedClusters[i] === cluster) return true;
                }
            }
            const wStart = Math.max(0, selectedWords.length - 2);
            for (let i = wStart; i < selectedWords.length; i++) {
                if (wordSimilarity(selectedWords[i], meta.wordLower) >= simThreshold) return true;
            }
            return false;
        }

        // Pass 1: strict anti-interference
        for (let i = 0; i < rankedMeta.length; i++) {
            if (selected.length >= size) break;
            const meta = rankedMeta[i];
            if (usedIds.has(meta.id)) continue;
            if (!violatesStrict(meta)) {
                selected.push(meta.w);
                selectedClusters.push(meta.cluster);
                selectedWords.push(meta.wordLower);
                usedIds.add(meta.id);
                if (meta.cluster && meta.isNew) {
                    newClusterCount.set(meta.cluster, (newClusterCount.get(meta.cluster) || 0) + 1);
                }
            }
        }

        // Pass 2: relaxed — still avoid immediate same-cluster adjacency
        if (selected.length < size) {
            for (let i = 0; i < rankedMeta.length; i++) {
                if (selected.length >= size) break;
                const meta = rankedMeta[i];
                if (usedIds.has(meta.id)) continue;
                const lastCluster = selectedClusters.length ? selectedClusters[selectedClusters.length - 1] : '';
                if (meta.cluster && lastCluster && lastCluster === meta.cluster) continue;
                selected.push(meta.w);
                selectedClusters.push(meta.cluster);
                selectedWords.push(meta.wordLower);
                usedIds.add(meta.id);
            }
        }

        // Pass 3: fill remaining if pool is tiny
        if (selected.length < size) {
            for (let i = 0; i < rankedMeta.length; i++) {
                if (selected.length >= size) break;
                const meta = rankedMeta[i];
                if (usedIds.has(meta.id)) continue;
                selected.push(meta.w);
                usedIds.add(meta.id);
            }
        }

        return selected;
    }

    return {
        DEFAULT_WEIGHTS,
        DEFAULT_PREFS,
        STATE_NEW,
        STATE_LEARNING,
        STATE_REVIEW,
        STATE_RELEARNING,
        RATING_AGAIN,
        RATING_HARD,
        RATING_GOOD,
        RATING_EASY,
        PRODUCTIVE_EXERCISES,
        RECEPTIVE_EXERCISES,
        sanitizePrefs,
        migrateLegacyWordToFsrs,
        normalizeFsrs,
        retrievability,
        nextIntervalDays,
        minStabilityForMastery,
        stabilityToLegacyMastery,
        applyEveningAnchor,
        formatIntervalLabel,
        mapQuizOutcomeToRating,
        reviewCard,
        wordSimilarity,
        getClusterKey,
        buildAntiInterferenceSession
    };
}));
