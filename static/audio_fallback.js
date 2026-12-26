(function () {
    'use strict';

    const SINGLE_WORD_RE = /^[a-zA-Z][a-zA-Z'-]{0,40}$/;
    const MAX_CACHE_ENTRIES = 300;
    const FETCH_TIMEOUT_MS = 2200;
    const audioUrlCache = new Map();

    let activeAudio = null;
    let playbackToken = 0;

    function clampRate(rate) {
        const parsed = Number(rate);
        if (!Number.isFinite(parsed) || parsed <= 0) return 1.0;
        return Math.min(2, Math.max(0.5, parsed));
    }

    function setCacheEntry(key, value) {
        if (audioUrlCache.has(key)) {
            audioUrlCache.delete(key);
        } else if (audioUrlCache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = audioUrlCache.keys().next().value;
            if (oldestKey !== undefined) {
                audioUrlCache.delete(oldestKey);
            }
        }
        audioUrlCache.set(key, value);
    }

    function stop() {
        playbackToken += 1;
        if (activeAudio) {
            try {
                activeAudio.pause();
                activeAudio.currentTime = 0;
            } catch {
                // Ignore audio teardown errors
            }
            activeAudio = null;
        }
        if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
            try {
                window.speechSynthesis.cancel();
            } catch {
                // Ignore speechSynthesis cancel errors
            }
        }
    }

    function scoreVoice(voice, preferredLang) {
        if (!voice || !voice.lang) return -1;
        const lang = String(voice.lang).toLowerCase();
        const name = String(voice.name || '').toLowerCase();
        const pref = String(preferredLang || 'en-US').toLowerCase();

        let score = 0;
        if (lang === pref) score += 50;
        else if (lang === 'en-us') score += 45;
        else if (lang === 'en-gb') score += 40;
        else if (lang.startsWith('en')) score += 25;
        else return -1;

        if (name.includes('google')) score += 30;
        if (name.includes('natural')) score += 28;
        if (name.includes('microsoft')) score += 22;
        if (name.includes('samantha') || name.includes('aria') || name.includes('jenny') || name.includes('guy')) {
            score += 10;
        }
        if (voice.localService) score += 2;
        return score;
    }

    function pickBestEnglishVoice(preferredLang) {
        if (typeof window === 'undefined' || !('speechSynthesis' in window) || !window.speechSynthesis) {
            return null;
        }
        let voices = [];
        try {
            voices = window.speechSynthesis.getVoices() || [];
        } catch {
            return null;
        }
        let bestVoice = null;
        let bestScore = -1;
        for (const v of voices) {
            const s = scoreVoice(v, preferredLang);
            if (s > bestScore) {
                bestScore = s;
                bestVoice = v;
            }
        }
        return bestVoice;
    }

    function speakWithSynthesis(text, rate, options) {
        if (typeof window === 'undefined' || !('speechSynthesis' in window) || !window.speechSynthesis) {
            return false;
        }
        try {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(text);
            const preferredLang = (options && options.lang) || 'en-US';
            utter.lang = preferredLang;
            utter.rate = clampRate(rate);
            const voice = pickBestEnglishVoice(preferredLang);
            if (voice) {
                utter.voice = voice;
            }
            window.speechSynthesis.speak(utter);
            return true;
        } catch {
            return false;
        }
    }

    function normalizeAudioUrl(rawUrl) {
        const trimmed = String(rawUrl || '').trim();
        if (!trimmed) return '';
        if (trimmed.startsWith('//')) return 'https:' + trimmed;
        if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return trimmed;
        return '';
    }

    function extractPreferredAudioUrl(entries) {
        if (!Array.isArray(entries)) return '';
        let firstFallback = '';
        for (const entry of entries) {
            const phonetics = entry && Array.isArray(entry.phonetics) ? entry.phonetics : [];
            for (const p of phonetics) {
                const url = normalizeAudioUrl(p && p.audio);
                if (!url) continue;
                if (url.toLowerCase().includes('us.mp3')) {
                    return url;
                }
                if (!firstFallback) {
                    firstFallback = url;
                }
            }
        }
        return firstFallback;
    }

    async function lookupNativeAudioUrl(word) {
        const key = word.toLowerCase();
        if (audioUrlCache.has(key)) {
            return audioUrlCache.get(key);
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            return null;
        }
        if (typeof fetch !== 'function') {
            return null;
        }

        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timerId = controller
            ? setTimeout(() => {
                  try {
                      controller.abort();
                  } catch {
                      // Ignore abort errors
                  }
              }, FETCH_TIMEOUT_MS)
            : null;

        try {
            const resp = await fetch(
                'https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(key),
                controller ? { signal: controller.signal } : undefined
            );
            if (!resp.ok) {
                if (resp.status === 404) {
                    setCacheEntry(key, null);
                }
                return null;
            }
            const data = await resp.json();
            const foundUrl = extractPreferredAudioUrl(data) || null;
            setCacheEntry(key, foundUrl);
            return foundUrl;
        } catch {
            return null;
        } finally {
            if (timerId !== null) clearTimeout(timerId);
        }
    }

    const preloadedAudioMap = new Map();

    function warmAudioElement(url) {
        if (!url || preloadedAudioMap.has(url) || typeof Audio === 'undefined') return;
        try {
            const a = new Audio();
            a.preload = 'auto';
            a.src = url;
            a.load();
            if (preloadedAudioMap.size >= 40) {
                const firstKey = preloadedAudioMap.keys().next().value;
                if (firstKey !== undefined) preloadedAudioMap.delete(firstKey);
            }
            preloadedAudioMap.set(url, a);
        } catch {
            // Ignore preload errors
        }
    }

    function prefetch(text) {
        const cleaned = String(text || '').trim();
        if (!cleaned || !SINGLE_WORD_RE.test(cleaned)) return;
        const key = cleaned.toLowerCase();
        if (audioUrlCache.has(key)) {
            const cached = audioUrlCache.get(key);
            if (cached) warmAudioElement(cached);
            return;
        }
        lookupNativeAudioUrl(cleaned).then((url) => {
            if (url) warmAudioElement(url);
        });
    }

    function playAudioUrl(url, rate, token, onFail) {
        try {
            const audio = preloadedAudioMap.get(url) || new Audio(url);
            try { audio.currentTime = 0; } catch {}
            audio.playbackRate = clampRate(rate);
            activeAudio = audio;

            let failed = false;
            const handleFailure = () => {
                if (failed || token !== playbackToken) return;
                failed = true;
                if (activeAudio === audio) activeAudio = null;
                onFail();
            };

            audio.addEventListener('error', handleFailure, { once: true });
            audio.addEventListener(
                'ended',
                () => {
                    if (activeAudio === audio) activeAudio = null;
                },
                { once: true }
            );

            const playPromise = audio.play();
            if (playPromise && typeof playPromise.catch === 'function') {
                playPromise.catch(handleFailure);
            }
        } catch {
            if (token === playbackToken) onFail();
        }
    }

    function speak(text, rate = 1.0, options = {}) {
        const cleaned = String(text || '').trim();
        if (!cleaned) return;

        stop();
        const token = playbackToken;
        const safeRate = clampRate(rate);

        if (!SINGLE_WORD_RE.test(cleaned)) {
            speakWithSynthesis(cleaned, safeRate, options);
            return;
        }

        const key = cleaned.toLowerCase();
        if (audioUrlCache.has(key)) {
            const cachedUrl = audioUrlCache.get(key);
            if (cachedUrl) {
                playAudioUrl(cachedUrl, safeRate, token, () => {
                    speakWithSynthesis(cleaned, safeRate, options);
                });
            } else {
                speakWithSynthesis(cleaned, safeRate, options);
            }
            return;
        }

        // Instant zero-latency playback: speak immediately via local TTS instead of
        // blocking 1-2s on network fetch, while warming native audio cache in background.
        speakWithSynthesis(cleaned, safeRate, options);
        lookupNativeAudioUrl(cleaned).then((url) => {
            if (url) warmAudioElement(url);
        });
    }

    if (typeof window !== 'undefined') {
        window.VocabAudioEngine = { speak, stop, prefetch };
    }
})();
