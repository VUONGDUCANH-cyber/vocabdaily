        // =========================================================================
        // 1. DỮ LIỆU MẶC ĐỊNH (29 TỪ VỰNG "THE FUTURE OF WORK") & CẤU HÌNH
        // =========================================================================
        const STORAGE_KEY = 'vocabdaily_mochi_deck_v2';
        const WRITING_HISTORY_KEY = 'vocabdaily_writing_history_v1';
        const WRITING_CONFIG_KEY = 'vocabdaily_writing_config_v1';
        const USER_GEMINI_KEY_STORAGE = 'vocabdaily_user_gemini_key';
        const THEME_KEY = 'vocabdaily_theme';
        const ACCENT_KEY = 'vocabdaily_accent';
        const LAST_BACKUP_AT_KEY = 'vocabDaily_lastBackupAt';
        const REVIEW_MODE_KEY = 'vocabdaily_review_mode';
        const DAILY_GOAL_KEY = 'vocabdaily_daily_goal_v1';
        const DAILY_LOG_KEY = 'vocabdaily_daily_log_v1';
        const SESSION_SIZE_KEY = 'vocabdaily_session_size_v1';
        const LEARNING_PREFS_KEY = 'vocabdaily_learning_prefs_v1';
        const STREAK_KEY = 'vocabdaily_streak_v1';
        const INTERRUPTED_SESSION_KEY = 'vocabdaily_interrupted_session_v1';
        const INTERRUPTED_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
        const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

        // Thuật toán SRS (Thời điểm vàng theo đường cong lãng quên)
        const SMART_SESSION_SIZE = 12;

        const EXERCISE_LABELS = {
            context_mcq: 'Chọn nghĩa của từ được gạch chân',
            meaning_to_word_mcq: 'Chọn từ tiếng Anh đúng với nghĩa',
            context_word_mcq: 'Chọn từ thích hợp điền vào chỗ trống',
            word_bank: 'Ghép thẻ từ vào chỗ trống',
            scramble_letters: 'Sắp xếp các mảnh chữ thành từ đúng',
            sentence_order: 'Sắp xếp cụm từ thành câu hoàn chỉnh',
            meaning_ghost_easy: 'Điền từ (gợi ý mờ)',
            meaning_ghost_hard: 'Điền từ (gợi ý ít)',
            context_ghost: 'Điền từ vào câu ngữ cảnh',
            meaning_blank: 'Tự nhớ và gõ lại từ',
            context_blank: 'Tự điền từ vào câu (không gợi ý)',
            audio_to_meaning: 'Nghe và chọn nghĩa đúng',
            meaning_to_audio: 'Chọn phát âm đúng với nghĩa',
            context_to_audio: 'Nghe chọn từ điền vào chỗ trống',
            dictation: 'Nghe và viết lại',
            collocation_blank: 'Điền từ vào cụm kết hợp'
        };
        const AUDIO_EXERCISE_TYPES = new Set(['audio_to_meaning', 'meaning_to_audio', 'context_to_audio', 'dictation']);
        const MCQ_EXERCISE_TYPES = new Set([
            'context_mcq', 'meaning_to_word_mcq', 'context_word_mcq',
            'audio_to_meaning', 'meaning_to_audio', 'context_to_audio'
        ]);
        const TILE_EXERCISE_TYPES = new Set(['word_bank', 'scramble_letters', 'sentence_order']);
        const GHOST_EXERCISE_TYPES = new Set([
            'meaning_ghost_easy', 'meaning_ghost_hard', 'context_ghost',
            'meaning_blank', 'context_blank', 'collocation_blank'
        ]);
        const BASIC_ENGLISH_WORD_BANK = [
            'system', 'process', 'create', 'manage', 'global', 'modern',
            'impact', 'result', 'growth', 'change', 'support', 'method',
            'simple', 'stable', 'reduce', 'design', 'future', 'worker'
        ];
        const SRS_INTERVALS_MS = {
            1: 15 * 60 * 1000,           // Cấp 1: 15 phút
            2: 6 * 60 * 60 * 1000,       // Cấp 2: 6 giờ
            3: 24 * 60 * 60 * 1000,      // Cấp 3: 1 ngày
            4: 3 * 24 * 60 * 60 * 1000,  // Cấp 4: 3 ngày
            5: 7 * 24 * 60 * 60 * 1000   // Cấp 5: 7 ngày
        };
        const LEVEL5_SRS_STEPS_MS = [
            7 * 86400000,
            14 * 86400000,
            30 * 86400000,
            60 * 86400000
        ];
        const GENERIC_TOPICS = new Set(['', 'chưa phân loại', 'sổ tay cá nhân', 'bài đọc mới']);

        const DEFAULT_WORDS = [
            { id: 1, word: "automation", pos: "n", phonetic: "/ˌɔːtəˈmeɪʃn/", meaning: "sự tự động hóa", example: "Full automation on the assembly line allowed the factory to run overnight.", topic: "The Future of Work", mastery: 0 },
            { id: 2, word: "algorithm", pos: "n", phonetic: "/ˈælɡərɪðəm/", meaning: "thuật toán", example: "A search engine uses a complex algorithm to rank web pages.", topic: "The Future of Work", mastery: 0 },
            { id: 3, word: "knowledge economy", pos: "np", phonetic: "/ˈnɒlɪdʒ ɪˈkɒnəmi/", meaning: "nền kinh tế tri thức", example: "In the knowledge economy, data and innovation drive growth.", topic: "The Future of Work", mastery: 0 },
            { id: 4, word: "disruption", pos: "n", phonetic: "/dɪsˈrʌpʃn/", meaning: "sự xáo trộn, gián đoạn", example: "Rapid AI adoption has caused major disruption to traditional workflows.", topic: "The Future of Work", mastery: 0 },
            { id: 5, word: "undergo", pos: "v", phonetic: "/ˌʌndəˈɡəʊ/", meaning: "trải qua", example: "Many office roles will undergo significant changes over the next decade.", topic: "The Future of Work", mastery: 0 },
            { id: 6, word: "devise", pos: "v", phonetic: "/dɪˈvaɪz/", meaning: "nghĩ ra, sáng chế", example: "Engineers had to devise a new method to inspect parts quickly.", topic: "The Future of Work", mastery: 0 },
            { id: 7, word: "upheaval", pos: "n", phonetic: "/ʌpˈhiːvl/", meaning: "biến động lớn", example: "Moving to a new country can bring major upheaval to a family.", topic: "The Future of Work", mastery: 0 },
            { id: 8, word: "redeployment", pos: "n", phonetic: "/ˌriːdɪˈplɔɪmənt/", meaning: "việc bố trí lại nhân sự", example: "Instead of layoffs, the company offered redeployment to other teams.", topic: "The Future of Work", mastery: 0 },
            { id: 9, word: "lean on", pos: "phr.v", phonetic: "/liːn ɒn/", meaning: "dựa vào, phụ thuộc vào", example: "New hires often lean on mentors when handling unfamiliar cases.", topic: "The Future of Work", mastery: 0 },
            { id: 10, word: "trial and error", pos: "np", phonetic: "/ˌtraɪəl ənd ˈerə(r)/", meaning: "sự thử và sai", example: "Learning a complex skill usually takes plenty of trial and error.", topic: "The Future of Work", mastery: 0 },
            { id: 11, word: "transparent", pos: "adj", phonetic: "/trænsˈpærənt/", meaning: "minh bạch, rõ ràng", example: "Regulators want companies to make automated decisions more transparent.", topic: "The Future of Work", mastery: 1 },
            { id: 12, word: "flawed", pos: "adj", phonetic: "/flɔːd/", meaning: "có sai sót, khiếm khuyết", example: "The forecast was based on flawed data, so the projections failed.", topic: "The Future of Work", mastery: 1 },
            { id: 13, word: "assumption", pos: "n", phonetic: "/əˈsʌmpʃn/", meaning: "giả định", example: "That theory rests on the assumption that workers resist digital tools.", topic: "The Future of Work", mastery: 1 },
            { id: 14, word: "appeal", pos: "n", phonetic: "/əˈpiːl/", meaning: "sức hấp dẫn", example: "Lower operating costs are a major part of the appeal of smart software.", topic: "The Future of Work", mastery: 1 },
            { id: 15, word: "output", pos: "n", phonetic: "/ˈaʊtpʊt/", meaning: "sản lượng, đầu ra", example: "Installing newer machines helped the plant raise weekly output.", topic: "The Future of Work", mastery: 1 },
            { id: 16, word: "hold out", pos: "phr.v", phonetic: "/həʊld aʊt/", meaning: "mang lại triển vọng", example: "New tools hold out the prospect of safer and faster work.", topic: "The Future of Work", mastery: 1 },
            { id: 17, word: "grasp", pos: "v", phonetic: "/ɡrɑːsp/", meaning: "hiểu thấu, nắm bắt", example: "It took the junior analyst a week to fully grasp the pricing model.", topic: "The Future of Work", mastery: 1 },
            { id: 18, word: "dilemma", pos: "n", phonetic: "/dɪˈlemə/", meaning: "tình thế khó xử", example: "Strict AI scripts raise a dilemma between efficiency and creativity.", topic: "The Future of Work", mastery: 1 },
            { id: 19, word: "recur", pos: "v", phonetic: "/rɪˈkɜː(r)/", meaning: "tái diễn", example: "Mandatory software updates will recur whenever new rules appear.", topic: "The Future of Work", mastery: 1 },
            { id: 20, word: "secure", pos: "v", phonetic: "/sɪˈkjʊə(r)/", meaning: "bảo đảm, giữ vững", example: "Strong labor laws can help secure job stability during transitions.", topic: "The Future of Work", mastery: 1 },
            { id: 21, word: "lock in", pos: "phr.v", phonetic: "/lɒk ɪn/", meaning: "bảo đảm lâu dài", example: "Collective agreements can lock in paid training rights for workers.", topic: "The Future of Work", mastery: 1 },
            { id: 22, word: "flourishing", pos: "adj", phonetic: "/ˈflʌrɪʃɪŋ/", meaning: "phát triển thịnh vượng", example: "A flourishing startup ecosystem attracts talent and global partners.", topic: "The Future of Work", mastery: 1 },
            { id: 23, word: "dictate", pos: "v", phonetic: "/dɪkˈteɪt/", meaning: "chi phối, quyết định", example: "Scheduling software often dictates which shifts staff get each week.", topic: "The Future of Work", mastery: 1 },
            { id: 24, word: "manipulate", pos: "v", phonetic: "/məˈnɪpjuleɪt/", meaning: "thao túng", example: "Some users tried to manipulate the scoring system with skewed data.", topic: "The Future of Work", mastery: 1 },
            { id: 25, word: "resent", pos: "v", phonetic: "/rɪˈzent/", meaning: "bất mãn với, phẫn nộ", example: "Employees often resent constant monitoring that feels unfair.", topic: "The Future of Work", mastery: 1 },
            { id: 26, word: "intrusion", pos: "n", phonetic: "/ɪnˈtruːʒn/", meaning: "sự can thiệp không mong muốn", example: "Staff complained about the intrusion of tracking tools into breaks.", topic: "The Future of Work", mastery: 1 },
            { id: 27, word: "redundant", pos: "adj", phonetic: "/rɪˈdʌndənt/", meaning: "bị cho thôi việc (dư thừa)", example: "Dozens of administrative staff were made redundant after closure.", topic: "The Future of Work", mastery: 1 },
            { id: 28, word: "at risk", pos: "prep.p", phonetic: "/æt rɪsk/", meaning: "có nguy cơ bị ảnh hưởng", example: "Routine data-entry jobs are increasingly at risk from automation.", topic: "The Future of Work", mastery: 1 },
            { id: 29, word: "echo", pos: "v", phonetic: "/ˈekəʊ/", meaning: "gợi nét tương đồng với", example: "Modern debates over AI echo earlier arguments about factory rules.", topic: "The Future of Work", mastery: 1 }
        ];

        const MOCHI_TIPS = [
            "Nhấn Tab bất kỳ lúc nào để nghe lại phát âm.",
            "Ôn theo Thời Điểm Vàng giúp duy trì trí nhớ dài hạn hiệu quả hơn.",
            "Từ trả lời sai sẽ tự động được nhắc lại sau 5 phút.",
            "Cấp 4 và Cấp 5 tập trung vào ngữ cảnh và kỹ năng nghe viết.",
            "Sử dụng mục Luyện viết để áp dụng trực tiếp từ mới vào câu.",
            "Bôi đen cụm từ trong bài đọc ở mục Quét AI để tra và lưu nhanh."
        ];

        // =========================================================================
        // 2. TRẠNG THÁI ỨNG DỤNG (STATE)
        // =========================================================================
        let vocabDeck = [];
        let activeTab = 'review';
        let streakCount = 0;
        let sessionSize = SMART_SESSION_SIZE;
        let dailyGoal = 15;
        let dailyLog = {};
        let sfxEnabled = true;
        let currentUser = null;
        let authMode = 'login';
        let pendingImportMode = 'merge';
        let editingWordId = null;
        let serverConfig = {
            googleClientId: '',
            aiServerAvailable: false,
            dailyAiLimit: 15,
            model: DEFAULT_GEMINI_MODEL
        };
        let aiQuota = { used: 0, limit: 15, remaining: 15 };

        // Quiz state
        let sessionQueue = [];
        let sessionPool = [];
        let currentIndex = 0;
        let currentWordObj = null;
        let currentQuestionItem = null;
        let currentMode = 'meaning_ghost_easy';
        let activeReviewMode = 'typing'; // typing | flashcard | choice
        let sessionReviewMode = 'typing'; // effective mode for current session (never overwrites saved preference)
        let flashcardFlipped = false;
        let currentChoiceData = null;
        let currentMcqData = null;
        let currentTileData = null;
        let retryTracker = {};
        let questionStartedAt = 0;
        let learningPrefs = (() => {
            const fallback = {
                srsEngine: 'fsrs',
                desiredRetention: 0.9,
                eveningAnchorEnabled: true,
                eveningStartHour: 20,
                eveningEndHour: 22,
                directionProfile: 'balanced'
            };
            try {
                const raw = localStorage.getItem(LEARNING_PREFS_KEY);
                const parsed = raw ? JSON.parse(raw) : fallback;
                return (typeof window !== 'undefined' && window.FsrsEngine)
                    ? window.FsrsEngine.sanitizePrefs(parsed)
                    : { ...fallback, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
            } catch (e) {
                return fallback;
            }
        })();

        function getLearningPrefs() {
            return (typeof window !== 'undefined' && window.FsrsEngine)
                ? window.FsrsEngine.sanitizePrefs(learningPrefs)
                : learningPrefs;
        }

        function saveLearningPrefs(partial) {
            const next = { ...getLearningPrefs(), ...(partial && typeof partial === 'object' ? partial : {}) };
            learningPrefs = (typeof window !== 'undefined' && window.FsrsEngine)
                ? window.FsrsEngine.sanitizePrefs(next)
                : next;
            try {
                localStorage.setItem(LEARNING_PREFS_KEY, JSON.stringify(learningPrefs));
            } catch (e) {}
            syncLearningPrefsUi();
            saveDeckToStorage();
            refreshDashboardChart();
            return learningPrefs;
        }

        function syncLearningPrefsUi() {
            const p = getLearningPrefs();
            const retEl = document.getElementById('prefRetentionSelect');
            const toggleEl = document.getElementById('prefEveningToggle');
            const hourEl = document.getElementById('prefEveningHourSelect');
            const dirEl = document.getElementById('prefDirectionSelect');
            const pillEl = document.getElementById('fsrsPrefsSummaryPill');
            if (retEl) retEl.value = String(p.desiredRetention);
            if (toggleEl) toggleEl.checked = Boolean(p.eveningAnchorEnabled);
            if (hourEl) {
                hourEl.value = String(p.eveningStartHour);
                hourEl.disabled = !p.eveningAnchorEnabled;
            }
            if (dirEl) dirEl.value = p.directionProfile || 'balanced';
            if (pillEl) {
                const pct = Math.round((Number(p.desiredRetention) || 0.9) * 100);
                const anchor = p.eveningAnchorEnabled ? `${String(p.eveningStartHour).padStart(2, '0')}:00` : 'Tắt neo tối';
                const dirTag = p.directionProfile === 'receptive'
                    ? 'L2→L1'
                    : (p.directionProfile === 'productive' ? 'L1→L2' : 'Cân bằng');
                pillEl.textContent = `${pct}% · ${anchor} · ${dirTag}`;
            }
        }

        function onLearningPrefChange() {
            const retEl = document.getElementById('prefRetentionSelect');
            const toggleEl = document.getElementById('prefEveningToggle');
            const hourEl = document.getElementById('prefEveningHourSelect');
            const dirEl = document.getElementById('prefDirectionSelect');
            saveLearningPrefs({
                desiredRetention: retEl ? Number(retEl.value) : 0.9,
                eveningAnchorEnabled: toggleEl ? Boolean(toggleEl.checked) : true,
                eveningStartHour: hourEl ? Number(hourEl.value) : 20,
                directionProfile: dirEl ? String(dirEl.value) : 'balanced'
            });
            showToast('Đã cập nhật cấu hình FSRS & chiều truy xuất!', 'success');
        }
        let muteAudioExercisesForSession = false;
        let isLearnNewMode = false;
        let isQuizActive = false;
        let isAnswered = false;
        let currentQuestionTypoUsed = false;
        let correctCount = 0;
        let wrongWordsList = [];

        // Ghost typing state
        let targetChars = [];
        let typedChars = [];
        let hintIndices = new Set();
        let cursorPos = 0;

        // Scanner state
        let lastScannedExtracted = [];
        let rightDragActive = false;
        let rightDragStartIdx = -1;
        let rightDragEndIdx = -1;
        let pendingRightClickPhrase = '';

        // Writing state
        let writingSelectedWords = [];
        let writingHistory = [];
        let lastGradedGoodWords = [];

        // Speech synthesis
        let preferredVoice = null;
        let preferredAccent = 'en-US';
        let audioCtx = null;

        // =========================================================================
        // 3. TIỆN ÍCH CHUNG, ÂM THANH & PHÁO GIẤY
        // =========================================================================
        function escapeHtml(str) {
            return String(str || '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        function shuffleArray(arr) {
            const copy = [...arr];
            for (let i = copy.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [copy[i], copy[j]] = [copy[j], copy[i]];
            }
            return copy;
        }

        function stripVietnameseToAscii(ch) {
            return ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
        }

        function splitMeaningAndNotes(rawMeaning) {
            const text = String(rawMeaning || '').trim();
            if (!text) return { core: '', notes: [] };
            const parts = text.split(/\s*(?:·|•)\s*(?=(?:Pattern|Band|Collocation|Word\s*Family|Note|Ghi\s*chú|Sắc\s*thái)\b)/i);
            const coreRaw = parts[0] || text;
            const pipeSplit = coreRaw.split(/\s*\|\s*/);
            const core = (pipeSplit[0] || '').trim();
            const notes = [];
            if (pipeSplit.length > 1) {
                notes.push(pipeSplit.slice(1).join(' · ').trim());
            }
            for (let i = 1; i < parts.length; i++) {
                const p = parts[i].trim();
                if (!p || /^Band\s*\d/i.test(p)) continue;
                notes.push(p);
            }
            return { core: core || text, notes };
        }

        const exampleViCache = new Map();

        async function fetchViTranslation(text) {
            const cleaned = String(text || '').trim();
            if (!cleaned) return '';
            if (exampleViCache.has(cleaned)) return exampleViCache.get(cleaned);
            const res = await fetch('/api/translate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: cleaned })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.vi) {
                throw new Error(data.error || 'Không thể dịch câu ví dụ.');
            }
            exampleViCache.set(cleaned, data.vi);
            return data.vi;
        }

        function prefetchExampleTranslation(wordObj) {
            if (!wordObj || !wordObj.example) return;
            const enText = String(wordObj.example).trim();
            if (!enText) return;
            if (wordObj.exampleVi && String(wordObj.exampleVi).trim()) {
                exampleViCache.set(enText, String(wordObj.exampleVi).trim());
                return;
            }
            if (exampleViCache.has(enText)) return;
            fetchViTranslation(enText)
                .then(vi => {
                    if (!vi) return;
                    wordObj.exampleVi = vi;
                    const deckWord = vocabDeck.find(w => w.id === wordObj.id);
                    if (deckWord && !deckWord.exampleVi) {
                        deckWord.exampleVi = vi;
                        saveDeckToStorage();
                    }
                })
                .catch(() => {});
        }

        async function toggleExampleTranslate(scope) {
            const isFb = scope === 'fb';
            const srcEl = document.getElementById(isFb ? 'fbExample' : 'fcExample');
            const viEl = document.getElementById(isFb ? 'fbExampleVi' : 'fcExampleVi');
            const btnEl = document.getElementById(isFb ? 'btnTranslateFbEx' : 'btnTranslateFcEx');
            if (!srcEl || !viEl) return;
            const enText = (srcEl.textContent || '').trim();
            if (!enText) return;

            if (!viEl.classList.contains('hidden') && viEl.dataset.src === enText) {
                viEl.classList.add('hidden');
                return;
            }
            const instant = (currentWordObj && currentWordObj.example === enText && currentWordObj.exampleVi)
                ? String(currentWordObj.exampleVi).trim()
                : (exampleViCache.get(enText) || '');
            if (instant) {
                exampleViCache.set(enText, instant);
                viEl.dataset.src = enText;
                viEl.textContent = instant;
                viEl.classList.remove('hidden');
                return;
            }
            if (btnEl) btnEl.disabled = true;
            viEl.textContent = 'Đang dịch...';
            viEl.classList.remove('hidden');
            try {
                const vi = await fetchViTranslation(enText);
                viEl.dataset.src = enText;
                viEl.textContent = vi;
                if (currentWordObj && currentWordObj.example === enText) {
                    currentWordObj.exampleVi = vi;
                    const deckWord = vocabDeck.find(w => w.id === currentWordObj.id);
                    if (deckWord && !deckWord.exampleVi) {
                        deckWord.exampleVi = vi;
                        saveDeckToStorage();
                    }
                }
            } catch (e) {
                viEl.textContent = e.message || 'Tạm thời không dịch được.';
            } finally {
                if (btnEl) btnEl.disabled = false;
            }
        }

        async function toggleNotebookExampleTranslate(btnEl) {
            if (!btnEl) return;
            const wrap = btnEl.closest('.nb-expand-detail');
            if (!wrap) return;
            const enText = (btnEl.dataset.ex || '').trim();
            const viEl = wrap.querySelector('.nb-ex-vi');
            if (!enText || !viEl) return;
            if (!viEl.classList.contains('hidden') && viEl.dataset.src === enText) {
                viEl.classList.add('hidden');
                return;
            }
            if (viEl.dataset.src === enText && viEl.textContent.trim()) {
                viEl.classList.remove('hidden');
                return;
            }
            btnEl.disabled = true;
            viEl.textContent = 'Đang dịch...';
            viEl.classList.remove('hidden');
            try {
                const vi = await fetchViTranslation(enText);
                viEl.dataset.src = enText;
                viEl.textContent = vi;
            } catch (e) {
                viEl.textContent = e.message || 'Tạm thời không dịch được.';
            } finally {
                btnEl.disabled = false;
            }
        }

        function renderFlashcardMeaning(rawMeaning) {
            const parsed = splitMeaningAndNotes(rawMeaning);
            const mEl = document.getElementById('fcMeaning');
            const nEl = document.getElementById('fcNotes');
            if (mEl) mEl.textContent = parsed.core;
            if (nEl) {
                if (parsed.notes.length > 0) {
                    nEl.innerHTML = parsed.notes.map(note =>
                        `<div class="rounded-xl bg-amber-50/90 border border-[#F2DFC1] px-3 py-1.5 text-xs font-semibold text-[#7A6252] leading-snug">${escapeHtml(note)}</div>`
                    ).join('');
                    nEl.classList.remove('hidden');
                } else {
                    nEl.innerHTML = '';
                    nEl.classList.add('hidden');
                }
            }
        }

        function normalizeWordItem(item) {
            const rawM = item.mastery;
            const parsedM = (rawM === undefined || rawM === null || rawM === '') ? 0 : Number(rawM);
            const mastery = Number.isFinite(parsedM) ? Math.min(5, Math.max(0, Math.trunc(parsedM))) : 0;
            const masteryStreak = Math.min(100, Math.max(0, Math.trunc(Number(item.masteryStreak) || 0)));
            const freqRaw = String(item.frequencyBand || 'other').trim().toLowerCase();
            const frequencyBand = ['ngsl', 'bnc2000', 'awl', 'aswl', 'other'].includes(freqRaw) ? freqRaw : 'other';
            const normalized = {
                id: Math.trunc(Number(item.id)) || (Date.now() + Math.floor(Math.random() * 1000)),
                word: String(item.word || '').trim(),
                pos: String(item.pos || 'n').trim(),
                phonetic: String(item.phonetic || '').trim(),
                meaning: String(item.meaning || '').trim(),
                example: String(item.example || '').trim(),
                exampleVi: String(item.exampleVi || item.exVi || '').trim(),
                topic: String(item.topic || 'Chưa phân loại').trim(),
                collocation: String(item.collocation || '').trim(),
                semanticCluster: String(item.semanticCluster || '').trim(),
                frequencyBand,
                stressPattern: String(item.stressPattern || '').trim(),
                mastery,
                lastReviewedAt: Number(item.lastReviewedAt) || 0,
                nextReviewAt: Number(item.nextReviewAt) || 0,
                wrongCount: Number(item.wrongCount) || 0,
                reviewCount: Number(item.reviewCount) || 0,
                masteryStreak,
                dormant: Boolean(item.dormant),
                addedAt: Number(item.addedAt) || Date.now()
            };
            if (typeof window !== 'undefined' && window.FsrsEngine) {
                normalized.fsrs = window.FsrsEngine.normalizeFsrs({ ...normalized, fsrs: item.fsrs });
            } else if (item.fsrs && typeof item.fsrs === 'object') {
                normalized.fsrs = item.fsrs;
            }
            return normalized;
        }

        function normalizeWritingEntry(raw) {
            if (!raw || typeof raw !== 'object') return null;
            const entryId = Math.trunc(Number(raw.id)) || 0;
            const viText = String(raw.viText || '').trim();
            if (entryId <= 0 || !viText) return null;
            const rawTargets = Array.isArray(raw.targetWords) ? raw.targetWords : [];
            return {
                id: entryId,
                createdAt: Math.trunc(Number(raw.createdAt)) || entryId,
                topic: String(raw.topic || 'Tổng hợp').trim().slice(0, 120),
                targetWords: rawTargets
                    .filter(t => t && typeof t === 'object' && String(t.word || '').trim())
                    .slice(0, 20)
                    .map(t => ({
                        word: String(t.word || '').trim(),
                        meaning: String(t.meaning || '').trim(),
                        pos: String(t.pos || 'n').trim()
                    })),
                viText: viText.slice(0, 4000),
                userAnswer: String(raw.userAnswer || '').slice(0, 6000),
                score: Math.min(100, Math.max(0, Math.round(Number(raw.score) || 0))),
                summary: String(raw.summary || '').slice(0, 1500),
                gradeResult: (raw.gradeResult && typeof raw.gradeResult === 'object') ? raw.gradeResult : null
            };
        }

        function showToast(message, type = 'info') {
            const container = document.getElementById('toastContainer');
            if (!container) return;
            const colors = {
                success: 'bg-emerald-500 text-white border-emerald-600',
                error: 'bg-rose-500 text-white border-rose-600',
                warning: 'bg-amber-400 text-neutral-900 border-amber-500',
                info: 'bg-neutral-800 text-white border-neutral-900'
            };
            const el = document.createElement('div');
            el.className = `pointer-events-auto px-4 py-3 rounded-2xl border-b-4 shadow-lg text-xs sm:text-sm font-extrabold transition-all duration-300 translate-x-6 opacity-0 ${colors[type] || colors.info}`;
            el.textContent = message;
            container.appendChild(el);
            requestAnimationFrame(() => {
                el.classList.remove('translate-x-6', 'opacity-0');
            });
            setTimeout(() => {
                el.classList.add('translate-x-6', 'opacity-0');
                setTimeout(() => el.remove(), 300);
            }, 3200);
        }

        let sfxVolume = 0.8;
        try {
            const savedVol = Number(localStorage.getItem('vocabdaily_sfx_volume'));
            if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 100) {
                sfxVolume = savedVol / 100;
                if (sfxVolume === 0) sfxEnabled = false;
            }
        } catch (e) {}

        function playSfx(type) {
            if (!sfxEnabled || sfxVolume <= 0) return;
            try {
                if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                if (audioCtx.state === 'suspended') audioCtx.resume();
                const now = audioCtx.currentTime;
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                const vol = Math.max(0.01, Math.min(1, sfxVolume));

                if (type === 'key') {
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(560, now);
                    gain.gain.setValueAtTime(0.035 * vol, now);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
                    osc.start(now);
                    osc.stop(now + 0.05);
                } else if (type === 'click') {
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(420, now);
                    osc.frequency.exponentialRampToValueAtTime(640, now + 0.06);
                    gain.gain.setValueAtTime(0.05 * vol, now);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
                    osc.start(now);
                    osc.stop(now + 0.08);
                } else if (type === 'correct') {
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(523.25, now);
                    osc.frequency.setValueAtTime(659.25, now + 0.08);
                    osc.frequency.setValueAtTime(783.99, now + 0.16);
                    gain.gain.setValueAtTime(0.09 * vol, now);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
                    osc.start(now);
                    osc.stop(now + 0.36);
                } else if (type === 'wrong') {
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(220, now);
                    osc.frequency.linearRampToValueAtTime(160, now + 0.22);
                    gain.gain.setValueAtTime(0.06, now);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
                    osc.start(now);
                    osc.stop(now + 0.26);
                } else if (type === 'win') {
                    const notes = [523.25, 659.25, 783.99, 1046.5];
                    notes.forEach((f, idx) => {
                        const o = audioCtx.createOscillator();
                        const g = audioCtx.createGain();
                        o.type = 'triangle';
                        o.connect(g);
                        g.connect(audioCtx.destination);
                        o.frequency.setValueAtTime(f, now + idx * 0.09);
                        g.gain.setValueAtTime(0.08, now + idx * 0.09);
                        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.28);
                        o.start(now + idx * 0.09);
                        o.stop(now + idx * 0.09 + 0.3);
                    });
                }
            } catch (e) {}
        }

        let themePreference = 'light';

        function resolveTheme(pref) {
            if (pref === 'system') {
                return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
            }
            return pref === 'dark' ? 'dark' : 'light';
        }

        function applyTheme(theme) {
            const safe = theme === 'dark' ? 'dark' : 'light';
            document.documentElement.setAttribute('data-theme', safe);
            const btn = document.getElementById('themeToggleBtn');
            if (btn) {
                btn.innerHTML = `<svg class="ic ic-lg" aria-hidden="true"><use href="#i-${safe === 'dark' ? 'sun' : 'moon'}"/></svg>`;
                btn.setAttribute('aria-pressed', String(safe === 'dark'));
            }
            const quickBtn = document.getElementById('btnStudyQuickTheme');
            const quickIcon = document.getElementById('studyQuickThemeIcon');
            const quickLabel = document.getElementById('studyQuickThemeLabel');
            if (quickBtn) quickBtn.setAttribute('aria-pressed', String(safe === 'dark'));
            if (quickIcon) quickIcon.textContent = safe === 'dark' ? '☀️' : '🌙';
            if (quickLabel) quickLabel.textContent = safe === 'dark' ? 'Ngày' : 'Đêm';
            const toggle = document.getElementById('settingDarkModeToggle');
            if (toggle) toggle.checked = safe === 'dark';
            document.querySelectorAll('#themePrefGroup [data-theme-pref]').forEach(el => {
                el.classList.toggle('is-active', el.dataset.themePref === themePreference);
            });
        }

        function setThemePreference(pref) {
            playSfx('click');
            themePreference = (pref === 'dark' || pref === 'system') ? pref : 'light';
            try { localStorage.setItem(THEME_KEY, themePreference); } catch (e) {}
            applyTheme(resolveTheme(themePreference));
        }

        function toggleTheme() {
            const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
            setThemePreference(cur === 'dark' ? 'light' : 'dark');
        }

        function initTheme() {
            let saved = '';
            try { saved = localStorage.getItem(THEME_KEY) || ''; } catch (e) {}
            themePreference = (saved === 'dark' || saved === 'system') ? saved : 'light';
            applyTheme(resolveTheme(themePreference));
            if (window.matchMedia) {
                const mq = window.matchMedia('(prefers-color-scheme: dark)');
                const onChange = () => {
                    if (themePreference === 'system') applyTheme(resolveTheme('system'));
                };
                if (mq.addEventListener) mq.addEventListener('change', onChange);
            }
        }

        function renderSfxIcon() {
            const btn = document.getElementById('sfxToggleBtn');
            const slot = document.getElementById('sfxIconSlot');
            const pill = document.getElementById('sfxStatusPill');
            const quizSfx = document.getElementById('quizSfxBtn');
            const iconSvg = `<svg class="ic" aria-hidden="true"><use href="#i-${sfxEnabled ? 'volume' : 'volume-x'}"/></svg>`;
            if (slot) slot.innerHTML = iconSvg;
            if (quizSfx) {
                quizSfx.innerHTML = iconSvg;
                quizSfx.setAttribute('aria-pressed', String(sfxEnabled));
            }
            if (pill) {
                pill.textContent = sfxEnabled ? 'Bật' : 'Tắt';
                pill.className = sfxEnabled
                    ? 'px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold'
                    : 'px-2 py-0.5 rounded-full bg-neutral-200 text-neutral-600 text-[10px] font-extrabold';
            }
            if (btn) btn.setAttribute('aria-pressed', String(sfxEnabled));
        }

        // =========================================================================
        // CHẾ ĐỘ TẬP TRUNG (FOCUS MODE) & POPOVER PHÍM TẮT
        // =========================================================================
        const FOCUS_MODE_KEY = 'vocabdaily_focus_mode';

        function getFocusModePreference() {
            try {
                const v = localStorage.getItem(FOCUS_MODE_KEY);
                if (v === 'off') return false;
            } catch (e) {}
            return true;
        }

        function setFocusMode(enabled, persist = false) {
            const on = Boolean(enabled);
            document.body.classList.toggle('is-focus-mode', on);
            if (persist) {
                try { localStorage.setItem(FOCUS_MODE_KEY, on ? 'on' : 'off'); } catch (e) {}
            }
            const btn = document.getElementById('quizFocusToggleBtn');
            if (btn) {
                btn.setAttribute('aria-pressed', String(on));
                btn.classList.toggle('text-[#F59E0B]', on);
                btn.classList.toggle('bg-amber-50', on);
            }
        }

        function toggleFocusMode() {
            if (!isQuizActive) return;
            playSfx('click');
            const next = !document.body.classList.contains('is-focus-mode');
            setFocusMode(next, true);
        }

        function closeQuizShortcutPopover() {
            const pop = document.getElementById('quizShortcutPopover');
            const btn = document.getElementById('quizShortcutHelpBtn');
            if (pop) pop.classList.add('hidden');
            if (btn) btn.setAttribute('aria-expanded', 'false');
        }

        function toggleQuizShortcutPopover() {
            const pop = document.getElementById('quizShortcutPopover');
            const btn = document.getElementById('quizShortcutHelpBtn');
            if (!pop || !btn) return;
            playSfx('click');
            const willOpen = pop.classList.contains('hidden');
            pop.classList.toggle('hidden', !willOpen);
            btn.setAttribute('aria-expanded', String(willOpen));
        }

        document.addEventListener('click', (e) => {
            const pop = document.getElementById('quizShortcutPopover');
            const btn = document.getElementById('quizShortcutHelpBtn');
            if (pop && !pop.classList.contains('hidden') && !pop.contains(e.target) && btn && !btn.contains(e.target)) {
                closeQuizShortcutPopover();
            }
        });

        function toggleSfx() {
            sfxEnabled = !sfxEnabled;
            renderSfxIcon();
            if (sfxEnabled) playSfx('click');
        }

        function launchConfetti(count = 28) {
            const palette = ['#F59E0B', '#14B8A6', '#D97706', '#16A34A', '#38BDF8', '#FB7185'];
            for (let i = 0; i < count; i++) {
                const p = document.createElement('div');
                p.className = 'confetti-piece';
                p.style.left = Math.random() * 100 + 'vw';
                p.style.backgroundColor = palette[i % palette.length];
                p.style.animationDuration = (1.5 + Math.random() * 1.6) + 's';
                p.style.animationDelay = (Math.random() * 0.25) + 's';
                document.body.appendChild(p);
                setTimeout(() => p.remove(), 3500);
            }
        }

        function petMochiMascot() {
            playSfx('click');
            const tipEl = document.getElementById('mochiTipBubble');
            if (tipEl) tipEl.textContent = MOCHI_TIPS[Math.floor(Math.random() * MOCHI_TIPS.length)];
        }

        // Speech Synthesis & US/UK Accent Preference
        function getAccentPreference() {
            try {
                const saved = localStorage.getItem(ACCENT_KEY);
                return saved === 'en-GB' ? 'en-GB' : 'en-US';
            } catch (e) {
                return 'en-US';
            }
        }

        function renderAccentToggle() {
            document.querySelectorAll('#accentToggleGroup [data-accent]').forEach(btn => {
                const isActive = btn.dataset.accent === preferredAccent;
                btn.classList.toggle('is-active', isActive);
                btn.setAttribute('aria-pressed', String(isActive));
            });
        }

        function setAccentPreference(accent) {
            preferredAccent = accent === 'en-GB' ? 'en-GB' : 'en-US';
            try { localStorage.setItem(ACCENT_KEY, preferredAccent); } catch (e) {}
            renderAccentToggle();
            loadVoices();
            playSfx('click');
        }

        function loadVoices() {
            if (!('speechSynthesis' in window)) return;
            const voices = window.speechSynthesis.getVoices();
            const wantGb = preferredAccent === 'en-GB';
            const primaryRe = wantGb ? /en-GB/i : /en-US/i;
            const fallbackRe = wantGb ? /en-US/i : /en-GB/i;
            preferredVoice =
                voices.find(v => primaryRe.test(v.lang) && /Google|Natural|Samantha|Aria|Daniel|Libby|Sonia/i.test(v.name)) ||
                voices.find(v => primaryRe.test(v.lang)) ||
                voices.find(v => fallbackRe.test(v.lang)) ||
                voices.find(v => /^en/i.test(v.lang)) ||
                null;
        }
        if ('speechSynthesis' in window) {
            loadVoices();
            window.speechSynthesis.onvoiceschanged = loadVoices;
        }

        function speakText(text, rate = 1.0) {
            if (!text) return;
            const accent = preferredAccent === 'en-GB' ? 'en-GB' : 'en-US';
            if (accent === 'en-US' && window.VocabAudioEngine && typeof window.VocabAudioEngine.speak === 'function') {
                try {
                    window.VocabAudioEngine.speak(text, rate, { lang: accent });
                    return;
                } catch (e) {}
            }
            if ('speechSynthesis' in window) {
                try {
                    window.speechSynthesis.cancel();
                    const utter = new SpeechSynthesisUtterance(text);
                    utter.lang = accent;
                    utter.rate = rate;
                    if (!preferredVoice || !new RegExp(`^${accent}$`, 'i').test(preferredVoice.lang || '')) {
                        loadVoices();
                    }
                    if (preferredVoice) utter.voice = preferredVoice;
                    window.speechSynthesis.speak(utter);
                    return;
                } catch (e) {}
            }
            if (window.VocabAudioEngine && typeof window.VocabAudioEngine.speak === 'function') {
                try { window.VocabAudioEngine.speak(text, rate, { lang: accent }); } catch (e) {}
            }
        }

        function speakCurrentWord(rate = 1.0) {
            if (!currentWordObj) return;
            speakText(currentWordObj.word, rate);
        }

        // =========================================================================
        // 4. THUẬT TOÁN SRS (THỜI ĐIỂM VÀNG)
        // =========================================================================
        function formatDurationVi(ms) {
            if (ms < 60000) {
                const secs = Math.max(1, Math.round(ms / 1000));
                return `${secs} giây`;
            }
            const totalMin = Math.max(1, Math.round(ms / 60000));
            if (totalMin < 60) return `${totalMin} phút`;
            const hours = Math.floor(totalMin / 60);
            const mins = totalMin % 60;
            if (hours < 24) return mins > 0 ? `${hours} giờ ${mins} phút` : `${hours} giờ`;
            const days = Math.floor(hours / 24);
            const remH = hours % 24;
            return remH > 0 ? `${days} ngày ${remH} giờ` : `${days} ngày`;
        }

        function getWordSrsStatus(word, now = Date.now()) {
            const lvl = Math.min(5, Math.max(1, Number(word.mastery) || 1));
            const wrongCount = Number(word.wrongCount) || 0;
            const reviewCount = Number(word.reviewCount) || 0;
            const lastReviewedAt = Number(word.lastReviewedAt) || 0;
            const nextReviewAt = Number(word.nextReviewAt) || 0;
            const hasFsrs = typeof window !== 'undefined' && Boolean(window.FsrsEngine);
            const fsrs = hasFsrs ? window.FsrsEngine.normalizeFsrs(word) : null;
            const elapsedDays = lastReviewedAt > 0 ? Math.max(0, (now - lastReviewedAt) / 86400000) : 0;
            const retrievability = (hasFsrs && fsrs && fsrs.stability > 0)
                ? window.FsrsEngine.retrievability(elapsedDays, fsrs.stability)
                : null;

            if (reviewCount === 0 && !lastReviewedAt) {
                return {
                    isDue: true,
                    status: 'new',
                    retrievability: null,
                    urgency: 70 + (6 - lvl) * 5,
                    reason: lvl === 0 ? '🆕 Từ mới' : '📌 Mới học'
                };
            }

            if (nextReviewAt <= now) {
                const overdueHours = Math.max(0, (now - nextReviewAt) / 3600000);
                const rBoost = retrievability !== null ? (1 - retrievability) * 140 : 0;
                const reason = wrongCount >= 2
                    ? '⚠️ Hay nhầm'
                    : (retrievability !== null
                        ? `🧠 Nhớ ${Math.round(retrievability * 100)}% · Đến hạn ôn`
                        : (overdueHours > 2 ? '⏰ Quá hạn ôn' : '⚡ Đến giờ vàng'));
                return {
                    isDue: true,
                    status: 'overdue',
                    retrievability,
                    urgency: 100 + rBoost + Math.min(80, overdueHours * 2) + wrongCount * 15 + (6 - lvl) * 8,
                    reason
                };
            }

            const msLeft = nextReviewAt - now;
            return {
                isDue: false,
                status: 'scheduled',
                remainMs: msLeft,
                retrievability,
                urgency: Math.max(1, 45 - msLeft / 3600000) + (retrievability !== null ? (1 - retrievability) * 30 : 0) + wrongCount * 5,
                reason: retrievability !== null
                    ? `⏳ Còn ${formatDurationVi(msLeft)} · ${Math.round(retrievability * 100)}%`
                    : `⏳ Còn ${formatDurationVi(msLeft)}`
            };
        }

        function getSmartRecommendation(pool, limit = SMART_SESSION_SIZE) {
            const now = Date.now();
            const activePool = Array.isArray(pool) ? pool.filter(w => !w.dormant) : [];
            const scored = activePool.map(w => ({ word: w, srs: getWordSrsStatus(w, now) }));
            const dueCount = scored.filter(x => x.srs.isDue).length;
            const hasAntiEngine = typeof window !== 'undefined'
                && window.FsrsEngine
                && typeof window.FsrsEngine.buildAntiInterferenceSession === 'function';

            if (dueCount > 0) {
                let selected;
                if (hasAntiEngine) {
                    const dueWords = scored.filter(x => x.srs.isDue).map(x => x.word);
                    const picked = window.FsrsEngine.buildAntiInterferenceSession(dueWords, limit, now);
                    const srsById = new Map(scored.map(x => [x.word.id, x.srs]));
                    selected = picked.map(w => ({ word: w, srs: srsById.get(w.id) || getWordSrsStatus(w, now) }));
                } else {
                    selected = scored
                        .filter(x => x.srs.isDue)
                        .sort((a, b) => b.srs.urgency - a.srs.urgency)
                        .slice(0, limit);
                }
                return {
                    mode: 'due',
                    totalDue: dueCount,
                    selected,
                    nextDueInMs: 0
                };
            }

            const earlyLimit = Math.min(8, activePool.length);
            let selected;
            if (hasAntiEngine) {
                const picked = window.FsrsEngine.buildAntiInterferenceSession(activePool, earlyLimit, now, { includeFuture: true });
                const srsById = new Map(scored.map(x => [x.word.id, x.srs]));
                selected = picked.map(w => ({ word: w, srs: srsById.get(w.id) || getWordSrsStatus(w, now) }));
            } else {
                selected = scored.sort((a, b) => b.srs.urgency - a.srs.urgency).slice(0, earlyLimit);
            }
            const earliestRemain = scored.reduce((min, x) => Math.min(min, x.srs.remainMs || Infinity), Infinity);
            return {
                mode: 'early',
                totalDue: 0,
                selected,
                nextDueInMs: Number.isFinite(earliestRemain) ? earliestRemain : 0
            };
        }

        // =========================================================================
        // 5. LƯU TRỮ ĐA NGƯỜI DÙNG, TÀI KHOẢN & CÀI ĐẶT AI (GUEST + CLOUD SYNC)
        // =========================================================================
        function getPersonalGeminiKey() {
            try {
                return (localStorage.getItem(USER_GEMINI_KEY_STORAGE) || '').trim();
            } catch (e) {
                return '';
            }
        }

        function isAnyModalOpen() {
            const modalIds = [
                'authModal', 'accountHubModal', 'accountSideDrawer', 'editWordModal',
                'goalModal', 'exitQuizConfirmModal', 'renameTopicModal', 'deleteTopicModal',
                'supportCenterModal', 'leftStatsDrawer'
            ];
            return modalIds.some(id => {
                const el = document.getElementById(id);
                return el && !el.classList.contains('hidden');
            });
        }

        function closeModal(id) {
            const el = document.getElementById(id);
            if (el) el.classList.add('hidden');
        }

        function closeAllModals() {
            ['authModal', 'accountHubModal', 'editWordModal', 'goalModal', 'exitQuizConfirmModal', 'renameTopicModal', 'deleteTopicModal'].forEach(closeModal);
            closeAccountMenu();
        }

        function getProfileAvatarUrl() {
            if (currentUser && currentUser.avatarUrl) return currentUser.avatarUrl;
            try { return localStorage.getItem('vocabdaily_local_avatar') || ''; } catch (e) { return ''; }
        }

        function renderAvatarInto(el, displayName) {
            if (!el) return;
            const avatarUrl = getProfileAvatarUrl();
            const initial = ((displayName || 'V').trim()[0] || 'V').toUpperCase();
            if (avatarUrl && avatarUrl.startsWith('data:image/')) {
                el.innerHTML = `<img src="${escapeHtml(avatarUrl)}" alt="Ảnh đại diện" class="w-full h-full object-cover">`;
            } else {
                el.textContent = initial;
            }
        }

        function openOnboardingGuideModal() {
            playSfx('click');
            document.getElementById('onboardingGuideModal')?.classList.remove('hidden');
        }

        function updateSyncIndicator(state, text) {
            const label = document.getElementById('syncLabel');
            const chevron = document.getElementById('accountChevron');
            const accountBtn = document.getElementById('accountBtn');
            const badge = document.getElementById('headerAvatarBadge');
            const guestHdr = document.getElementById('menuGuestHeader');
            const userHdr = document.getElementById('menuUserHeader');
            const logoutWrap = document.getElementById('menuLogoutWrap');
            const ddGuest = document.getElementById('ddGuestRow');
            const ddUser = document.getElementById('ddUserRow');
            const ddLogout = document.getElementById('ddLogoutWrap');
            const guestPill = document.getElementById('guestSyncPill');
            if (guestPill) guestPill.classList.toggle('hidden', Boolean(currentUser));

            if (currentUser) {
                const name = currentUser.displayName || 'Học viên';
                if (label) {
                    label.textContent = state === 'saving' ? 'Đang lưu...' : name;
                    label.classList.add('hidden');
                    label.classList.remove('sm:inline');
                }
                if (chevron) chevron.classList.add('hidden');
                if (accountBtn) {
                    accountBtn.title = state === 'saving' ? `${name} (Đang lưu...)` : name;
                    accountBtn.classList.remove('px-2.5', 'sm:px-3', 'gap-2');
                    accountBtn.classList.add('w-10', 'h-10', 'p-0', 'justify-center');
                }
                renderAvatarInto(badge, name);
                if (guestHdr) guestHdr.classList.add('hidden');
                if (ddGuest) ddGuest.classList.add('hidden');
                if (userHdr) {
                    userHdr.classList.remove('hidden');
                    renderAvatarInto(document.getElementById('menuAvatarCircle'), name);
                    const nEl = document.getElementById('menuUserName');
                    const eEl = document.getElementById('menuUserEmail');
                    if (nEl) nEl.textContent = name;
                    if (eEl) eEl.textContent = currentUser.email || '';
                }
                if (ddUser) {
                    ddUser.classList.remove('hidden');
                    renderAvatarInto(document.getElementById('ddAvatarCircle'), name);
                    const dn = document.getElementById('ddUserName');
                    const de = document.getElementById('ddUserEmail');
                    if (dn) dn.textContent = name;
                    if (de) de.textContent = currentUser.email || '';
                }
                if (logoutWrap) logoutWrap.classList.remove('hidden');
                if (ddLogout) ddLogout.classList.remove('hidden');
            } else {
                if (label) {
                    label.textContent = 'Tài khoản';
                    label.classList.add('hidden', 'sm:inline');
                }
                if (chevron) chevron.classList.remove('hidden');
                if (accountBtn) {
                    accountBtn.title = 'Tài khoản, giao diện và cài đặt';
                    accountBtn.classList.remove('w-10', 'h-10', 'p-0', 'justify-center');
                    accountBtn.classList.add('px-2.5', 'sm:px-3', 'gap-2');
                }
                if (badge) {
                    badge.innerHTML = '<span id="syncDot" class="w-2 h-2 rounded-full bg-white"></span>';
                }
                if (guestHdr) guestHdr.classList.remove('hidden');
                if (ddGuest) ddGuest.classList.remove('hidden');
                if (userHdr) userHdr.classList.add('hidden');
                if (ddUser) ddUser.classList.add('hidden');
                if (logoutWrap) logoutWrap.classList.add('hidden');
                if (ddLogout) ddLogout.classList.add('hidden');
            }
        }

        function toggleAccountMenu() {
            const dd = document.getElementById('accountMenuDropdown');
            const btn = document.getElementById('accountBtn');
            if (!dd || !btn) return;
            playSfx('click');
            const willOpen = dd.classList.contains('hidden');
            dd.classList.toggle('hidden', !willOpen);
            btn.setAttribute('aria-expanded', String(willOpen));
        }

        function openAccountSideDrawer() {
            const drawer = document.getElementById('accountSideDrawer');
            if (!drawer) return;
            playSfx('click');
            renderLastBackupTimestamp();
            drawer.classList.remove('hidden');
        }

        function closeAccountMenu() {
            const dd = document.getElementById('accountMenuDropdown');
            const drawer = document.getElementById('accountSideDrawer');
            const btn = document.getElementById('accountBtn');
            if (dd) dd.classList.add('hidden');
            if (drawer) drawer.classList.add('hidden');
            if (btn) btn.setAttribute('aria-expanded', 'false');
        }

        document.addEventListener('click', (e) => {
            const wrap = document.getElementById('accountMenuWrap');
            const dd = document.getElementById('accountMenuDropdown');
            if (wrap && dd && !dd.classList.contains('hidden') && !wrap.contains(e.target)) {
                dd.classList.add('hidden');
                const btn = document.getElementById('accountBtn');
                if (btn) btn.setAttribute('aria-expanded', 'false');
            }
        });

        function updateAiQuotaIndicator() {
            const txt = document.getElementById('scannerQuotaText');
            const badge = document.getElementById('scannerQuotaBadge');
            if (!txt || !badge) return;
            const limit = Number(aiQuota.limit) || 5;
            const rem = Math.max(0, Math.min(limit, Number(aiQuota.remaining) ?? limit));
            if (!currentUser && rem <= 0) {
                txt.textContent = `Đăng nhập để nhận ${limit} lượt Quét AI miễn phí mỗi ngày`;
            } else {
                txt.textContent = `Còn ${rem}/${limit} lượt AI hôm nay`;
            }
        }

        function loadDeckFromStorage() {
            try {
                const raw = localStorage.getItem(STORAGE_KEY);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        vocabDeck = parsed.map(normalizeWordItem);
                    }
                }
            } catch (e) {}
            if (vocabDeck.length === 0) {
                vocabDeck = DEFAULT_WORDS.map(normalizeWordItem);
                try { localStorage.setItem(STORAGE_KEY, JSON.stringify(vocabDeck)); } catch (e) {}
            }
            try {
                const rawHist = localStorage.getItem(WRITING_HISTORY_KEY);
                if (rawHist) {
                    const parsedHist = JSON.parse(rawHist);
                    if (Array.isArray(parsedHist)) {
                        writingHistory = parsedHist.map(normalizeWritingEntry).filter(Boolean);
                    }
                }
            } catch (e) {}
            try {
                const savedGoal = Number(localStorage.getItem(DAILY_GOAL_KEY));
                if (Number.isFinite(savedGoal) && savedGoal >= 1 && savedGoal <= 200) {
                    dailyGoal = Math.round(savedGoal);
                }
                const rawLog = localStorage.getItem(DAILY_LOG_KEY);
                if (rawLog) {
                    const parsedLog = JSON.parse(rawLog);
                    if (parsedLog && typeof parsedLog === 'object' && !Array.isArray(parsedLog)) {
                        dailyLog = parsedLog;
                    }
                }
                const savedSessionSize = Number(localStorage.getItem(SESSION_SIZE_KEY));
                if (Number.isFinite(savedSessionSize) && savedSessionSize >= 1 && savedSessionSize <= 100) {
                    sessionSize = Math.round(savedSessionSize);
                }
                const savedStreak = Number(localStorage.getItem(STREAK_KEY));
                if (Number.isFinite(savedStreak) && savedStreak >= 0) {
                    streakCount = Math.floor(savedStreak);
                }
            } catch (e) {}
        }

        function applyRemoteState(remoteState) {
            if (!remoteState || typeof remoteState !== 'object') return;
            if (Array.isArray(remoteState.deck) && remoteState.deck.length > 0) {
                vocabDeck = remoteState.deck.map(normalizeWordItem);
            }
            if (typeof remoteState.streakCount === 'number') {
                streakCount = remoteState.streakCount;
            }
            if (Array.isArray(remoteState.writingHistory)) {
                writingHistory = remoteState.writingHistory.map(normalizeWritingEntry).filter(Boolean);
            }
            if (typeof remoteState.dailyGoal === 'number' && remoteState.dailyGoal >= 1 && remoteState.dailyGoal <= 200) {
                dailyGoal = Math.round(remoteState.dailyGoal);
            }
            if (remoteState.dailyLog && typeof remoteState.dailyLog === 'object' && !Array.isArray(remoteState.dailyLog)) {
                dailyLog = remoteState.dailyLog;
            }
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(vocabDeck));
                localStorage.setItem(WRITING_HISTORY_KEY, JSON.stringify(writingHistory));
                localStorage.setItem(DAILY_GOAL_KEY, String(dailyGoal));
                localStorage.setItem(DAILY_LOG_KEY, JSON.stringify(dailyLog));
                localStorage.setItem(STREAK_KEY, String(streakCount));
                localStorage.setItem(LEARNING_PREFS_KEY, JSON.stringify(getLearningPrefs()));
            } catch (e) {}
            refreshAllViews();
        }

        let lastArenaPortalFetchAt = 0;

        function renderStudyArenaPortal(data) {
            try {
                const rank = (data && data.rank && typeof data.rank === 'object') ? data.rank : {};
                const prof = (data && data.profile && typeof data.profile === 'object') ? data.profile : {};
                const loggedIn = Boolean(data && data.loggedIn);
                const rankKey = String(rank.key || 'bronze').trim() || 'bronze';
                const rp = Math.max(0, Math.round(Number(prof.rp) || 0));
                const matchesPlayed = Math.max(0, Math.trunc(Number(prof.matchesPlayed) || 0));
                const bandNum = Number(prof.bandEstimate);
                const band = Number.isFinite(bandNum) && bandNum > 0 ? bandNum.toFixed(1) : '5.0';
                const rpFmt = rp.toLocaleString('en-US');

                const emblems = (typeof window !== 'undefined' && window.RankEmblems) ? window.RankEmblems : null;
                const meta = (emblems && typeof emblems.meta === 'function') ? emblems.meta(rankKey) : null;
                const baseName = (meta && meta.name) ? meta.name : String(rank.label || 'ĐỒNG').toUpperCase();
                const divSuffix = rank.division ? ` ${rank.division}` : '';
                const cleanRankName = `${baseName}${divSuffix}`.trim() || 'ĐỒNG III';
                const rankColor = (meta && meta.color) ? meta.color : '#D97706';
                const rankGlow = (meta && meta.glow) ? meta.glow : 'rgba(217, 119, 6, 0.48)';

                const headerEmblem = document.getElementById('studyHeaderRankEmblem');
                const headerRp = document.getElementById('studyHeaderRankRp');
                const stripEmblem = document.getElementById('realmStripRankEmblem');
                const stripText = document.getElementById('realmStripRankText');
                const portalEmblem = document.getElementById('studyPortalRankEmblem');
                const portalName = document.getElementById('studyPortalRankName');
                const portalMeta = document.getElementById('studyPortalRankMeta');

                if (emblems && typeof emblems.svg === 'function') {
                    if (headerEmblem) headerEmblem.innerHTML = emblems.svg(rankKey, 20);
                    if (stripEmblem) stripEmblem.innerHTML = emblems.svg(rankKey, 18);
                    if (portalEmblem) portalEmblem.innerHTML = emblems.svg(rankKey, 30);
                }

                if (headerRp) {
                    headerRp.textContent = (!loggedIn && rp === 0 && matchesPlayed === 0)
                        ? 'Leo Rank'
                        : `${rpFmt} RP`;
                }
                if (stripText) {
                    stripText.textContent = (matchesPlayed === 0 && rp === 0)
                        ? 'Leo 8 Bậc · 20p'
                        : `${cleanRankName} · ${rpFmt} RP`;
                }
                if (portalName) {
                    portalName.textContent = cleanRankName;
                }
                if (portalMeta) {
                    portalMeta.textContent = `${rpFmt} RP · Band ${band} →`;
                }

                [
                    document.getElementById('studyArenaHeaderPortal'),
                    document.getElementById('studyArenaPortalCard'),
                    stripEmblem ? stripEmblem.closest('a') : null
                ].forEach(el => {
                    if (!el || !el.style) return;
                    el.style.setProperty('--portal-rank-color', rankColor);
                    el.style.setProperty('--portal-rank-glow', rankGlow);
                });
            } catch (e) {}
        }

        async function loadStudyArenaPortal(force = false) {
            const now = Date.now();
            if (!force && now - lastArenaPortalFetchAt < 10000) return;
            lastArenaPortalFetchAt = now;
            try {
                const res = await fetch('/api/arena/profile', {
                    method: 'GET',
                    credentials: 'same-origin',
                    cache: 'no-store'
                });
                if (!res.ok) throw new Error('Arena profile unavailable');
                const data = await res.json();
                renderStudyArenaPortal(data);
            } catch (e) {
                try {
                    const headerEmblem = document.getElementById('studyHeaderRankEmblem');
                    if (headerEmblem && !headerEmblem.innerHTML.trim()) {
                        renderStudyArenaPortal({
                            loggedIn: false,
                            rank: { key: 'bronze', tier: 1, division: 'III', label: 'Đồng' },
                            profile: { rp: 0, bandEstimate: 5.0, matchesPlayed: 0, globalRank: null }
                        });
                    }
                } catch (fallbackErr) {}
            }
        }

        async function initAppConfigAndSession() {
            updateAiQuotaIndicator();
            updateSyncIndicator('local', 'Đăng nhập');
            try {
                const res = await fetch('/api/config', { method: 'GET', cache: 'no-store' });
                if (!res.ok) throw new Error('Static mode');
                const cfg = await res.json();
                serverConfig = {
                    googleClientId: cfg.googleClientId || '',
                    aiServerAvailable: Boolean(cfg.aiServerAvailable),
                    dailyAiLimit: Number(cfg.dailyAiLimit) || 15,
                    model: cfg.model || DEFAULT_GEMINI_MODEL
                };
                if (cfg.quota) {
                    aiQuota = cfg.quota;
                }
                updateAiQuotaIndicator();

                if (cfg.user) {
                    currentUser = cfg.user;
                    updateSyncIndicator('ok', currentUser.displayName || 'Đã đồng bộ');
                    const stateRes = await fetch('/api/vocab/state', { method: 'GET', cache: 'no-store' });
                    if (stateRes.ok) {
                        const statePayload = await stateRes.json();
                        if (statePayload.state && Array.isArray(statePayload.state.deck) && statePayload.state.deck.length > 0) {
                            applyRemoteState(statePayload.state);
                        } else {
                            await syncStateToServer(false);
                        }
                    }
                } else {
                    currentUser = null;
                    updateSyncIndicator('local', 'Đăng nhập');
                }

                if (serverConfig.googleClientId) {
                    initGoogleIdentityScript(serverConfig.googleClientId);
                }
            } catch (e) {
                currentUser = null;
                updateAiQuotaIndicator();
                updateSyncIndicator('local', 'Lưu trên máy');
            }
        }

        let googleScriptLoaded = false;
        let googleInitialized = false;
        function renderGoogleSignInButton() {
            if (!serverConfig.googleClientId || !googleInitialized) return;
            if (!window.google || !window.google.accounts || !window.google.accounts.id) return;
            const container = document.getElementById('googleSignInContainer');
            const section = document.getElementById('googleSignInSection');
            if (!container || !section) return;
            section.classList.remove('hidden');
            const fb = document.getElementById('googleFallbackBtn');
            if (fb) fb.classList.add('hidden');
            container.innerHTML = '';
            window.google.accounts.id.renderButton(container, {
                theme: 'outline',
                size: 'large',
                shape: 'pill',
                text: authMode === 'register' ? 'signup_with' : 'signin_with',
                locale: 'vi',
                width: 340
            });
        }

        function initGoogleIdentityScript(clientId) {
            if (!clientId || googleScriptLoaded) return;
            googleScriptLoaded = true;
            const script = document.createElement('script');
            script.src = 'https://accounts.google.com/gsi/client';
            script.async = true;
            script.defer = true;
            script.onload = () => {
                if (!window.google || !window.google.accounts || !window.google.accounts.id) return;
                window.google.accounts.id.initialize({
                    client_id: clientId,
                    callback: handleGoogleCredentialResponse
                });
                googleInitialized = true;
                renderGoogleSignInButton();
            };
            document.head.appendChild(script);
        }

        function getSafeNextRedirect() {
            try {
                const next = new URLSearchParams(window.location.search).get('next') || '';
                if (next.startsWith('/') && !next.startsWith('//')) return next;
            } catch (e) {}
            return '';
        }

        function maybeRedirectAfterAuth() {
            const target = getSafeNextRedirect();
            if (target && target !== window.location.pathname) {
                setTimeout(() => { window.location.href = target; }, 350);
            }
        }

        async function handleGoogleCredentialResponse(response) {
            if (!response || !response.credential) return;
            try {
                const res = await fetch('/api/auth/google', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        credential: response.credential,
                        localState: { deck: vocabDeck, streakCount, writingHistory, dailyGoal, dailyLog }
                    })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Đăng nhập Google thất bại.');
                currentUser = data.user;
                applyRemoteState(data.state);
                updateSyncIndicator('ok', currentUser.displayName || 'Đã đồng bộ');
                closeModal('authModal');
                playSfx('win');
                loadStudyArenaPortal(true);
                showToast(`Xin chào ${currentUser.displayName}! Đã đồng bộ sổ tay của bạn.`, 'success');
                maybeRedirectAfterAuth();
                fetch('/api/config', { cache: 'no-store', credentials: 'same-origin' })
                    .then(r => r.ok ? r.json() : null)
                    .then(cfg => { if (cfg && cfg.quota) { aiQuota = cfg.quota; updateAiQuotaIndicator(); } })
                    .catch(() => {});
            } catch (err) {
                const errEl = document.getElementById('authErrorText');
                if (errEl) {
                    errEl.textContent = err.message;
                    errEl.classList.remove('hidden');
                }
                showToast(err.message, 'error');
            }
        }

        let saveTimer = null;
        let storageQuotaWarned = false;
        function saveDeckToStorage() {
            try {
                localStorage.setItem(WRITING_HISTORY_KEY, JSON.stringify(writingHistory));
                localStorage.setItem(DAILY_GOAL_KEY, String(dailyGoal));
                localStorage.setItem(DAILY_LOG_KEY, JSON.stringify(dailyLog));
                localStorage.setItem(STREAK_KEY, String(streakCount));
                localStorage.setItem(LEARNING_PREFS_KEY, JSON.stringify(getLearningPrefs()));
            } catch (e) {}

            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(vocabDeck));
            } catch (e) {
                if (!storageQuotaWarned) {
                    storageQuotaWarned = true;
                    const msg = currentUser
                        ? 'Bộ nhớ trình duyệt đã đầy — dữ liệu vẫn đang được đồng bộ lên đám mây.'
                        : 'Bộ nhớ trình duyệt đã đầy (~5MB). Hãy đăng nhập để đồng bộ đám mây hoặc tải bản sao lưu!';
                    if (typeof showToast === 'function') showToast(msg, 'error');
                }
            }

            if (currentUser) {
                updateSyncIndicator('saving', 'Đang lưu...');
                clearTimeout(saveTimer);
                saveTimer = setTimeout(() => syncStateToServer(false), 400);
            }
        }

        async function syncStateToServer(manual = false) {
            if (!currentUser) return;
            try {
                const res = await fetch('/api/vocab/state', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        deck: vocabDeck,
                        streakCount,
                        writingHistory,
                        dailyGoal,
                        dailyLog,
                        learningPrefs: getLearningPrefs()
                    })
                });
                if (res.ok) {
                    updateSyncIndicator('ok', currentUser.displayName || 'Đã đồng bộ');
                    if (manual) showToast('Đã đồng bộ toàn bộ sổ tay lên đám mây!', 'success');
                } else if (res.status === 401) {
                    currentUser = null;
                    updateSyncIndicator('local', 'Đăng nhập');
                }
            } catch (e) {
                updateSyncIndicator('local', 'Lưu tạm trên máy');
            }
        }

        function handleGoogleButtonClick() {
            playSfx('click');
            if (serverConfig.googleClientId && window.google && window.google.accounts && window.google.accounts.id) {
                window.google.accounts.id.prompt();
                return;
            }
            showToast('Đăng nhập Google chưa được kích hoạt trên máy chủ. Vui lòng sử dụng Email.', 'info');
        }

        function openAuthModal(mode = 'login') {
            playSfx('click');
            closeAccountMenu();
            const errEl = document.getElementById('authErrorText');
            if (errEl) errEl.classList.add('hidden');
            const loggedInView = document.getElementById('authLoggedInView');
            const guestView = document.getElementById('authGuestView');
            if (currentUser) {
                loggedInView.classList.remove('hidden');
                guestView.classList.add('hidden');
                document.getElementById('authUserName').textContent = currentUser.displayName || 'Học viên VocabDaily';
                document.getElementById('authUserEmail').textContent = currentUser.email || '';
            } else {
                loggedInView.classList.add('hidden');
                guestView.classList.remove('hidden');
            }
            document.getElementById('authModal').classList.remove('hidden');
            toggleForgotPasswordView(false);
            setAuthMode(mode);
            requestAnimationFrame(() => renderGoogleSignInButton());
        }

        function toggleForgotPasswordView(show) {
            const form = document.getElementById('authForm');
            const panel = document.getElementById('authForgotPanel');
            const stEl = document.getElementById('forgotStatusText');
            if (form) form.classList.toggle('hidden', Boolean(show));
            if (panel) panel.classList.toggle('hidden', !show);
            if (stEl) stEl.classList.add('hidden');
            if (show) {
                const emailVal = document.getElementById('authEmailInput')?.value || '';
                const fEmail = document.getElementById('forgotEmailInput');
                if (fEmail && emailVal && !fEmail.value) fEmail.value = emailVal;
            }
        }

        async function sendPasswordResetCode() {
            const email = (document.getElementById('forgotEmailInput')?.value || '').trim();
            const stEl = document.getElementById('forgotStatusText');
            const btn = document.getElementById('btnSendResetCode');
            if (!email || !email.includes('@')) {
                if (stEl) { stEl.textContent = 'Vui lòng nhập email hợp lệ.'; stEl.className = 'text-xs font-bold text-rose-600 px-1'; stEl.classList.remove('hidden'); }
                return;
            }
            if (btn) btn.disabled = true;
            try {
                const res = await fetch('/api/auth/forgot-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email }),
                });
                const data = await res.json();
                if (!res.ok) {
                    if (stEl) { stEl.textContent = data.error || 'Không thể gửi mã.'; stEl.className = 'text-xs font-bold text-rose-600 px-1'; stEl.classList.remove('hidden'); }
                    return;
                }
                document.getElementById('forgotStep2Wrap')?.classList.remove('hidden');
                if (stEl) { stEl.textContent = data.message || 'Đã gửi mã 6 số vào email của bạn.'; stEl.className = 'text-xs font-bold text-emerald-700 px-1'; stEl.classList.remove('hidden'); }
            } catch (e) {
                if (stEl) { stEl.textContent = 'Lỗi kết nối máy chủ.'; stEl.className = 'text-xs font-bold text-rose-600 px-1'; stEl.classList.remove('hidden'); }
            } finally {
                if (btn) btn.disabled = false;
            }
        }

        async function confirmPasswordReset() {
            const email = (document.getElementById('forgotEmailInput')?.value || '').trim();
            const code = (document.getElementById('forgotCodeInput')?.value || '').trim();
            const newPassword = document.getElementById('forgotNewPassInput')?.value || '';
            const stEl = document.getElementById('forgotStatusText');
            try {
                const res = await fetch('/api/auth/reset-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, code, newPassword }),
                });
                const data = await res.json();
                if (!res.ok) {
                    if (stEl) { stEl.textContent = data.error || 'Đặt lại mật khẩu thất bại.'; stEl.className = 'text-xs font-bold text-rose-600 px-1'; stEl.classList.remove('hidden'); }
                    return;
                }
                showToast(data.message || 'Đã đặt lại mật khẩu thành công!', 'success');
                toggleForgotPasswordView(false);
                setAuthMode('login');
                const emailInput = document.getElementById('authEmailInput');
                if (emailInput) emailInput.value = email;
            } catch (e) {
                if (stEl) { stEl.textContent = 'Lỗi kết nối máy chủ.'; stEl.className = 'text-xs font-bold text-rose-600 px-1'; stEl.classList.remove('hidden'); }
            }
        }

        function setAuthMode(mode) {
            authMode = mode === 'register' ? 'register' : 'login';
            const loginBtn = document.getElementById('authTabLogin');
            const regBtn = document.getElementById('authTabRegister');
            const nameWrap = document.getElementById('authNameWrap');
            const confirmWrap = document.getElementById('authConfirmPasswordWrap');
            const confirmInput = document.getElementById('authConfirmPasswordInput');
            const forgotWrap = document.getElementById('authForgotLinkWrap');
            const submitBtn = document.getElementById('authSubmitBtn');
            const pwdInput = document.getElementById('authPasswordInput');
            document.getElementById('authErrorText').classList.add('hidden');
            if (forgotWrap) forgotWrap.classList.toggle('hidden', authMode === 'register');

            if (authMode === 'register') {
                regBtn.className = 'py-2 rounded-xl text-xs font-extrabold bg-white text-neutral-900 shadow-2xs';
                loginBtn.className = 'py-2 rounded-xl text-xs font-extrabold text-neutral-500 hover:text-neutral-800';
                nameWrap.classList.remove('hidden');
                if (confirmWrap) confirmWrap.classList.remove('hidden');
                if (confirmInput) confirmInput.required = true;
                submitBtn.textContent = 'Tạo tài khoản & Lưu sổ tay';
                pwdInput.setAttribute('autocomplete', 'new-password');
            } else {
                loginBtn.className = 'py-2 rounded-xl text-xs font-extrabold bg-white text-neutral-900 shadow-2xs';
                regBtn.className = 'py-2 rounded-xl text-xs font-extrabold text-neutral-500 hover:text-neutral-800';
                nameWrap.classList.add('hidden');
                if (confirmWrap) confirmWrap.classList.add('hidden');
                if (confirmInput) {
                    confirmInput.required = false;
                    confirmInput.value = '';
                }
                submitBtn.textContent = 'Đăng nhập & Đồng bộ';
                pwdInput.setAttribute('autocomplete', 'current-password');
            }
            renderGoogleSignInButton();
        }

        async function submitAuthForm(event) {
            event.preventDefault();
            const email = document.getElementById('authEmailInput').value.trim();
            const password = document.getElementById('authPasswordInput').value;
            const confirmInput = document.getElementById('authConfirmPasswordInput');
            const confirmPassword = confirmInput ? confirmInput.value : '';
            const displayName = document.getElementById('authNameInput').value.trim();
            const errEl = document.getElementById('authErrorText');
            const btn = document.getElementById('authSubmitBtn');

            errEl.classList.add('hidden');
            if (authMode === 'register' && password !== confirmPassword) {
                errEl.textContent = 'Mật khẩu xác nhận không khớp. Vui lòng nhập lại.';
                errEl.classList.remove('hidden');
                if (confirmInput) confirmInput.focus();
                return;
            }
            btn.disabled = true;
            const oldHtml = btn.innerHTML;
            btn.textContent = 'Đang xử lý...';

            const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
            try {
                const res = await fetch(endpoint, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email,
                        password,
                        displayName,
                        localState: { deck: vocabDeck, streakCount, writingHistory, dailyGoal, dailyLog }
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    throw new Error(data.error || 'Không thể kết nối máy chủ đăng nhập.');
                }
                currentUser = data.user;
                applyRemoteState(data.state);
                updateSyncIndicator('ok', currentUser.displayName || 'Đã đồng bộ');
                document.getElementById('authPasswordInput').value = '';
                if (confirmInput) confirmInput.value = '';
                closeModal('authModal');
                playSfx('win');
                loadStudyArenaPortal(true);
                showToast(`Xin chào ${currentUser.displayName}! Sổ tay đã được đồng bộ.`, 'success');
                maybeRedirectAfterAuth();
                // Cập nhật quota theo tài khoản
                fetch('/api/config', { cache: 'no-store', credentials: 'same-origin' })
                    .then(r => r.ok ? r.json() : null)
                    .then(cfg => { if (cfg && cfg.quota) { aiQuota = cfg.quota; updateAiQuotaIndicator(); } })
                    .catch(() => {});
            } catch (err) {
                errEl.textContent = err.message;
                errEl.classList.remove('hidden');
            } finally {
                btn.disabled = false;
                btn.innerHTML = oldHtml;
            }
        }

        async function handleLogout() {
            try {
                if (window.google && window.google.accounts && window.google.accounts.id) {
                    window.google.accounts.id.disableAutoSelect();
                }
            } catch (e) {}
            try {
                await fetch('/api/auth/logout', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: '{}'
                });
            } catch (e) {}
            currentUser = null;
            vocabDeck = DEFAULT_WORDS.map(normalizeWordItem);
            writingHistory = [];
            streakCount = 0;
            dailyGoal = 15;
            dailyLog = {};
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(vocabDeck));
                localStorage.setItem(WRITING_HISTORY_KEY, JSON.stringify(writingHistory));
                localStorage.setItem(DAILY_GOAL_KEY, String(dailyGoal));
                localStorage.setItem(DAILY_LOG_KEY, JSON.stringify(dailyLog));
                localStorage.setItem(STREAK_KEY, String(streakCount));
                localStorage.setItem(LEARNING_PREFS_KEY, JSON.stringify(getLearningPrefs()));
            } catch (e) {}
            updateSyncIndicator('local', 'Đăng nhập');
            refreshAllViews();
            loadStudyArenaPortal(true);
            closeModal('authModal');
            showToast('Đã đăng xuất. Dữ liệu tài khoản của bạn vẫn được giữ an toàn!', 'info');
        }

        // =========================================================================
        // 5B. TRUNG TÂM TÀI KHOẢN (HỒ SƠ, THÀNH TÍCH HỌC TẬP & CÀI ĐẶT)
        // =========================================================================
        function formatJoinedDate(unixSec) {
            if (!unixSec) return new Date().toLocaleDateString('vi-VN');
            try {
                return new Date(unixSec * 1000).toLocaleDateString('vi-VN');
            } catch (e) {
                return '--/--/----';
            }
        }

        function computeAchievements() {
            const totalWords = vocabDeck.length;
            const masteredWords = vocabDeck.filter(w => Number(w.mastery) >= 4).length;
            const dayStreak = typeof computeDayStreak === 'function' ? computeDayStreak() : 0;

            const calcTier = (val, milestones) => {
                for (let i = 0; i < milestones.length; i++) {
                    if (val < milestones[i]) {
                        return { level: i + 1, current: val, target: milestones[i] };
                    }
                }
                const last = milestones[milestones.length - 1];
                return { level: milestones.length, current: val, target: Math.max(last, val) };
            };

            const notebook = calcTier(totalWords, [100, 300, 500, 1000, 2000]);
            const memory = calcTier(masteredWords, [100, 300, 500, 1000, 2000]);
            const diligence = calcTier(dayStreak, [7, 30, 90, 180, 365]);

            return [
                {
                    key: 'notebook',
                    title: `Sổ tay cấp độ ${notebook.level}`,
                    current: notebook.current,
                    target: notebook.target,
                    unit: 'từ',
                    icon: 'i-notebook',
                    badgeBg: 'from-[#F59E0B] to-[#14B8A6]'
                },
                {
                    key: 'memory',
                    title: `Ghi nhớ chuyên sâu cấp độ ${memory.level}`,
                    current: memory.current,
                    target: memory.target,
                    unit: 'từ nhớ sâu',
                    icon: 'i-trophy',
                    badgeBg: 'from-[#fb7185] to-[#ef4444]'
                },
                {
                    key: 'diligence',
                    title: `Chuỗi chăm chỉ cấp độ ${diligence.level}`,
                    current: diligence.current,
                    target: diligence.target,
                    unit: 'ngày liên tiếp',
                    icon: 'i-flame',
                    badgeBg: 'from-[#38bdf8] to-[#2563eb]'
                }
            ];
        }

        function renderAccountHub() {
            const displayName = currentUser ? (currentUser.displayName || 'Học viên') : (localStorage.getItem('vocabdaily_local_name') || 'Khách học thử');
            const email = currentUser ? (currentUser.email || '') : 'Chưa đăng nhập';
            const joined = currentUser ? formatJoinedDate(currentUser.createdAt) : 'Đang học trên máy';

            renderAvatarInto(document.getElementById('hubAvatarCircle'), displayName);
            renderAvatarInto(document.getElementById('hubAchAvatarCircle'), displayName);

            const nameEl = document.getElementById('hubDisplayNameText');
            const emailEl = document.getElementById('hubEmailText');
            const joinedEl = document.getElementById('hubJoinedText');
            if (nameEl) nameEl.textContent = displayName;
            if (emailEl) emailEl.textContent = email;
            if (joinedEl) joinedEl.textContent = joined;

            const syncBtn = document.getElementById('hubSyncNowBtn');
            const logoutBtn = document.getElementById('hubLogoutBtn');
            const guestLoginBtn = document.getElementById('hubGuestLoginBtn');
            if (syncBtn) syncBtn.classList.toggle('hidden', !currentUser);
            if (logoutBtn) logoutBtn.classList.toggle('hidden', !currentUser);
            if (guestLoginBtn) guestLoginBtn.classList.toggle('hidden', Boolean(currentUser));

            const langSel = document.getElementById('settingLangSelect');
            if (langSel) {
                try { langSel.value = localStorage.getItem('vocabdaily_lang') || 'vi'; } catch (e) {}
            }
            const volSlider = document.getElementById('settingSfxVolume');
            const volVal = document.getElementById('settingSfxVolumeVal');
            const pct = sfxEnabled ? Math.round(sfxVolume * 100) : 0;
            if (volSlider) volSlider.value = String(pct);
            if (volVal) volVal.textContent = `${pct}%`;

            const darkToggle = document.getElementById('settingDarkModeToggle');
            if (darkToggle) {
                darkToggle.checked = document.documentElement.getAttribute('data-theme') === 'dark';
            }

            const achBox = document.getElementById('achievementsList');
            if (achBox) {
                achBox.innerHTML = '';
            }
            renderLearningProgressAndBadges();
        }

        function computeLongestDayStreak(log = dailyLog) {
            if (!log || typeof log !== 'object') return 0;
            const activeDates = Object.keys(log)
                .filter(k => (Number(log[k]?.reviewed) || 0) > 0)
                .sort();
            if (activeDates.length === 0) return 0;
            let best = 1;
            let cur = 1;
            for (let i = 1; i < activeDates.length; i++) {
                const prev = new Date(activeDates[i - 1] + 'T00:00:00');
                const next = new Date(activeDates[i] + 'T00:00:00');
                const diffDays = Math.round((next - prev) / 86400000);
                if (diffDays === 1) {
                    cur++;
                    if (cur > best) best = cur;
                } else if (diffDays > 1) {
                    cur = 1;
                }
            }
            return best;
        }

        function renderLearningProgressAndBadges() {
            const totalWords = vocabDeck.length;
            const masteredWords = vocabDeck.filter(w => Number(w.mastery) >= 4).length;
            const logDays = Object.keys(dailyLog || {}).filter(k => (Number(dailyLog[k]?.reviewed) || 0) > 0);
            const activeDaysCount = logDays.length;
            const logReviews = logDays.reduce((s, k) => s + (Number(dailyLog[k]?.reviewed) || 0), 0);
            const wordReviews = vocabDeck.reduce((s, w) => s + (Number(w.reviewCount) || 0), 0);
            const totalReviews = Math.max(logReviews, wordReviews);
            const currentDayStreak = typeof computeDayStreak === 'function' ? computeDayStreak(dailyLog) : 0;
            const longestDayStreak = Math.max(currentDayStreak, computeLongestDayStreak(dailyLog));
            const uniqueTopicsCount = getUniqueTopics().length;
            const writingCount = Array.isArray(writingHistory) ? writingHistory.length : 0;

            const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
            setTxt('progMasteredCount', String(masteredWords));
            setTxt('progTotalReviews', String(totalReviews));
            setTxt('progCurrentStreak', `${currentDayStreak} ngày`);
            setTxt('progLongestStreak', `${longestDayStreak} ngày`);

            // 1. Tiến độ theo chủ đề
            const topicBarsEl = document.getElementById('topicProgressBars');
            if (topicBarsEl) {
                const topics = getUniqueTopics();
                if (topics.length === 0) {
                    topicBarsEl.innerHTML = '<div class="text-xs text-neutral-400 text-center py-2">Chưa có chủ đề nào.</div>';
                } else {
                    topicBarsEl.innerHTML = topics.map(topic => {
                        const words = vocabDeck.filter(w => (w.topic || 'Chưa phân loại') === topic);
                        const learned = words.filter(w => Number(w.mastery) >= 1).length;
                        const pct = words.length ? Math.round((learned / words.length) * 100) : 0;
                        return `
                            <div class="space-y-1">
                                <div class="flex items-center justify-between gap-2 text-xs font-bold text-neutral-700">
                                    <span class="truncate">${escapeHtml(topic)}</span>
                                    <span class="text-neutral-500 shrink-0">${learned}/${words.length}</span>
                                </div>
                                <div class="flex items-center gap-2.5">
                                    <div class="flex-1 h-2 bg-neutral-100 rounded-full overflow-hidden">
                                        <div class="h-full bg-[#2563eb] rounded-full transition-all duration-300" style="width: ${pct}%;"></div>
                                    </div>
                                    <span class="text-[11px] font-bold text-neutral-500 w-9 text-right shrink-0">${pct}%</span>
                                </div>
                            </div>
                        `;
                    }).join('');
                }
            }

            // 2. Biểu đồ nhiệt 1 năm qua (52 tuần x 7 ngày = 364 ô)
            const hmEl = document.getElementById('yearHeatmapGrid');
            if (hmEl) {
                const cells = [];
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                for (let offset = 363; offset >= 0; offset--) {
                    const d = new Date(today.getTime() - offset * 86400000);
                    const y = d.getFullYear();
                    const m = String(d.getMonth() + 1).padStart(2, '0');
                    const dayNum = String(d.getDate()).padStart(2, '0');
                    const key = `${y}-${m}-${dayNum}`;
                    const cnt = Number(dailyLog?.[key]?.reviewed) || 0;
                    const lvl = cnt === 0 ? 0 : (cnt <= 3 ? 1 : (cnt <= 8 ? 2 : (cnt <= 18 ? 3 : 4)));
                    const title = `${dayNum}/${m}/${y}: ${cnt} lượt ôn`;
                    cells.push(`<span class="hm-cell hm-${lvl}" title="${title}"></span>`);
                }
                hmEl.innerHTML = cells.join('');
            }

            // 3. Huy hiệu (8 dạng thành tích kèm sao & thanh tiến độ)
            const badgesEl = document.getElementById('badgesGrid');
            if (badgesEl) {
                const buildBadge = (title, value, milestones, descFn, icon, iconBg) => {
                    let stars = 0;
                    let nextTarget = milestones[milestones.length - 1];
                    for (let i = 0; i < milestones.length; i++) {
                        if (value >= milestones[i]) {
                            stars = i + 1;
                        } else {
                            nextTarget = milestones[i];
                            break;
                        }
                    }
                    const maxStars = milestones.length;
                    const pct = nextTarget > 0 ? Math.min(100, Math.round((value / nextTarget) * 100)) : 100;
                    const starHtml = Array.from({ length: maxStars }, (_, idx) =>
                        `<span class="${idx < stars ? 'text-[#f59e0b]' : 'text-neutral-300'}">★</span>`
                    ).join('');
                    const currentMilestoneLabel = descFn(stars > 0 ? milestones[stars - 1] : milestones[0]);
                    return `
                        <div class="badge-tile flex items-start gap-3">
                            <div class="w-11 h-11 rounded-2xl ${iconBg} flex items-center justify-center text-lg shrink-0">
                                <svg class="ic ic-lg" aria-hidden="true"><use href="#${icon}"/></svg>
                            </div>
                            <div class="flex-1 min-w-0 space-y-1">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <span class="text-xs sm:text-sm font-extrabold text-neutral-900">${escapeHtml(title)}</span>
                                    <span class="text-[11px] leading-none tracking-tight">${starHtml}</span>
                                </div>
                                <div class="text-[11px] font-semibold text-neutral-500 truncate">${escapeHtml(currentMilestoneLabel)}</div>
                                <div class="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden mt-1.5">
                                    <div class="h-full bg-[#58cc02] rounded-full transition-all" style="width: ${pct}%;"></div>
                                </div>
                                <div class="text-[11px] font-bold text-neutral-400">${value}/${nextTarget}</div>
                            </div>
                        </div>
                    `;
                };

                const badges = [
                    buildBadge('Kho từ vựng', totalWords, [20, 50, 100, 300], n => `Tích lũy ${n} từ vựng`, 'i-notebook', 'bg-amber-100 text-[#F59E0B]'),
                    buildBadge('Ghi nhớ sâu', masteredWords, [10, 30, 100, 250], n => `Thuộc sâu ${n} từ (Cấp 4–5)`, 'i-trophy', 'bg-rose-100 text-rose-600'),
                    buildBadge('Chuỗi ngày', longestDayStreak, [3, 7, 14, 30], n => `Chuỗi ${n} ngày liên tiếp`, 'i-flame', 'bg-orange-100 text-orange-600'),
                    buildBadge('Nhà khám phá', uniqueTopicsCount, [2, 4, 6, 10], n => `Học ${n} chủ đề khác nhau`, 'i-layers', 'bg-sky-100 text-sky-600'),
                    buildBadge('Kiên trì', totalReviews, [30, 100, 300, 700], n => `Hoàn thành ${n} lượt ôn`, 'i-zap', 'bg-emerald-100 text-emerald-600'),
                    buildBadge('Chuyên cần', activeDaysCount, [3, 10, 30, 60], n => `${n} ngày có hoạt động`, 'i-clock', 'bg-indigo-100 text-indigo-600'),
                    buildBadge('Cây bút vững', writingCount, [1, 5, 15, 30], n => `Hoàn thành ${n} bài dịch`, 'i-pen-line', 'bg-violet-100 text-violet-600'),
                    buildBadge('Chuỗi chính xác', streakCount, [5, 15, 30, 50], n => `Đúng liên tiếp ${n} câu`, 'i-star', 'bg-yellow-100 text-amber-600'),
                ];
                badgesEl.innerHTML = badges.join('');
            }
        }

        function toggleAddWordForm(forceState = null) {
            const panel = document.getElementById('addWordFormPanel');
            const btn = document.getElementById('btnToggleAddWordForm');
            if (!panel) return;
            playSfx('click');
            const willOpen = forceState !== null ? Boolean(forceState) : panel.classList.contains('hidden');
            panel.classList.toggle('hidden', !willOpen);
            if (btn) {
                btn.setAttribute('aria-expanded', String(willOpen));
                btn.classList.toggle('rotate-45', willOpen);
            }
            if (willOpen) {
                setTimeout(() => document.getElementById('newWordInput')?.focus(), 40);
            }
        }

        let currentSupportTab = 'all';
        let cachedSupportTickets = [];

        const SUPPORT_CATEGORY_LABELS = {
            bug: 'Báo lỗi kỹ thuật',
            account: 'Tài khoản & Đồng bộ',
            feature: 'Góp ý tính năng',
            billing: 'Thanh toán & Gói học',
            general: 'Khiếu nại / Khác',
        };

        const SUPPORT_STATUS_META = {
            open: { label: 'Đang hỗ trợ', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
            resolved: { label: 'Đã xử lý', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
            closed: { label: 'Đã đóng', cls: 'bg-neutral-100 text-neutral-600 border-neutral-200' },
        };

        function openSupportCenter() {
            playSfx('click');
            const modal = document.getElementById('supportCenterModal');
            if (!modal) return;
            modal.classList.remove('hidden');
            const emailInput = document.getElementById('supportEmail');
            if (emailInput && !emailInput.value && currentUser && currentUser.email) {
                emailInput.value = currentUser.email;
            }
            loadSupportTickets();
        }

        function closeSupportCenter() {
            const modal = document.getElementById('supportCenterModal');
            if (modal) modal.classList.add('hidden');
        }

        function toggleSupportForm(forceState = null) {
            const form = document.getElementById('supportTicketForm');
            if (!form) return;
            const show = forceState !== null ? Boolean(forceState) : form.classList.contains('hidden');
            form.classList.toggle('hidden', !show);
            if (show) {
                toggleSupportFaq(false);
                const subj = document.getElementById('supportSubject');
                if (subj) setTimeout(() => subj.focus(), 60);
            }
        }

        function toggleSupportFaq(forceState = null) {
            const panel = document.getElementById('supportFaqPanel');
            if (!panel) return;
            const show = forceState !== null ? Boolean(forceState) : panel.classList.contains('hidden');
            panel.classList.toggle('hidden', !show);
            if (show) toggleSupportForm(false);
        }

        function setSupportTab(tab) {
            currentSupportTab = tab || 'all';
            document.querySelectorAll('.support-tab-btn').forEach(btn => {
                const active = btn.dataset.supportTab === currentSupportTab;
                btn.classList.toggle('border-[#F59E0B]', active);
                btn.classList.toggle('text-[#F59E0B]', active);
                btn.classList.toggle('border-transparent', !active);
                btn.classList.toggle('text-neutral-500', !active);
            });
            renderSupportTickets();
        }

        async function loadSupportTickets() {
            const box = document.getElementById('supportTicketsContainer');
            if (!box) return;
            try {
                const res = await fetch('/api/support/tickets', { credentials: 'same-origin' });
                if (!res.ok) throw new Error('HTTP ' + res.status);
                const data = await res.json();
                cachedSupportTickets = Array.isArray(data.tickets) ? data.tickets : [];
                renderSupportTickets();
            } catch (e) {
                cachedSupportTickets = [];
                renderSupportTickets();
            }
        }

        function renderSupportTickets() {
            const box = document.getElementById('supportTicketsContainer');
            if (!box) return;
            const list = currentSupportTab === 'all'
                ? cachedSupportTickets
                : cachedSupportTickets.filter(t => t.status === currentSupportTab);

            if (!list.length) {
                box.innerHTML = `
                    <div class="py-10 px-4 text-center flex flex-col items-center">
                        <img src="/static/mascot/mascot_logo.png" alt="VocabDaily" class="w-24 h-24 rounded-3xl bg-white p-1.5 object-contain mb-3">
                        <h3 class="text-base font-extrabold text-neutral-800">Chưa có yêu cầu hỗ trợ nào</h3>
                        <p class="text-xs sm:text-sm font-medium text-neutral-500 max-w-md mt-1.5 leading-relaxed">
                            Nếu gặp sự cố hoặc cần góp ý cải thiện ứng dụng, hãy nhấn <b>+ Gửi yêu cầu hỗ trợ</b>. Yêu cầu của bạn sẽ được chuyển thẳng tới bộ phận quản trị và cập nhật phản hồi tại đây.
                        </p>
                    </div>`;
                return;
            }

            box.innerHTML = list.map(t => {
                const meta = SUPPORT_STATUS_META[t.status] || SUPPORT_STATUS_META.open;
                const cat = SUPPORT_CATEGORY_LABELS[t.category] || SUPPORT_CATEGORY_LABELS.general;
                const timeText = t.createdAt ? new Date(t.createdAt * 1000).toLocaleString('vi-VN', { hour12: false }) : '';
                return `
                    <article class="rounded-2xl border border-neutral-200 bg-white p-4 space-y-2.5">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex flex-wrap items-center gap-2">
                                <span class="text-xs font-extrabold text-neutral-400">#${Number(t.id)}</span>
                                <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${meta.cls}">${meta.label}</span>
                                <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-neutral-100 text-neutral-600">${escapeHtml(cat)}</span>
                            </div>
                            <span class="text-[11px] font-semibold text-neutral-400">${escapeHtml(timeText)}</span>
                        </div>
                        <h4 class="text-sm font-extrabold text-neutral-900">${escapeHtml(t.subject)}</h4>
                        <p class="text-xs sm:text-sm font-medium text-neutral-600 whitespace-pre-wrap leading-relaxed">${escapeHtml(t.message)}</p>
                        ${t.adminReply ? `
                            <div class="mt-2 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                                <div class="text-[11px] font-extrabold text-emerald-700 uppercase tracking-wide">Phản hồi từ quản trị viên</div>
                                <div class="text-xs sm:text-sm font-medium text-emerald-950 whitespace-pre-wrap">${escapeHtml(t.adminReply)}</div>
                            </div>
                        ` : ''}
                    </article>`;
            }).join('');
        }

        async function submitSupportTicket(event) {
            event.preventDefault();
            const category = document.getElementById('supportCategory')?.value || 'general';
            const contactEmail = (document.getElementById('supportEmail')?.value || '').trim();
            const subject = (document.getElementById('supportSubject')?.value || '').trim();
            const message = (document.getElementById('supportMessage')?.value || '').trim();
            const btn = document.getElementById('supportSubmitBtn');
            if (subject.length < 3 || message.length < 5) {
                showToast('Vui lòng nhập đầy đủ tiêu đề và nội dung yêu cầu.', 'error');
                return;
            }
            if (btn) {
                btn.disabled = true;
                btn.textContent = 'Đang gửi...';
            }
            try {
                const res = await fetch('/api/support/tickets', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ category, contactEmail, subject, message }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    showToast(data.error || 'Không thể gửi yêu cầu hỗ trợ.', 'error');
                    return;
                }
                document.getElementById('supportSubject').value = '';
                document.getElementById('supportMessage').value = '';
                toggleSupportForm(false);
                showToast('Đã gửi yêu cầu hỗ trợ tới quản trị viên.', 'success');
                setSupportTab('all');
                await loadSupportTickets();
            } catch (e) {
                showToast('Lỗi kết nối máy chủ. Vui lòng thử lại.', 'error');
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = 'Gửi yêu cầu';
                }
            }
        }

        function openAccountHub(section = 'settings') {
            playSfx('click');
            closeAccountMenu();
            toggleProfileNameEdit(false);
            renderAccountHub();
            switchAccountHubTab(section === 'achievements' ? 'achievements' : 'settings');
            const modal = document.getElementById('accountHubModal');
            if (modal) modal.classList.remove('hidden');
        }

        function switchAccountHubTab(tab) {
            const isAch = tab === 'achievements';
            const titleEl = document.getElementById('accountHubTitle');
            const tabSet = document.getElementById('hubTabSettings');
            const tabAch = document.getElementById('hubTabAchievements');
            const panelSet = document.getElementById('hubPanelSettings');
            const panelAch = document.getElementById('hubPanelAchievements');

            if (titleEl) titleEl.textContent = isAch ? 'Thành tích học tập' : 'Cài đặt';
            if (panelSet) panelSet.classList.toggle('hidden', isAch);
            if (panelAch) panelAch.classList.toggle('hidden', !isAch);

            if (tabSet && tabAch) {
                const activeCls = 'py-2 rounded-xl text-xs font-extrabold bg-white text-neutral-900 shadow-2xs';
                const idleCls = 'py-2 rounded-xl text-xs font-extrabold text-neutral-500 hover:text-neutral-800';
                tabSet.className = isAch ? idleCls : activeCls;
                tabAch.className = isAch ? activeCls : idleCls;
            }
        }

        function toggleProfileNameEdit(editing) {
            const view = document.getElementById('hubNameView');
            const form = document.getElementById('hubNameEditForm');
            const input = document.getElementById('hubNameEditInput');
            if (!view || !form) return;
            view.classList.toggle('hidden', editing);
            form.classList.toggle('hidden', !editing);
            if (editing && input) {
                input.value = currentUser ? (currentUser.displayName || '') : (localStorage.getItem('vocabdaily_local_name') || 'Khách học thử');
                input.focus();
            }
        }

        async function saveProfileNameEdit(event) {
            event.preventDefault();
            const input = document.getElementById('hubNameEditInput');
            const newName = (input?.value || '').trim().slice(0, 60);
            if (!newName) return;

            if (currentUser) {
                try {
                    const res = await fetch('/api/auth/profile', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ displayName: newName })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) throw new Error(data.error || 'Không thể cập nhật tên hiển thị.');
                    currentUser = data.user;
                    updateSyncIndicator('ok', currentUser.displayName);
                } catch (err) {
                    showToast(err.message, 'error');
                    return;
                }
            } else {
                try { localStorage.setItem('vocabdaily_local_name', newName); } catch (e) {}
            }
            toggleProfileNameEdit(false);
            renderAccountHub();
            playSfx('correct');
            showToast('Đã cập nhật tên hiển thị!', 'success');
        }

        function handleAvatarFileChange(event) {
            const file = event.target.files && event.target.files[0];
            if (!file) return;
            if (!file.type.startsWith('image/')) {
                showToast('Vui lòng chọn tệp hình ảnh hợp lệ.', 'warning');
                return;
            }
            const reader = new FileReader();
            reader.onload = () => {
                const img = new Image();
                img.onload = async () => {
                    const canvas = document.createElement('canvas');
                    const size = 128;
                    canvas.width = size;
                    canvas.height = size;
                    const ctx = canvas.getContext('2d');
                    const minSide = Math.min(img.width, img.height);
                    const sx = (img.width - minSide) / 2;
                    const sy = (img.height - minSide) / 2;
                    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
                    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);

                    if (currentUser) {
                        try {
                            const res = await fetch('/api/auth/profile', {
                                method: 'PUT',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ avatarUrl: dataUrl })
                            });
                            const data = await res.json().catch(() => ({}));
                            if (res.ok && data.user) {
                                currentUser = data.user;
                                updateSyncIndicator('ok', currentUser.displayName);
                            }
                        } catch (e) {}
                    }
                    try { localStorage.setItem('vocabdaily_local_avatar', dataUrl); } catch (e) {}
                    renderAccountHub();
                    playSfx('correct');
                    showToast('Đã cập nhật ảnh đại diện!', 'success');
                };
                img.src = String(reader.result || '');
            };
            reader.readAsDataURL(file);
        }

        function setDisplayLanguage(lang) {
            const safe = lang === 'en' ? 'en' : 'vi';
            try { localStorage.setItem('vocabdaily_lang', safe); } catch (e) {}
            playSfx('click');
            showToast(safe === 'en' ? 'Đã lưu tùy chọn ngôn ngữ English (bản dịch đầy đủ sẽ sớm ra mắt).' : 'Đã chọn ngôn ngữ hiển thị Tiếng Việt.', 'info');
        }

        function setSfxVolume(val) {
            const pct = Math.max(0, Math.min(100, Number(val) || 0));
            sfxVolume = pct / 100;
            sfxEnabled = pct > 0;
            try { localStorage.setItem('vocabdaily_sfx_volume', String(pct)); } catch (e) {}
            const label = document.getElementById('settingSfxVolumeVal');
            if (label) label.textContent = `${pct}%`;
            renderSfxIcon();
        }

        function toggleHelpAccordion() {
            const body = document.getElementById('helpAccordionBody');
            const arrow = document.getElementById('helpAccordionArrow');
            if (!body) return;
            playSfx('click');
            const willShow = body.classList.contains('hidden');
            body.classList.toggle('hidden', !willShow);
            if (arrow) arrow.textContent = willShow ? '▴' : '▾';
        }

        function shareAchievement(key) {
            const items = computeAchievements();
            const found = items.find(x => x.key === key) || items[0];
            if (!found) return;
            const msg = `VocabDaily — ${found.title}: ${found.current}/${found.target} ${found.unit}!`;
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(msg).then(
                    () => showToast('Đã sao chép thành tích để bạn chia sẻ!', 'success'),
                    () => showToast(msg, 'info')
                );
            } else {
                showToast(msg, 'info');
            }
        }

        // =========================================================================
        // 6. ĐIỀU HƯỚNG TAB & CẬP NHẬT GIAO DIỆN CHUNG
        // =========================================================================
        const TAB_TO_GROUP = {
            courses: 'courses',
            learn: 'study',
            topics: 'study',
            scanner: 'study',
            review: 'practice',
            writing: 'practice',
            strands: 'practice',
            arena: 'practice',
            notebook: 'notebook'
        };
        const GROUP_DEFAULT_TAB = {
            courses: 'courses',
            study: 'learn',
            practice: 'review',
            notebook: 'notebook'
        };

        function switchPrimaryTab(groupName) {
            const targetTab = GROUP_DEFAULT_TAB[groupName] || 'review';
            switchTab(targetTab);
        }

        function updateSubTabBars(tabName) {
            const group = TAB_TO_GROUP[tabName] || 'practice';
            const studyBar = document.getElementById('studySubTabs');
            const practiceBar = document.getElementById('practiceSubTabs');
            if (studyBar) studyBar.classList.toggle('hidden', isQuizActive || group !== 'study');
            if (practiceBar) practiceBar.classList.toggle('hidden', isQuizActive || group !== 'practice');

            document.querySelectorAll('.nav-tab[data-group], .bottom-nav-btn[data-group]').forEach(btn => {
                btn.classList.toggle('is-active', btn.dataset.group === group);
            });
            document.querySelectorAll('.sub-tab-btn[data-subtab]').forEach(btn => {
                const isAct = btn.dataset.subtab === tabName;
                btn.classList.toggle('is-active', isAct);
                btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
            });
        }

        const VALID_HASH_TABS = new Set(['review', 'learn', 'courses', 'notebook', 'writing', 'scanner', 'strands']);

        function switchTab(tabName, opts = {}) {
            if (!opts.silent) playSfx('click');
            if (tabName === 'topics') tabName = 'learn';
            activeTab = tabName;
            // Đóng hẳn drawer phản hồi nếu đang mở
            document.getElementById('feedbackDrawer').classList.remove('is-open');

            if (tabName !== 'review' && isQuizActive) {
                isQuizActive = false;
                setFocusMode(false, false);
                closeQuizShortcutPopover();
                document.getElementById('quizScreen').classList.add('hidden');
                document.getElementById('resultScreen').classList.add('hidden');
                document.getElementById('reviewDashboard').classList.remove('hidden');
            }

            if (!opts.skipHash && VALID_HASH_TABS.has(tabName)) {
                const targetHash = `#${tabName}`;
                if (window.location.hash !== targetHash) {
                    window.location.hash = targetHash;
                }
            }

            document.querySelectorAll('.tab-section').forEach(sec => sec.classList.add('hidden'));
            const target = document.getElementById(`tab-${tabName}`);
            if (target) target.classList.remove('hidden');

            updateSubTabBars(tabName);

            if (tabName === 'courses' && window.VocabCourses && typeof window.VocabCourses.onEnterTab === 'function') {
                window.VocabCourses.onEnterTab();
            }
            if (tabName === 'review') {
                refreshDashboardChart();
                syncLearningPrefsUi();
            }
            if (tabName === 'strands' && window.FourStrands && typeof window.FourStrands.onEnterTab === 'function') {
                window.FourStrands.onEnterTab();
            }
            if (tabName === 'learn') {
                refreshLearnNewTab();
                renderTopicsGrid();
                renderStarterLibrary();
            }
            if (tabName === 'notebook') renderDeckList();
            if (tabName === 'writing') {
                restoreWritingConfig();
                if (writingSelectedWords.length === 0) pickWritingWords();
                updateWritingLiveFeedback();
                renderWritingHistory();
            }
            if (tabName === 'arena' && window.IeltsArena) {
                window.IeltsArena.onEnterTab();
            }
        }

        window.addEventListener('hashchange', () => {
            const hashTab = window.location.hash.replace(/^#/, '').trim().toLowerCase();
            if (VALID_HASH_TABS.has(hashTab) && hashTab !== activeTab) {
                switchTab(hashTab, { skipHash: true, silent: true });
            }
        });

        function refreshAllViews() {
            refreshTopicSelects();
            refreshDashboardChart();
            refreshLearnNewTab();
            renderTopicsGrid();
            renderDeckList();
            renderWritingHistory();
        }

        function getUniqueTopics() {
            return Array.from(new Set(vocabDeck.map(w => (w.topic || 'Chưa phân loại').trim()))).sort();
        }

        function refreshTopicSelects() {
            const topics = getUniqueTopics();
            const configs = [
                { id: 'reviewTopicSelect', allLabel: 'Tất cả chủ đề' },
                { id: 'learnTopicSelect', allLabel: 'Tất cả chủ đề' },
                { id: 'writingTopicSelect', allLabel: 'Tất cả chủ đề' },
                { id: 'notebookTopicFilter', allLabel: 'Tất cả chủ đề' }
            ];
            configs.forEach(cfg => {
                const sel = document.getElementById(cfg.id);
                if (!sel) return;
                const prev = sel.value || 'ALL';
                sel.innerHTML = `<option value="ALL">${cfg.allLabel}</option>` +
                    topics.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
                sel.value = topics.includes(prev) ? prev : 'ALL';
            });
        }

        function refreshDashboardChart() {
            syncLearningPrefsUi();
            const selectedTopic = document.getElementById('reviewTopicSelect')?.value || 'ALL';
            const activeDeck = vocabDeck.filter(w => !w.dormant);
            const topicPool = selectedTopic === 'ALL'
                ? activeDeck
                : activeDeck.filter(w => (w.topic || 'Chưa phân loại') === selectedTopic);
            const pool = topicPool.filter(w => Number(w.mastery) >= 1);
            const newZeroCount = topicPool.filter(w => Number(w.mastery) === 0).length;
            const totalZeroCount = activeDeck.filter(w => Number(w.mastery) === 0).length;

            const navBadge = document.getElementById('navLearnBadge');
            const subLearnBadge = document.getElementById('subTabLearnBadge');
            [navBadge, subLearnBadge].forEach(b => {
                if (!b) return;
                b.textContent = String(totalZeroCount);
                b.classList.toggle('hidden', totalZeroCount === 0);
            });
            const newNotice = document.getElementById('reviewNewWordsNotice');
            const newNoticeText = document.getElementById('reviewNewWordsText');
            if (newNotice && newNoticeText) {
                if (newZeroCount > 0) {
                    newNoticeText.textContent = `Bạn có ${newZeroCount} từ mới (Cấp 0) chưa học — Học qua Flashcard ngay →`;
                    newNotice.classList.remove('hidden');
                } else {
                    newNotice.classList.add('hidden');
                }
            }

            const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
            pool.forEach(w => {
                const lvl = Math.min(5, Math.max(1, Number(w.mastery) || 1));
                counts[lvl]++;
            });

            const maxCount = Math.max(1, ...Object.values(counts));
            const totalLearned = pool.length;
            for (let lvl = 1; lvl <= 5; lvl++) {
                const countEl = document.getElementById(`barCount${lvl}`);
                const fillEl = document.getElementById(`barFill${lvl}`);
                const pct = totalLearned > 0 ? Math.round((counts[lvl] / totalLearned) * 100) : 0;
                const tooltip = `Cấp ${lvl}: ${counts[lvl]} từ (${pct}%)`;
                if (countEl) countEl.textContent = `${counts[lvl]} từ`;
                if (fillEl) {
                    const h = counts[lvl] === 0 ? 10 : Math.max(22, Math.round((counts[lvl] / maxCount) * 145));
                    fillEl.style.height = `${h}px`;
                    fillEl.setAttribute('title', tooltip);
                    if (fillEl.parentElement) fillEl.parentElement.setAttribute('title', tooltip);
                }
            }

            // Cập nhật thống kê sidebar phải
            const sideTotal = document.getElementById('sideTotalWords');
            const sideMastered = document.getElementById('sideMasteredWords');
            const sideStreak = document.getElementById('sideStreakNum');
            const dormantCount = vocabDeck.length - activeDeck.length;
            if (sideTotal) sideTotal.textContent = dormantCount > 0 ? `${activeDeck.length} từ (${dormantCount} ngủ đông)` : `${activeDeck.length} từ`;
            if (sideMastered) {
                const masteredCount = activeDeck.filter(w => (Number(w.mastery) || 1) >= 4).length;
                sideMastered.textContent = `${masteredCount} từ nhớ sâu`;
            }
            if (sideStreak) sideStreak.textContent = String(streakCount);

            // Cập nhật khung đề xuất Thời Điểm Vàng (SRS)
            const rec = getSmartRecommendation(pool, sessionSize);
            const allLearnedPool = activeDeck.filter(w => Number(w.mastery) >= 1);
            const globalRec = getSmartRecommendation(allLearnedPool, sessionSize);
            [document.getElementById('navDueBadge'), document.getElementById('subTabDueBadge')].forEach(b => {
                if (!b) return;
                b.textContent = String(globalRec.totalDue);
                b.classList.toggle('hidden', globalRec.totalDue <= 0);
            });
            const summaryEl = document.getElementById('dueSummaryText');
            const countdownEl = document.getElementById('smartCountdownBadge');
            const chipsEl = document.getElementById('smartPreviewChips');
            const startBtn = document.getElementById('smartStartBtn');

            if (summaryEl) {
                if (rec.mode === 'due') {
                    summaryEl.innerHTML = `Từ cần ôn lúc này: <span id="dueCountText" class="text-primary-token text-lg font-extrabold">${rec.totalDue} từ</span> (đề xuất ${rec.selected.length} từ)`;
                } else {
                    summaryEl.innerHTML = `Đã hoàn thành các từ đến hạn. Có thể ôn trước <span id="dueCountText" class="text-accent-token text-lg font-extrabold">${rec.selected.length} từ</span> tiếp theo`;
                }
            }

            if (countdownEl) {
                if (rec.mode === 'early' && rec.nextDueInMs > 0) {
                    countdownEl.textContent = `⏰ Lượt vàng sau: ${formatDurationVi(rec.nextDueInMs)}`;
                    countdownEl.classList.remove('hidden');
                } else {
                    countdownEl.classList.add('hidden');
                }
            }

            if (chipsEl) {
                chipsEl.innerHTML = rec.selected.slice(0, 6).map(item => `
                    <span class="px-2.5 py-1 rounded-full bg-white border border-amber-200 text-[11px] font-extrabold text-neutral-700">
                        ${escapeHtml(item.word.word)} <span class="text-amber-600 font-bold">· ${escapeHtml(item.srs.reason)}</span>
                    </span>
                `).join('') + (rec.selected.length > 6 ? `<span class="px-2.5 py-1 rounded-full bg-amber-100 text-[11px] font-extrabold text-amber-800">+${rec.selected.length - 6} từ nữa</span>` : '');
            }

            if (startBtn) {
                const startLabel = rec.mode === 'due'
                    ? `Học ngay ${rec.selected.length} từ giờ vàng`
                    : `Ôn sớm ${rec.selected.length} từ đề xuất`;
                startBtn.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-zap"/></svg> ${escapeHtml(startLabel)}`;
            }

            // Cập nhật trạng thái nút chế độ Trắc nghiệm (cần >= 4 từ & đủ đáp án gây nhiễu không trùng nghĩa)
            const choiceBtn = document.getElementById('btnModeChoice');
            const choiceHint = document.getElementById('choiceDisabledHint');
            const canChoice = canUseChoiceMode(pool);
            if (choiceBtn) choiceBtn.disabled = !canChoice;
            if (choiceHint) choiceHint.classList.toggle('hidden', canChoice);
            const displayMode = (!canChoice && activeReviewMode === 'choice') ? 'typing' : activeReviewMode;
            renderReviewModeButtons(displayMode);
            renderSessionSizeControls();
            renderDashboardCards();
            renderResumeSessionBanner();

            // Leech detection (wrongCount >= 4)
            const leechWords = topicPool.filter(w => (Number(w.wrongCount) || 0) >= 4);
            const leechBtn = document.getElementById('btnReviewLeeches');
            const leechBadge = document.getElementById('leechCountBadge');
            if (leechBadge) leechBadge.textContent = String(leechWords.length);
            if (leechBtn) leechBtn.classList.toggle('hidden', leechWords.length === 0);
        }

        function setSessionSize(n) {
            const parsed = Math.round(Number(n));
            if (!Number.isFinite(parsed) || parsed < 1) return;
            sessionSize = Math.min(100, Math.max(1, parsed));
            try {
                localStorage.setItem(SESSION_SIZE_KEY, String(sessionSize));
            } catch (e) {}
            renderSessionSizeControls();
            refreshDashboardChart();
        }

        function renderSessionSizeControls() {
            document.querySelectorAll('#sessionSizeButtons [data-size]').forEach(btn => {
                const sz = Number(btn.dataset.size);
                btn.classList.toggle('is-active', sz === sessionSize);
            });
            const inputEl = document.getElementById('sessionSizeInput');
            if (inputEl && document.activeElement !== inputEl) {
                inputEl.value = String(sessionSize);
            }
        }

        function canUseChoiceMode(pool) {
            if (!Array.isArray(pool) || pool.length < 4) return false;
            return pool.every(w => buildChoiceOptions(w, pool, 4) !== null);
        }

        function renderReviewModeButtons(effectiveMode = activeReviewMode) {
            document.querySelectorAll('#reviewModeSelector [data-mode]').forEach(btn => {
                btn.classList.toggle('is-active', btn.dataset.mode === effectiveMode);
            });
        }

        function localDateKey(d = new Date()) {
            const yr = d.getFullYear();
            const mo = String(d.getMonth() + 1).padStart(2, '0');
            const da = String(d.getDate()).padStart(2, '0');
            return `${yr}-${mo}-${da}`;
        }

        function getLastNDays(n = 7) {
            const days = [];
            const now = new Date();
            const dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
            for (let i = n - 1; i >= 0; i--) {
                const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
                const key = localDateKey(d);
                const entry = (dailyLog && dailyLog[key]) || { reviewed: 0, correct: 0 };
                const reviewed = Math.max(0, Number(entry.reviewed) || 0);
                const correct = Math.min(reviewed, Math.max(0, Number(entry.correct) || 0));
                days.push({
                    date: key,
                    label: i === 0 ? 'Nay' : dayNames[d.getDay()],
                    reviewed,
                    correct
                });
            }
            return days;
        }

        const DAILY_LEARNED_IDS_KEY = 'vocabdaily_daily_learned_ids_v1';
        const STREAK_SHIELD_WEEK_KEY = 'vocabdaily_streak_shield_week_v1';
        const HABIT_TIME_KEY = 'vocabdaily_habit_time_v1';

        function getIsoWeekKey(d = new Date()) {
            const copy = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
            const dayNum = copy.getUTCDay() || 7;
            copy.setUTCDate(copy.getUTCDate() + 4 - dayNum);
            const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
            const weekNo = Math.ceil((((copy - yearStart) / 86400000) + 1) / 7);
            return `${copy.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
        }

        function loadDailyLearnedMap() {
            try {
                const parsed = JSON.parse(localStorage.getItem(DAILY_LEARNED_IDS_KEY) || '{}');
                return parsed && typeof parsed === 'object' ? parsed : {};
            } catch (e) {
                return {};
            }
        }

        function recordLearnedWordToday(wordId) {
            if (!wordId) return getTodayLearnedCount();
            const k = localDateKey();
            const map = loadDailyLearnedMap();
            const arr = Array.isArray(map[k]) ? map[k] : [];
            const idStr = String(wordId);
            if (!arr.includes(idStr)) {
                arr.push(idStr);
                map[k] = arr;
                const keys = Object.keys(map).sort().reverse().slice(0, 14);
                const pruned = {};
                keys.forEach(dk => { pruned[dk] = map[dk]; });
                try { localStorage.setItem(DAILY_LEARNED_IDS_KEY, JSON.stringify(pruned)); } catch (e) {}
            }
            return arr.length;
        }

        function getTodayLearnedCount(todayKey = localDateKey()) {
            const map = loadDailyLearnedMap();
            const uniqueIds = Array.isArray(map[todayKey]) ? map[todayKey].length : 0;
            const entry = (dailyLog && dailyLog[todayKey]) || { reviewed: 0, correct: 0 };
            const loggedCorrect = Math.max(0, Number(entry.correct) || 0);
            return Math.max(uniqueIds, loggedCorrect);
        }

        function getHabitTimeSlot() {
            try {
                const saved = localStorage.getItem(HABIT_TIME_KEY);
                if (saved === '08:00' || saved === '12:30' || saved === '21:00') return saved;
            } catch (e) {}
            return '21:00';
        }

        function setHabitTimeSlot(slot) {
            const clean = (slot === '08:00' || slot === '12:30' || slot === '21:00') ? slot : '21:00';
            try { localStorage.setItem(HABIT_TIME_KEY, clean); } catch (e) {}
            document.querySelectorAll('#habitTimeSlotGroup [data-habit-time]').forEach(btn => {
                const active = btn.dataset.habitTime === clean;
                btn.classList.toggle('bg-amber-100', active);
                btn.classList.toggle('text-amber-900', active);
                btn.classList.toggle('text-neutral-600', !active);
            });
            showToast(`Đã lưu khung giờ học quen thuộc: ${clean} hằng ngày.`, 'success');
        }

        async function requestHabitNotification() {
            const slot = getHabitTimeSlot();
            if (typeof Notification === 'undefined') {
                showToast('Trình duyệt không hỗ trợ thông báo. Bạn có thể dùng nút Thêm lịch nhắc (.ics).', 'info');
                return;
            }
            try {
                const perm = await Notification.requestPermission();
                if (perm === 'granted') {
                    new Notification('VocabDaily — Nhắc giờ học', {
                        body: `Đã bật nhắc học lúc ${slot} hằng ngày. Chỉ 5 từ mỗi ngày để giữ chuỗi!`,
                        icon: '/static/mascot/mascot_logo.png',
                    });
                    showToast(`Đã bật thông báo nhắc học lúc ${slot}.`, 'success');
                } else {
                    showToast('Bạn chưa cấp quyền thông báo trình duyệt. Có thể dùng nút Thêm lịch nhắc (.ics).', 'info');
                }
            } catch (e) {
                showToast('Không thể bật thông báo trên thiết bị này.', 'info');
            }
        }

        function downloadHabitCalendarIcs() {
            const slot = getHabitTimeSlot();
            const [hh, mm] = slot.split(':').map(n => String(Number(n) || 0).padStart(2, '0'));
            const now = new Date();
            const y = now.getFullYear();
            const m = String(now.getMonth() + 1).padStart(2, '0');
            const d = String(now.getDate()).padStart(2, '0');
            const start = `${y}${m}${d}T${hh}${mm}00`;
            const endMin = String((Number(mm) + 10) % 60).padStart(2, '0');
            const endHr = String((Number(hh) + Math.floor((Number(mm) + 10) / 60)) % 24).padStart(2, '0');
            const end = `${y}${m}${d}T${endHr}${endMin}00`;
            const ics = [
                'BEGIN:VCALENDAR',
                'VERSION:2.0',
                'PRODID:-//VocabDaily//Habit Anchor//VI',
                'BEGIN:VEVENT',
                `UID:vocabdaily-habit-${Date.now()}@vocabdaily`,
                `DTSTART:${start}`,
                `DTEND:${end}`,
                'RRULE:FREQ=DAILY',
                'SUMMARY:Ôn từ vựng VocabDaily (5 phút Thời Điểm Vàng)',
                `DESCRIPTION:Mở VocabDaily (${window.location.origin}) và hoàn thành mục tiêu từ đã thuộc hôm nay!`,
                'END:VEVENT',
                'END:VCALENDAR',
            ].join('\r\n');
            const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `vocabdaily-nhac-hoc-${hh}h${mm}.ics`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            showToast(`Đã tải file lịch nhắc hằng ngày lúc ${slot}. Mở file để thêm vào lịch.`, 'success');
        }

        function getStreakInfo(log, todayKey = localDateKey()) {
            if (!log || typeof log !== 'object') return { streak: 0, shieldUsed: false, shieldAvailable: false };
            const parts = todayKey.split('-').map(Number);
            if (parts.length !== 3) return { streak: 0, shieldUsed: false, shieldAvailable: false };
            const todayDate = new Date(parts[0], parts[1] - 1, parts[2]);
            const countBackward = (startDate) => {
                let c = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
                let n = 0;
                while (n < 365) {
                    const k = localDateKey(c);
                    if ((Number((log[k] || {}).reviewed) || 0) < 1) break;
                    n++;
                    c = new Date(c.getFullYear(), c.getMonth(), c.getDate() - 1);
                }
                return n;
            };

            const todayRev = Number((log[todayKey] || {}).reviewed) || 0;
            const yest = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() - 1);
            const dayBefore = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() - 2);
            const yestRev = Number((log[localDateKey(yest)] || {}).reviewed) || 0;
            const weekKey = getIsoWeekKey(todayDate);
            let usedWeek = '';
            try { usedWeek = localStorage.getItem(STREAK_SHIELD_WEEK_KEY) || ''; } catch (e) {}

            // Case 1: active today or yesterday normally
            if (todayRev > 0) {
                const prior = yestRev > 0 ? countBackward(yest) : 0;
                if (yestRev === 0) {
                    const beforeGap = countBackward(dayBefore);
                    if (beforeGap >= 3 && (usedWeek === weekKey || !usedWeek || usedWeek !== weekKey)) {
                        try { localStorage.setItem(STREAK_SHIELD_WEEK_KEY, weekKey); } catch (e) {}
                        return { streak: 1 + beforeGap, shieldUsed: true, shieldAvailable: false };
                    }
                }
                const total = 1 + prior;
                return { streak: total, shieldUsed: false, shieldAvailable: total >= 3 && usedWeek !== weekKey };
            }
            if (yestRev > 0) {
                const total = countBackward(yest);
                return { streak: total, shieldUsed: false, shieldAvailable: total >= 3 && usedWeek !== weekKey };
            }
            // Case 2: missed yesterday only, had >= 3 day streak before yesterday -> Streak Shield protects!
            const beforeGap = countBackward(dayBefore);
            if (beforeGap >= 3 && (usedWeek !== weekKey || usedWeek === weekKey)) {
                try { localStorage.setItem(STREAK_SHIELD_WEEK_KEY, weekKey); } catch (e) {}
                return { streak: beforeGap, shieldUsed: true, shieldAvailable: false };
            }
            return { streak: 0, shieldUsed: false, shieldAvailable: false };
        }

        function computeDayStreak(log = dailyLog, todayKey = localDateKey()) {
            return getStreakInfo(log, todayKey).streak;
        }

        function renderDashboardCards() {
            const todayKey = localDateKey();
            const learnedToday = getTodayLearnedCount(todayKey);
            const goal = Math.max(1, Math.min(200, Number(dailyGoal) || 15));
            const pct = Math.min(100, Math.round((learnedToday / goal) * 100));

            const goalText = document.getElementById('goalProgressText');
            const ringArc = document.getElementById('goalRingArc');
            const ringPct = document.getElementById('goalRingPct');
            const dayStreakEl = document.getElementById('dayStreakNum');
            const shieldBadge = document.getElementById('streakShieldBadge');
            if (goalText) goalText.textContent = `${learnedToday} / ${goal} từ`;
            if (ringPct) ringPct.textContent = `${pct}%`;
            if (ringArc) {
                const circ = 163.36;
                ringArc.style.strokeDashoffset = String(circ * (1 - pct / 100));
            }
            const sInfo = getStreakInfo(dailyLog, todayKey);
            if (dayStreakEl) {
                dayStreakEl.textContent = String(sInfo.streak);
            }
            if (shieldBadge) {
                if (sInfo.shieldUsed) {
                    shieldBadge.textContent = '🛡️ Khiên bảo vệ đã giữ chuỗi cho bạn';
                    shieldBadge.classList.remove('hidden');
                } else if (sInfo.shieldAvailable) {
                    shieldBadge.textContent = '🛡️ Khiên bảo vệ chuỗi sẵn sàng';
                    shieldBadge.classList.remove('hidden');
                } else {
                    shieldBadge.classList.add('hidden');
                }
            }

            // Live Realm Telemetry Strip sync (Streak · Daily Goal · Active Non-Dormant Due)
            const nowMs = Date.now();
            const activeNonDormantPool = (vocabDeck || []).filter(w => w && !w.dormant && (Number(w.mastery) || 0) >= 1);
            const dueNonDormantCount = activeNonDormantPool.filter(w => {
                if (typeof getWordSrsStatus === 'function') return getWordSrsStatus(w, nowMs).isDue;
                return !w.nextReviewAt || Number(w.nextReviewAt) <= nowMs;
            }).length;
            const realmStripStreak = document.getElementById('realmStripStreak');
            const realmStripGoal = document.getElementById('realmStripGoal');
            const realmStripDue = document.getElementById('realmStripDue');
            if (realmStripStreak) realmStripStreak.textContent = String(computeDayStreak(dailyLog, todayKey));
            if (realmStripGoal) realmStripGoal.textContent = `${learnedToday}/${goal}`;
            if (realmStripDue) realmStripDue.textContent = String(dueNonDormantCount);

            // Behavioral Nudge #1: Show 2-min Micro-Sprint when today not started or >= 20 due
            const sprintBanner = document.getElementById('microSprintBanner');
            const sprintCopy = document.getElementById('microSprintCopy');
            if (sprintBanner && sprintCopy) {
                const activePool = (vocabDeck || []).filter(w => (Number(w.mastery) || 0) >= 1);
                const dueNow = activePool.filter(w => !w.nextReviewAt || w.nextReviewAt <= nowMs).length;
                if (activePool.length > 0 && (learnedToday === 0 || dueNow >= 20)) {
                    sprintCopy.textContent = dueNow >= 20
                        ? `Đừng ngợp với ${dueNow} từ đến hạn — làm gọn 5 từ trong 2 phút để mở đà.`
                        : 'Chỉ cần 2 phút với 5 từ ưu tiên nhất để mở chuỗi ngày hôm nay.';
                    sprintBanner.classList.remove('hidden');
                } else {
                    sprintBanner.classList.add('hidden');
                }
            }

            // Sync active habit time slot buttons in Settings
            const savedSlot = getHabitTimeSlot();
            document.querySelectorAll('#habitTimeSlotGroup [data-habit-time]').forEach(btn => {
                const active = btn.dataset.habitTime === savedSlot;
                btn.classList.toggle('bg-amber-100', active);
                btn.classList.toggle('text-amber-900', active);
                btn.classList.toggle('text-neutral-600', !active);
            });

            const chartEl = document.getElementById('weekChart');
            if (chartEl) {
                const days = getLastNDays(7);
                const maxRev = Math.max(goal, ...days.map(d => d.reviewed), 1);
                chartEl.innerHTML = days.map(d => {
                    const totalH = d.reviewed === 0 ? 6 : Math.max(14, Math.round((d.reviewed / maxRev) * 82));
                    const correctH = d.reviewed === 0 ? 0 : Math.round((d.correct / d.reviewed) * totalH);
                    return `
                        <div class="flex flex-col items-center justify-end h-full gap-1" aria-label="${escapeHtml(d.date)}: ${d.reviewed} lượt, ${d.correct} đúng">
                            <span class="text-[11px] font-extrabold text-neutral-500">${d.reviewed}</span>
                            <div class="w-full max-w-[36px] rounded-t-xl overflow-hidden flex flex-col justify-end bg-[#818CF8]/30" style="height: ${totalH}px;">
                                <div class="w-full bg-[#16A34A] transition-all duration-300" style="height: ${correctH}px;"></div>
                            </div>
                            <span class="text-[11px] font-bold text-neutral-400">${escapeHtml(d.label)}</span>
                        </div>
                    `;
                }).join('');
            }
        }

        function openGoalModal() {
            playSfx('click');
            const input = document.getElementById('goalInput');
            if (input) input.value = String(dailyGoal);
            document.getElementById('goalModal')?.classList.remove('hidden');
        }

        function saveDailyGoal(n) {
            const parsed = Math.round(Number(n));
            if (!Number.isFinite(parsed) || parsed < 1 || parsed > 200) {
                showToast('Mục tiêu cần nằm trong khoảng 1–200 từ/ngày!', 'warning');
                return;
            }
            dailyGoal = parsed;
            saveDeckToStorage();
            renderDashboardCards();
            closeModal('goalModal');
            playSfx('correct');
            showToast(`Đã đặt mục tiêu ${dailyGoal} từ mỗi ngày!`, 'success');
        }

        let learnBatchSize = 5;

        function setLearnBatchSize(size) {
            learnBatchSize = Math.max(0, Math.trunc(Number(size) || 0));
            document.querySelectorAll('#learnBatchButtons [data-learn-batch]').forEach(btn => {
                btn.classList.toggle('is-active', Number(btn.dataset.learnBatch) === learnBatchSize);
            });
            refreshLearnNewTab();
        }

        function refreshLearnNewTab() {
            const selTopic = document.getElementById('learnTopicSelect')?.value || 'ALL';
            const levelZeroWords = vocabDeck.filter(w => {
                if (w.dormant || Number(w.mastery) !== 0) return false;
                if (selTopic !== 'ALL' && (w.topic || 'Chưa phân loại') !== selTopic) return false;
                return true;
            });

            const mainCard = document.getElementById('learnNewMainCard');
            const emptyCard = document.getElementById('learnNewEmptyCard');
            const countEl = document.getElementById('learnNewCountText');
            const chipsEl = document.getElementById('learnPreviewChips');
            const startBtn = document.getElementById('btnStartLearnNew');

            if (countEl) countEl.textContent = `${levelZeroWords.length} từ`;
            if (mainCard && emptyCard) {
                mainCard.classList.toggle('hidden', levelZeroWords.length === 0);
                emptyCard.classList.toggle('hidden', levelZeroWords.length > 0);
            }
            if (chipsEl) {
                const preview = learnBatchSize > 0 ? levelZeroWords.slice(0, learnBatchSize) : levelZeroWords;
                chipsEl.innerHTML = preview.slice(0, 8).map(w => `
                    <span class="px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-[11px] font-extrabold text-neutral-700">
                        ${escapeHtml(w.word)} <span class="text-emerald-600 font-bold">· Cấp 0</span>
                    </span>
                `).join('') + (preview.length > 8 ? `<span class="px-2.5 py-1 rounded-full bg-emerald-100 text-[11px] font-extrabold text-emerald-800">+${preview.length - 8} từ nữa</span>` : '');
            }
            if (startBtn) {
                const takeCount = learnBatchSize > 0 ? Math.min(learnBatchSize, levelZeroWords.length) : levelZeroWords.length;
                startBtn.disabled = levelZeroWords.length === 0;
                startBtn.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-book-open"/></svg> Học ${takeCount} từ mới ngay (Flashcard + Cấp 1)`;
            }
        }

        function startLearnNewSession() {
            const selTopic = document.getElementById('learnTopicSelect')?.value || 'ALL';
            const levelZeroWords = vocabDeck.filter(w => {
                if (w.dormant || Number(w.mastery) !== 0) return false;
                if (selTopic !== 'ALL' && (w.topic || 'Chưa phân loại') !== selTopic) return false;
                return true;
            });
            if (levelZeroWords.length === 0) {
                showToast('Không còn từ mới (Cấp 0) nào để học!', 'info');
                return;
            }
            const batch = learnBatchSize > 0 ? levelZeroWords.slice(0, learnBatchSize) : levelZeroWords;
            sessionPool = [...vocabDeck];
            sessionReviewMode = 'typing';

            const fcStage = batch.map(w => ({ wordObj: w, stage: 'learn_flashcard', isRetry: false, retryTier: null, avoidType: null }));
            const step1Stage = shuffleArray(batch).map((w, idx) => {
                const hasEx = Boolean(matchWordInExample(w.example, w.word));
                let step1Type = 'meaning_ghost_easy';
                if (hasEx && idx % 2 === 0) {
                    step1Type = 'word_bank';
                } else if (String(w.word || '').trim().length >= 4 && idx % 3 === 1) {
                    step1Type = 'scramble_letters';
                } else if (!muteAudioExercisesForSession && idx % 3 === 2) {
                    step1Type = 'dictation';
                }
                return { wordObj: w, stage: 'learn_level1', forcedType: step1Type, isRetry: false, retryTier: 1, avoidType: null };
            });
            const step2Stage = shuffleArray(batch).map(w => ({
                wordObj: w,
                stage: 'learn_step2',
                isLearnStep2: true,
                forcedType: 'meaning_ghost_easy',
                isRetry: false,
                retryTier: 1,
                avoidType: null
            }));
            sessionQueue = [...fcStage, ...step1Stage, ...step2Stage];

            retryTracker = {};
            muteAudioExercisesForSession = false;
            isLearnNewMode = true;
            updateMuteAudioButtonUI();
            currentIndex = 0;
            correctCount = 0;
            wrongWordsList = [];
            isQuizActive = true;
            isAnswered = false;

            document.querySelectorAll('.tab-section').forEach(sec => sec.classList.add('hidden'));
            document.getElementById('tab-review').classList.remove('hidden');
            updateSubTabBars('learn');
            document.getElementById('feedbackDrawer').classList.remove('is-open');
            document.getElementById('reviewDashboard').classList.add('hidden');
            document.getElementById('resultScreen').classList.add('hidden');
            document.getElementById('resultScreen').classList.remove('flex');
            const quizEl = document.getElementById('quizScreen');
            quizEl.classList.remove('hidden');
            quizEl.classList.add('flex');
            setFocusMode(getFocusModePreference(), false);

            loadQuestion();
        }

        function getReviewMode() {
            try {
                const saved = localStorage.getItem(REVIEW_MODE_KEY);
                if (saved === 'typing' || saved === 'choice') return saved;
            } catch (e) {}
            return 'typing';
        }

        function setReviewMode(mode) {
            if (mode !== 'typing' && mode !== 'choice') mode = 'typing';
            const choiceBtn = document.getElementById('btnModeChoice');
            if (mode === 'choice' && choiceBtn && choiceBtn.disabled) {
                showToast('Cần ít nhất 4 từ đã học (Cấp 1–5) để bật Trắc nghiệm.', 'warning');
                return;
            }
            activeReviewMode = mode;
            try { localStorage.setItem(REVIEW_MODE_KEY, mode); } catch (e) {}
            renderReviewModeButtons();
        }

        // =========================================================================
        // 7. PHIÊN ÔN TẬP & GÕ CHỮ GỢI Ý ẨN MỜ THEO CẤP ĐỘ 1 -> 5
        // =========================================================================
        function matchWordInExample(example, word) {
            if (!example || !word) return null;
            const exStr = String(example);
            const cleanWord = String(word).trim().replace(/\s+/g, ' ');
            if (!cleanWord) return null;

            const irregularForms = {
                rise: ['rose', 'risen', 'rising', 'rises'],
                fall: ['fell', 'fallen', 'falling', 'falls'],
                draw: ['drew', 'drawn', 'drawing', 'draws'],
                lose: ['lost', 'losing', 'loses'],
                lead: ['led', 'leading', 'leads'],
                bring: ['brought', 'bringing', 'brings'],
                hold: ['held', 'holding', 'holds'],
                keep: ['kept', 'keeping', 'keeps'],
                make: ['made', 'making', 'makes'],
                take: ['took', 'taken', 'taking', 'takes'],
                give: ['gave', 'given', 'giving', 'gives'],
                grow: ['grew', 'grown', 'growing', 'grows'],
                drive: ['drove', 'driven', 'driving', 'drives'],
                undergo: ['underwent', 'undergone', 'undergoing', 'undergoes'],
                overtake: ['overtook', 'overtaken', 'overtaking', 'overtakes'],
                build: ['built', 'building', 'builds'],
                seek: ['sought', 'seeking', 'seeks'],
                strike: ['struck', 'stricken', 'striking', 'strikes'],
                withstand: ['withstood', 'withstanding', 'withstands'],
                bear: ['bore', 'borne', 'bearing', 'bears'],
                become: ['became', 'becoming', 'becomes'],
                begin: ['began', 'begun', 'beginning', 'begins'],
                break: ['broke', 'broken', 'breaking', 'breaks'],
                choose: ['chose', 'chosen', 'choosing', 'chooses'],
                deal: ['dealt', 'dealing', 'deals'],
                find: ['found', 'finding', 'finds'],
                leave: ['left', 'leaving', 'leaves'],
                meet: ['met', 'meeting', 'meets'],
                pay: ['paid', 'paying', 'pays'],
                set: ['setting', 'sets'],
                show: ['showed', 'shown', 'showing', 'shows'],
                spend: ['spent', 'spending', 'spends'],
                stand: ['stood', 'standing', 'stands'],
                win: ['won', 'winning', 'wins'],
                write: ['wrote', 'written', 'writing', 'writes']
            };

            const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const buildTokenPattern = (token) => {
                const lower = token.toLowerCase();
                const irreg = irregularForms[lower];
                if (irreg) {
                    return `(?:${[lower, ...irreg].map(esc).join('|')})`;
                }
                if (lower.length > 2 && lower.endsWith('y')) {
                    const stem = esc(token.slice(0, -1));
                    return `(?:${esc(token)}(?:s|es|ed|ing|d)?|${stem}(?:ies|ied|ying|y))`;
                }
                if (lower.length > 2 && lower.endsWith('e')) {
                    const stem = esc(token.slice(0, -1));
                    return `(?:${esc(token)}(?:s|es|ed|ing|d)?|${stem}(?:ing|ed|es|d))`;
                }
                return `${esc(token)}(?:s|es|ed|ing|d|ies|ied)?`;
            };

            const tokens = cleanWord.split(' ').filter(Boolean);
            const tokenPatterns = tokens.map(buildTokenPattern);
            const pattern = tokenPatterns.join('[\\s\\-]+');
            const regex = new RegExp(`\\b${pattern}\\b`, 'i');
            let match = regex.exec(exStr);
            if (!match && tokenPatterns.length >= 2) {
                const splitPattern = tokenPatterns.join('(?:[\\s\\-]+(?:[a-zA-Z\'-]+[\\s\\-]+){0,2})');
                match = new RegExp(`\\b${splitPattern}\\b`, 'i').exec(exStr);
            }
            if (!match) return null;

            const matchedText = match[0];
            return {
                matchedText,
                before: exStr.slice(0, match.index),
                after: exStr.slice(match.index + matchedText.length)
            };
        }

        function extractCollocationWindow(example, word) {
            const exMatch = matchWordInExample(example, word);
            if (!exMatch) return null;
            const beforeWords = String(exMatch.before || '').trim().split(/\s+/).filter(Boolean);
            const afterWords = String(exMatch.after || '').trim().split(/\s+/).filter(Boolean);
            const trimmedBefore = beforeWords.length > 2;
            const trimmedAfter = afterWords.length > 2;
            const beforeSlice = beforeWords.slice(-2);
            const afterSlice = afterWords.slice(0, 2);

            const before = `${trimmedBefore ? '... ' : ''}${beforeSlice.join(' ')}${beforeSlice.length ? ' ' : ''}`;
            const after = `${afterSlice.length ? ' ' : ''}${afterSlice.join(' ')}${trimmedAfter ? ' ...' : ''}`;
            return {
                before,
                after,
                text: `${before}______${after}`
            };
        }

        function levenshteinDistance(a, b) {
            const s = String(a || '');
            const t = String(b || '');
            const m = s.length;
            const n = t.length;
            if (m === 0) return n;
            if (n === 0) return m;
            let prev = new Array(n + 1);
            let curr = new Array(n + 1);
            for (let j = 0; j <= n; j++) prev[j] = j;
            for (let i = 1; i <= m; i++) {
                curr[0] = i;
                for (let j = 1; j <= n; j++) {
                    const cost = s[i - 1] === t[j - 1] ? 0 : 1;
                    curr[j] = Math.min(
                        prev[j] + 1,
                        curr[j - 1] + 1,
                        prev[j - 1] + cost
                    );
                }
                const tmp = prev;
                prev = curr;
                curr = tmp;
            }
            return prev[n];
        }

        function inflectWordToMatchForm(baseWord, matchedForm, targetBaseWord = '') {
            const cleanBase = String(baseWord || '').trim();
            const cleanMatched = String(matchedForm || '').trim();
            if (!cleanBase || !cleanMatched) return cleanBase;

            const isAllCaps = cleanMatched.length > 1 && /^[A-Z]+$/.test(cleanMatched);
            const isCapitalized = !isAllCaps && /^[A-Z]/.test(cleanMatched);
            const applyCase = (w) => {
                if (!w) return w;
                if (isAllCaps) return w.toUpperCase();
                if (isCapitalized) return w.charAt(0).toUpperCase() + w.slice(1);
                return w;
            };

            // Only apply grammatical suffix inflection to single-word distractors
            if (cleanBase.includes(' ')) {
                return applyCase(cleanBase);
            }

            const mLower = cleanMatched.toLowerCase();
            const tLower = String(targetBaseWord || '').trim().toLowerCase();
            let pattern = 'none';

            if (tLower) {
                if (mLower === tLower) {
                    pattern = 'none';
                } else if (mLower.endsWith('ing') && !tLower.endsWith('ing')) {
                    pattern = 'ing';
                } else if (
                    (mLower.endsWith('ied') || mLower.endsWith('ed') || mLower.endsWith('d')) &&
                    mLower.length > tLower.length &&
                    !tLower.endsWith('ed')
                ) {
                    pattern = 'ed';
                } else if (
                    (mLower.endsWith('ies') || mLower.endsWith('es') || mLower.endsWith('s')) &&
                    mLower.length > tLower.length
                ) {
                    pattern = 's';
                }
            } else {
                if (mLower.length > 4 && mLower.endsWith('ing')) {
                    pattern = 'ing';
                } else if (mLower.length > 3 && (mLower.endsWith('ied') || mLower.endsWith('ed'))) {
                    pattern = 'ed';
                } else if (
                    mLower.length > 3 &&
                    (mLower.endsWith('ies') || mLower.endsWith('es') ||
                        (mLower.endsWith('s') && !mLower.endsWith('ss') && !mLower.endsWith('us') && !mLower.endsWith('is')))
                ) {
                    pattern = 's';
                }
            }

            const bLower = cleanBase.toLowerCase();
            const shouldDoubleFinalConsonant = (w) =>
                /(?:^[^aeiou]*[aeiou][bcdfghjklmnpqrstvz]|(?:re|oc|in)cur|prefer|refer|defer|transfer|submit|admit|permit|commit|omit|equip|regret)$/.test(w);

            let inflected = cleanBase;
            if (pattern === 'ing') {
                if (bLower.endsWith('ing')) {
                    inflected = cleanBase;
                } else if (bLower.endsWith('ie')) {
                    inflected = cleanBase.slice(0, -2) + 'ying';
                } else if (bLower.endsWith('e') && !bLower.endsWith('ee')) {
                    inflected = cleanBase.slice(0, -1) + 'ing';
                } else if (shouldDoubleFinalConsonant(bLower)) {
                    inflected = cleanBase + cleanBase.slice(-1) + 'ing';
                } else {
                    inflected = cleanBase + 'ing';
                }
            } else if (pattern === 'ed') {
                if (bLower.endsWith('ed')) {
                    inflected = cleanBase;
                } else if (bLower.endsWith('y') && bLower.length > 2 && !/[aeiou]y$/.test(bLower)) {
                    inflected = cleanBase.slice(0, -1) + 'ied';
                } else if (bLower.endsWith('e')) {
                    inflected = cleanBase + 'd';
                } else if (shouldDoubleFinalConsonant(bLower)) {
                    inflected = cleanBase + cleanBase.slice(-1) + 'ed';
                } else {
                    inflected = cleanBase + 'ed';
                }
            } else if (pattern === 's') {
                if (bLower.endsWith('y') && bLower.length > 2 && !/[aeiou]y$/.test(bLower)) {
                    inflected = cleanBase.slice(0, -1) + 'ies';
                } else if (/(?:s|sh|ch|x|z|o)$/.test(bLower)) {
                    inflected = cleanBase + 'es';
                } else if (bLower.endsWith('s')) {
                    inflected = cleanBase;
                } else {
                    inflected = cleanBase + 's';
                }
            }

            return applyCase(inflected);
        }

        function scoreDistractorCandidate(target, candidate, mode = '') {
            if (!target || !candidate) return -999;
            let score = 0;

            const tWord = String(target.word || '').trim().toLowerCase();
            const cWord = String(candidate.word || '').trim().toLowerCase();
            const tPos = String(target.pos || '').trim().toLowerCase();
            const cPos = String(candidate.pos || '').trim().toLowerCase();
            const tTopic = String(target.topic || '').trim().toLowerCase();
            const cTopic = String(candidate.topic || '').trim().toLowerCase();
            const tMeaning = String(target.meaning || '').trim();
            const cMeaning = String(candidate.meaning || '').trim();

            if (tPos && cPos && tPos === cPos) score += 40;
            if (tTopic && cTopic && tTopic === cTopic) score += 22;

            const tWordCount = tWord ? tWord.split(/\s+/).filter(Boolean).length : 0;
            const cWordCount = cWord ? cWord.split(/\s+/).filter(Boolean).length : 0;
            if (tWordCount > 0 && cWordCount > 0) {
                const bothSingle = tWordCount === 1 && cWordCount === 1;
                const bothMulti = tWordCount > 1 && cWordCount > 1;
                if (bothSingle || (bothMulti && tWordCount === cWordCount)) {
                    score += 25;
                } else if (bothMulti) {
                    score += 15;
                } else {
                    score -= 35;
                }
            }

            const isMeaningMode = mode === 'context_mcq' || mode === 'audio_to_meaning';
            if (isMeaningMode) {
                const tLen = tMeaning.length;
                const cLen = cMeaning.length;
                if (tLen > 0 && cLen > 0) {
                    const diff = Math.abs(tLen - cLen);
                    const ratio = Math.min(tLen, cLen) / Math.max(tLen, cLen);
                    if (diff <= 4 || ratio >= 0.72) score += 20;
                    else if (diff <= 8 || ratio >= 0.52) score += 10;
                    else if (ratio < 0.35) score -= 10;
                }
            } else {
                const lenDiff = Math.abs(tWord.length - cWord.length);
                if (lenDiff <= 2) score += 18;
                else if (lenDiff <= 4) score += 10;

                if (tWord && cWord && tWord[0] === cWord[0]) score += 10;
                if (tWord.length >= 3 && cWord.length >= 3 && tWord.slice(-2) === cWord.slice(-2)) {
                    score += 10;
                }
            }

            score += Math.random() * 8;
            return score;
        }

        function buildDistractorWords(correctWordObj, count, options = {}) {
            if (!correctWordObj || count <= 0) return [];
            const mode = String(options.mode || '').trim();
            const pool = Array.isArray(options.pool) ? options.pool : (vocabDeck || []);
            const isMeaningMode = mode === 'context_mcq' || mode === 'audio_to_meaning';
            const targetWord = String(correctWordObj.word || '').trim().toLowerCase();
            const targetMeaning = String(correctWordObj.meaning || '').trim().toLowerCase();
            const seenWords = new Set([targetWord]);
            const seenMeanings = new Set(targetMeaning ? [targetMeaning] : []);
            const scored = [];

            for (const item of pool) {
                if (!item || !item.word) continue;
                const wNorm = String(item.word).trim().toLowerCase();
                if (!wNorm || seenWords.has(wNorm)) continue;
                const mNorm = String(item.meaning || '').trim().toLowerCase();
                if (isMeaningMode && mNorm && seenMeanings.has(mNorm)) continue;
                seenWords.add(wNorm);
                if (isMeaningMode && mNorm) seenMeanings.add(mNorm);
                scored.push({
                    item,
                    score: scoreDistractorCandidate(correctWordObj, item, mode)
                });
            }

            scored.sort((a, b) => b.score - a.score);
            return scored.slice(0, count).map(entry => entry.item);
        }

        function pickExerciseTypeForLevel(wordObj, lvl, avoidType = null, excludeAudio = false) {
            const level = Math.min(5, Math.max(1, Number(lvl) || 1));
            const exMatch = matchWordInExample(wordObj?.example, wordObj?.word);
            const deckLen = Array.isArray(vocabDeck) ? vocabDeck.length : 0;
            const wordLen = String(wordObj?.word || '').trim().length;
            const exWords = String(wordObj?.example || '').trim().split(/\s+/).filter(Boolean).length;

            let candidates = [];
            if (level === 1) {
                // Cấp 1: ưu tiên nghe đọc trước rồi viết lại + các bài gõ/ghép dễ (bỏ nhìn đoán nghĩa)
                candidates.push({ type: 'dictation', weight: 40 });
                candidates.push({ type: 'meaning_ghost_easy', weight: 30 });
                if (wordLen >= 3) candidates.push({ type: 'scramble_letters', weight: 18 });
                if (exMatch) candidates.push({ type: 'word_bank', weight: 12 });
            } else if (level === 2) {
                candidates.push({ type: 'meaning_ghost_easy', weight: 45 });
                if (wordLen >= 3) candidates.push({ type: 'scramble_letters', weight: 30 });
                if (exMatch) candidates.push({ type: 'word_bank', weight: 25 });
            } else if (level === 3) {
                if (exMatch && deckLen >= 4) candidates.push({ type: 'context_word_mcq', weight: 30 });
                candidates.push({ type: 'meaning_ghost_hard', weight: 30 });
                if (exMatch) {
                    candidates.push({ type: 'word_bank', weight: 15 });
                    candidates.push({ type: 'collocation_blank', weight: 10 });
                }
                if (deckLen >= 3) candidates.push({ type: 'meaning_to_audio', weight: 15 });
            } else if (level === 4) {
                if (exWords >= 5) candidates.push({ type: 'sentence_order', weight: 15 });
                if (exMatch) {
                    candidates.push({ type: 'context_ghost', weight: 30 });
                    candidates.push({ type: 'collocation_blank', weight: 15 });
                    if (deckLen >= 4) candidates.push({ type: 'context_word_mcq', weight: 20 });
                    if (deckLen >= 3) candidates.push({ type: 'context_to_audio', weight: 20 });
                } else {
                    candidates.push({ type: 'meaning_blank', weight: 60 });
                }
            } else {
                if (exWords >= 5) candidates.push({ type: 'sentence_order', weight: 10 });
                if (exMatch) {
                    candidates.push({ type: 'context_blank', weight: 35 });
                    candidates.push({ type: 'collocation_blank', weight: 15 });
                }
                candidates.push({ type: 'meaning_blank', weight: 25 });
                candidates.push({ type: 'dictation', weight: 15 });
            }

            // Adjust weights by learner direction profile (L2->L1 receptive vs L1->L2 productive)
            const prefs = getLearningPrefs();
            if (typeof window !== 'undefined' && window.FsrsEngine && prefs.directionProfile !== 'balanced') {
                const boostSet = prefs.directionProfile === 'productive'
                    ? window.FsrsEngine.PRODUCTIVE_EXERCISES
                    : window.FsrsEngine.RECEPTIVE_EXERCISES;
                candidates = candidates.map(c => ({
                    type: c.type,
                    weight: boostSet.has(c.type) ? c.weight * 2.2 : Math.max(5, c.weight * 0.7)
                }));
            }

            if (excludeAudio) {
                candidates = candidates.filter(c => !AUDIO_EXERCISE_TYPES.has(c.type));
            }
            if (avoidType) {
                const nonAvoid = candidates.filter(c => c.type !== avoidType);
                if (nonAvoid.length > 0) candidates = nonAvoid;
            }
            if (candidates.length === 0) {
                return level <= 2 ? 'meaning_ghost_easy' : 'meaning_blank';
            }

            const totalWeight = candidates.reduce((sum, c) => sum + c.weight, 0);
            let roll = Math.random() * totalWeight;
            for (const c of candidates) {
                roll -= c.weight;
                if (roll <= 0) return c.type;
            }
            return candidates[candidates.length - 1].type;
        }

        function buildScrambleChunks(word) {
            const trimmed = String(word || '').trim().replace(/\s+/g, ' ');
            if (!trimmed) return [];
            const chunks = [];
            if (!trimmed.includes(' ')) {
                const chars = Array.from(trimmed);
                if (chars.length <= 7) {
                    return chars;
                }
                const size = chars.length <= 11 ? 2 : 3;
                for (let i = 0; i < chars.length; i += size) {
                    chunks.push(chars.slice(i, i + size).join(''));
                }
                if (chunks.length >= 2 && chunks[chunks.length - 1].length === 1) {
                    const last = chunks.pop();
                    chunks[chunks.length - 1] += last;
                }
                return chunks;
            }

            const words = trimmed.split(' ');
            for (const w of words) {
                if (w.length > 6) {
                    const mid = Math.ceil(w.length / 2);
                    chunks.push(w.slice(0, mid), w.slice(mid));
                } else {
                    chunks.push(w);
                }
            }
            return chunks;
        }

        function buildSentenceChunks(example) {
            const words = String(example || '').trim().split(/\s+/).filter(Boolean);
            const n = words.length;
            if (n === 0) return [];
            const k = n <= 7 ? 4 : (n <= 11 ? 5 : 6);
            const actualK = Math.min(k, n);
            const base = Math.floor(n / actualK);
            const rem = n % actualK;
            const chunks = [];
            let offset = 0;
            for (let i = 0; i < actualK; i++) {
                const len = base + (i < rem ? 1 : 0);
                chunks.push(words.slice(offset, offset + len).join(' '));
                offset += len;
            }
            return chunks;
        }

        function updateMuteAudioButtonUI() {
            const btn = document.getElementById('btnMuteAudioSession');
            if (!btn) return;
            btn.disabled = muteAudioExercisesForSession;
            btn.classList.toggle('opacity-50', muteAudioExercisesForSession);
            btn.setAttribute('aria-pressed', muteAudioExercisesForSession ? 'true' : 'false');
            btn.title = muteAudioExercisesForSession
                ? 'Đã tắt bài tập nghe trong phiên này'
                : 'Tắt bài tập nghe trong phiên này';
        }

        function muteAudioForCurrentSession() {
            muteAudioExercisesForSession = true;
            try {
                if (window.VocabAudioEngine && typeof window.VocabAudioEngine.stop === 'function') {
                    window.VocabAudioEngine.stop();
                }
                if ('speechSynthesis' in window) window.speechSynthesis.cancel();
            } catch (e) {}
            updateMuteAudioButtonUI();
            showToast('Đã tắt bài tập nghe trong phiên này!', 'info');
            if (isQuizActive && !isAnswered && AUDIO_EXERCISE_TYPES.has(currentMode)) {
                loadQuestion();
            }
        }

        function startQuizSession(mode = 'smart', topicOverride = null, levelFilter = null) {
            playSfx('click');

            if (topicOverride) {
                const sel = document.getElementById('reviewTopicSelect');
                if (sel) sel.value = topicOverride;
                if (activeTab !== 'review') {
                    activeTab = 'review';
                    document.querySelectorAll('.tab-section').forEach(sec => sec.classList.add('hidden'));
                    document.getElementById('tab-review')?.classList.remove('hidden');
                    document.querySelectorAll('.nav-tab, .bottom-nav-btn').forEach(btn => {
                        btn.classList.toggle('is-active', btn.dataset.tab === 'review');
                    });
                }
            }

            const selectedTopic = document.getElementById('reviewTopicSelect')?.value || 'ALL';
            const topicPool = selectedTopic === 'ALL'
                ? [...vocabDeck]
                : vocabDeck.filter(w => (w.topic || 'Chưa phân loại') === selectedTopic);
            const pool = topicPool.filter(w => Number(w.mastery) >= 1);

            if (pool.length === 0) {
                const zeroCount = topicPool.filter(w => Number(w.mastery) === 0).length;
                if (zeroCount > 0) {
                    showToast(`Có ${zeroCount} từ mới (Cấp 0). Hãy hoàn thành thẻ ghi nhớ ở mục "Học từ mới" trước.`, 'info');
                    switchTab('learn');
                } else {
                    showToast('Chưa có từ vựng nào trong bộ từ này!', 'warning');
                }
                return;
            }
            sessionPool = [...pool];
            sessionReviewMode = (activeReviewMode === 'choice' && !canUseChoiceMode(pool))
                ? 'typing'
                : activeReviewMode;

            let rawQueue = [];
            if (mode === 'level' && levelFilter) {
                const filtered = pool.filter(w => Math.min(5, Math.max(1, Number(w.mastery) || 1)) === levelFilter);
                if (filtered.length === 0) {
                    showToast(`Chưa có từ nào ở Cấp độ ${levelFilter}!`, 'info');
                    return;
                }
                rawQueue = shuffleArray(filtered);
            } else if (mode === 'smart') {
                const rec = getSmartRecommendation(pool, sessionSize);
                rawQueue = rec.selected.map(x => x.word);
            } else {
                rawQueue = shuffleArray(pool);
            }

            sessionQueue = rawQueue.map(w => ({ wordObj: w, isRetry: false, retryTier: null, avoidType: null }));
            retryTracker = {};
            muteAudioExercisesForSession = false;
            isLearnNewMode = false;
            updateMuteAudioButtonUI();

            currentIndex = 0;
            correctCount = 0;
            wrongWordsList = [];
            isQuizActive = true;
            isAnswered = false;

            document.getElementById('feedbackDrawer').classList.remove('is-open');
            updateSubTabBars('review');
            document.getElementById('reviewDashboard').classList.add('hidden');
            document.getElementById('resultScreen').classList.add('hidden');
            document.getElementById('resultScreen').classList.remove('flex');
            const quizEl = document.getElementById('quizScreen');
            quizEl.classList.remove('hidden');
            quizEl.classList.add('flex');
            setFocusMode(getFocusModePreference(), false);

            loadQuestion();
        }

        function startLeechReviewSession() {
            playSfx('click');
            const selectedTopic = document.getElementById('reviewTopicSelect')?.value || 'ALL';
            const topicPool = selectedTopic === 'ALL'
                ? [...vocabDeck]
                : vocabDeck.filter(w => (w.topic || 'Chưa phân loại') === selectedTopic);
            const leeches = topicPool
                .filter(w => (Number(w.wrongCount) || 0) >= 4)
                .sort((a, b) => (Number(b.wrongCount) || 0) - (Number(a.wrongCount) || 0))
                .slice(0, sessionSize);

            if (leeches.length === 0) {
                showToast('Hiện chưa có từ hay nhầm nào cần ôn!', 'info');
                return;
            }

            sessionPool = [...vocabDeck];
            sessionReviewMode = (activeReviewMode === 'choice' && !canUseChoiceMode(sessionPool))
                ? 'typing'
                : activeReviewMode;

            sessionQueue = leeches.map(w => ({ wordObj: w, isRetry: false, retryTier: null, avoidType: null }));
            retryTracker = {};
            muteAudioExercisesForSession = false;
            isLearnNewMode = false;
            updateMuteAudioButtonUI();

            currentIndex = 0;
            correctCount = 0;
            wrongWordsList = [];
            isQuizActive = true;
            isAnswered = false;

            document.getElementById('feedbackDrawer')?.classList.remove('is-open');
            updateSubTabBars('review');
            document.getElementById('reviewDashboard')?.classList.add('hidden');
            document.getElementById('resultScreen')?.classList.add('hidden');
            document.getElementById('resultScreen')?.classList.remove('flex');
            const quizEl = document.getElementById('quizScreen');
            if (quizEl) {
                quizEl.classList.remove('hidden');
                quizEl.classList.add('flex');
            }
            setFocusMode(getFocusModePreference(), false);

            loadQuestion();
        }

        function computeHintIndices(chars, mode) {
            const hints = new Set();
            const letterIndices = [];
            chars.forEach((ch, idx) => {
                if (ch !== ' ') letterIndices.push(idx);
            });
            if (
                letterIndices.length === 0 ||
                mode === 'meaning_blank' ||
                mode === 'context_blank' ||
                mode === 'collocation_blank' ||
                mode === 'dictation' ||
                mode === 'blind' ||
                mode === 'listen'
            ) {
                return hints;
            }

            if (mode === 'context_ghost' || mode === 'context') {
                hints.add(letterIndices[0]);
                return hints;
            }

            const ratio = (mode === 'meaning_ghost_easy' || mode === 'ghost_high') ? 0.40 : 0.18;
            const targetHintCount = Math.max(1, Math.round(letterIndices.length * ratio));
            hints.add(letterIndices[0]);

            const remaining = shuffleArray(letterIndices.slice(1));
            for (const idx of remaining) {
                if (hints.size >= targetHintCount) break;
                hints.add(idx);
            }
            return hints;
        }

        function syncQuizFocusStreakUI() {
            const focusStreak = document.getElementById('quizFocusStreakNum');
            const focusStreakBadge = document.getElementById('quizFocusStreakBadge');
            if (focusStreak) focusStreak.textContent = String(streakCount);
            if (focusStreakBadge) focusStreakBadge.classList.toggle('is-hot-streak', streakCount >= 3);
        }

        function updateQuizProgressUI() {
            const total = Math.max(1, sessionQueue.length);
            const pct = Math.max(6, Math.round(((currentIndex + 1) / total) * 100));
            const bar = document.getElementById('quizProgressBar');
            const mascot = document.getElementById('quizProgressMascot');
            const counter = document.getElementById('quizCounterText');
            if (bar) bar.style.width = `${pct}%`;
            if (mascot) mascot.style.left = `${pct}%`;
            if (counter) counter.textContent = `${currentIndex + 1}/${total}`;
            syncQuizFocusStreakUI();
        }

        function loadQuestion() {
            if (currentIndex >= sessionQueue.length) {
                showSessionResult();
                return;
            }

            const rawItem = sessionQueue[currentIndex];
            currentQuestionItem = (rawItem && rawItem.wordObj)
                ? rawItem
                : { wordObj: rawItem, isRetry: false, retryTier: null, avoidType: null };
            currentWordObj = currentQuestionItem.wordObj;
            isAnswered = false;
            currentQuestionTypoUsed = false;
            currentMcqData = null;
            currentTileData = null;

            document.getElementById('feedbackDrawer').classList.remove('is-open');
            document.getElementById('imeWarningHint').classList.add('hidden');
            document.getElementById('typoHintBanner')?.classList.add('hidden');

            const quizMasterBtn = document.getElementById('btnQuizMasterNow');
            if (quizMasterBtn) {
                const alreadyMax = (Number(currentWordObj?.mastery) || 0) >= 5;
                quizMasterBtn.classList.toggle('hidden', alreadyMax);
            }

            updateQuizProgressUI();

            const leechBadge = document.getElementById('quizLeechBadge');
            if (leechBadge) {
                const wrongCnt = Number(currentWordObj.wrongCount) || 0;
                if (wrongCnt >= 4) {
                    leechBadge.textContent = `🔥 Hay nhầm (${wrongCnt} lần)`;
                    leechBadge.classList.remove('hidden');
                } else {
                    leechBadge.classList.add('hidden');
                }
            }

            const retryBadge = document.getElementById('quizRetryBadge');
            if (retryBadge) {
                if (currentQuestionItem.isRetry) {
                    retryBadge.textContent = '🔁 Học lại mức dễ hơn';
                    retryBadge.classList.remove('hidden');
                } else {
                    retryBadge.classList.add('hidden');
                }
            }

            const itemStage = currentQuestionItem.stage || null;
            const rawWordMastery = Math.min(5, Math.max(0, Number(currentWordObj.mastery) || 0));
            const wordMastery = itemStage === 'learn_flashcard' ? rawWordMastery : Math.max(1, rawWordMastery);
            const effectiveLvl = (itemStage === 'learn_level1' || itemStage === 'learn_step2' || currentQuestionItem.isLearnStep2)
                ? 1
                : (currentQuestionItem.isRetry && currentQuestionItem.retryTier
                    ? Math.min(5, Math.max(1, Number(currentQuestionItem.retryTier)))
                    : Math.max(1, wordMastery));
            const srs = getWordSrsStatus(currentWordObj);
            questionStartedAt = Date.now();
            if (window.VocabAudioEngine && typeof window.VocabAudioEngine.prefetch === 'function' && currentWordObj?.word) {
                window.VocabAudioEngine.prefetch(currentWordObj.word);
            }
            prefetchExampleTranslation(currentWordObj);
            if (typeof sessionQueue !== 'undefined' && Array.isArray(sessionQueue) && sessionQueue[currentIndex + 1]?.wordObj) {
                prefetchExampleTranslation(sessionQueue[currentIndex + 1].wordObj);
            }
            document.getElementById('quizMasteryBadge').textContent = `Cấp ${wordMastery}`;
            document.getElementById('quizSrsReasonBadge').textContent = itemStage === 'learn_flashcard'
                ? '🆕 Từ mới'
                : (itemStage === 'learn_step2' || currentQuestionItem.isLearnStep2
                    ? '✍️ Bước 2: Gõ nhẹ'
                    : (itemStage === 'learn_level1' ? '⚡ Bước 1: Nhận diện' : srs.reason));

            const typingEl = document.getElementById('typingScreen');
            const fcEl = document.getElementById('flashcardScreen');
            const choiceEl = document.getElementById('choiceScreen');
            const audioGroup = document.getElementById('quizAudioGroup');

            typingEl.classList.add('hidden');
            fcEl.classList.add('hidden');
            fcEl.classList.remove('flex');
            choiceEl.classList.add('hidden');
            choiceEl.classList.remove('flex');

            if (itemStage === 'learn_flashcard' || sessionReviewMode === 'flashcard') {
                currentMode = 'flashcard';
                document.getElementById('quizModeLabel').textContent = 'Học từ mới · Flashcard';
                audioGroup.classList.remove('hidden');
                fcEl.classList.remove('hidden');
                fcEl.classList.add('flex');

                flashcardFlipped = false;
                document.getElementById('fcFront').classList.remove('hidden');
                document.getElementById('fcBack').classList.add('hidden');
                document.getElementById('fcWord').textContent = currentWordObj.word;
                document.getElementById('fcPos').textContent = currentWordObj.pos || 'n';
                document.getElementById('fcPhonetic').textContent = currentWordObj.phonetic || '';
                document.getElementById('fcBackWord').textContent = `${currentWordObj.word} (${currentWordObj.pos || 'n'})`;
                renderFlashcardMeaning(currentWordObj.meaning);
                document.getElementById('fcExample').textContent = currentWordObj.example || '';
                const fcExBtn = document.getElementById('btnTranslateFcEx');
                const fcExVi = document.getElementById('fcExampleVi');
                if (fcExBtn) fcExBtn.classList.toggle('hidden', !currentWordObj.example);
                if (fcExVi) { fcExVi.classList.add('hidden'); fcExVi.textContent = ''; fcExVi.dataset.src = ''; }
                if (!muteAudioExercisesForSession) speakCurrentWord(1.0);
                return;
            }

            // Cấp 1 không dùng bài nhìn đoán nghĩa (Trắc nghiệm 4 đáp án); chỉ áp dụng chế độ Trắc nghiệm từ Cấp 2 trở lên
            if (sessionReviewMode === 'choice' && effectiveLvl >= 2) {
                const choicePool = canUseChoiceMode(sessionPool) ? sessionPool : vocabDeck;
                const data = buildChoiceOptions(currentWordObj, choicePool, 4);
                if (data) {
                    currentMode = 'choice';
                    currentChoiceData = data;
                    document.getElementById('quizModeLabel').textContent = 'Trắc nghiệm 4 đáp án';
                    audioGroup.classList.add('hidden');
                    choiceEl.classList.remove('hidden');
                    choiceEl.classList.add('flex');

                    document.getElementById('choicePosHint').textContent = currentWordObj.pos || 'n';
                    document.getElementById('choiceMeaningText').textContent = splitMeaningAndNotes(currentWordObj.meaning).core;
                    const grid = document.getElementById('choiceOptionsGrid');
                    grid.innerHTML = data.options.map((opt, idx) => `
                        <button type="button" data-choice-idx="${idx}" onclick="pickChoice(${idx})"
                            class="choice-btn min-h-[58px] px-4 py-3 text-left flex items-center gap-3 font-extrabold text-sm sm:text-base">
                            <span class="w-7 h-7 rounded-lg bento-pill flex items-center justify-center text-xs font-extrabold shrink-0">${idx + 1}</span>
                            <span class="truncate">${escapeHtml(opt)}</span>
                        </button>
                    `).join('');
                    return;
                }
            }

            // Chế độ Smart/Adaptive: 16 dạng bài tập theo 5 cấp độ
            typingEl.classList.remove('hidden');
            const exType = currentQuestionItem.forcedType
                ? currentQuestionItem.forcedType
                : pickExerciseTypeForLevel(
                    currentWordObj,
                    effectiveLvl,
                    currentQuestionItem.avoidType || null,
                    muteAudioExercisesForSession
                );
            currentMode = exType;
            document.getElementById('quizModeLabel').textContent = EXERCISE_LABELS[exType] || 'Ôn tập từ vựng';

            const meaningEl = document.getElementById('quizMeaningText');
            const contextEl = document.getElementById('quizContextSentence');
            const ghostBox = document.getElementById('ghostInputBox');
            const dictWrap = document.getElementById('dictationInputWrap');
            const dictInput = document.getElementById('dictationInput');
            const mcqWrap = document.getElementById('mcqOptionsWrap');
            const tileWrap = document.getElementById('tileExerciseWrap');
            const revealBtn = document.getElementById('btnRevealOne');
            const spaceNotice = document.getElementById('spaceNoticeHint');
            const checkBtn = document.getElementById('btnCheckAnswer');
            const giveUpBtn = document.getElementById('btnGiveUp');

            ghostBox?.classList.add('hidden');
            dictWrap?.classList.add('hidden');
            mcqWrap?.classList.add('hidden');
            tileWrap?.classList.add('hidden');
            revealBtn?.classList.add('hidden');
            spaceNotice?.classList.add('hidden');
            contextEl?.classList.add('hidden');
            if (checkBtn) checkBtn.classList.remove('hidden');
            if (giveUpBtn) giveUpBtn.classList.remove('hidden');

            const exMatch = matchWordInExample(currentWordObj.example, currentWordObj.word);
            const renderBlankSentence = () => {
                if (!exMatch) return;
                contextEl.innerHTML = `${escapeHtml(exMatch.before)}<span class="context-highlight">________</span>${escapeHtml(exMatch.after)}`;
                contextEl.classList.remove('hidden');
            };
            const renderUnderlinedSentence = () => {
                if (!exMatch) return;
                contextEl.innerHTML = `${escapeHtml(exMatch.before)}<span class="context-highlight">${escapeHtml(exMatch.matchedText)}</span>${escapeHtml(exMatch.after)}`;
                contextEl.classList.remove('hidden');
            };

            if (MCQ_EXERCISE_TYPES.has(exType)) {
                const isAudioChoiceType = exType === 'meaning_to_audio' || exType === 'context_to_audio';
                audioGroup.classList.toggle('hidden', exType !== 'audio_to_meaning');
                if (checkBtn) {
                    checkBtn.classList.toggle('hidden', !isAudioChoiceType);
                    checkBtn.disabled = isAudioChoiceType;
                }
                if (giveUpBtn) giveUpBtn.classList.toggle('hidden', !isAudioChoiceType);
                if (mcqWrap) mcqWrap.classList.remove('hidden');

                if (exType === 'context_mcq') {
                    meaningEl.textContent = 'Chọn nghĩa của từ được gạch chân';
                    renderUnderlinedSentence();
                } else if (exType === 'meaning_to_word_mcq') {
                    meaningEl.textContent = `${splitMeaningAndNotes(currentWordObj.meaning).core} (${currentWordObj.pos})`;
                } else if (exType === 'context_word_mcq') {
                    meaningEl.textContent = effectiveLvl <= 3
                        ? `Gợi ý nghĩa: ${currentWordObj.meaning} (${currentWordObj.pos})`
                        : 'Chọn từ thích hợp điền vào chỗ trống';
                    renderBlankSentence();
                } else if (exType === 'audio_to_meaning') {
                    meaningEl.textContent = 'Nghe phát âm và chọn nghĩa đúng';
                    if (!muteAudioExercisesForSession) speakCurrentWord(1.0);
                } else if (exType === 'meaning_to_audio') {
                    meaningEl.textContent = `${splitMeaningAndNotes(currentWordObj.meaning).core} (${currentWordObj.pos})`;
                } else if (exType === 'context_to_audio') {
                    meaningEl.textContent = 'Nghe và chọn phát âm điền vào chỗ trống';
                    renderBlankSentence();
                }

                renderMcqExercise(exType, currentWordObj);
                return;
            }

            if (TILE_EXERCISE_TYPES.has(exType)) {
                audioGroup.classList.toggle('hidden', exType === 'sentence_order');
                if (tileWrap) tileWrap.classList.remove('hidden');

                if (exType === 'word_bank') {
                    meaningEl.textContent = effectiveLvl <= 2
                        ? `Ghép thẻ từ đúng với nghĩa "${currentWordObj.meaning}" (${currentWordObj.pos})`
                        : 'Ghép thẻ từ đúng vào chỗ trống';
                    renderBlankSentence();
                } else if (exType === 'scramble_letters') {
                    meaningEl.textContent = `${splitMeaningAndNotes(currentWordObj.meaning).core} (${currentWordObj.pos})`;
                } else if (exType === 'sentence_order') {
                    meaningEl.textContent = effectiveLvl <= 4
                        ? `Sắp xếp câu với "${currentWordObj.word}" (${currentWordObj.meaning})`
                        : 'Sắp xếp cụm từ thành câu hoàn chỉnh';
                }

                renderTileExercise(exType, currentWordObj, effectiveLvl);
                return;
            }

            audioGroup.classList.remove('hidden');
            const hasSpaces = currentWordObj.word.trim().includes(' ');

            if (exType === 'dictation') {
                meaningEl.textContent = 'Nghe phát âm và gõ lại từ tiếng Anh';
                dictWrap.classList.remove('hidden');
                dictInput.disabled = false;
                dictInput.value = '';
                setTimeout(() => dictInput.focus(), 60);
                if (!muteAudioExercisesForSession) speakCurrentWord(1.0);
                return;
            }

            // Ghost & Blank typing modes
            spaceNotice.classList.toggle('hidden', !hasSpaces);
            ghostBox.classList.remove('hidden');
            revealBtn.classList.remove('hidden');

            if (exType === 'collocation_blank') {
                meaningEl.textContent = `${splitMeaningAndNotes(currentWordObj.meaning).core} (${currentWordObj.pos})`;
                const collWin = (currentWordObj.collocation && extractCollocationWindow(currentWordObj.collocation, currentWordObj.word))
                    || extractCollocationWindow(currentWordObj.example, currentWordObj.word);
                if (collWin && contextEl) {
                    contextEl.innerHTML = `${escapeHtml(collWin.before)}<span class="context-highlight">________</span>${escapeHtml(collWin.after)}`;
                    contextEl.classList.remove('hidden');
                } else {
                    renderBlankSentence();
                }
            } else if (exType === 'context_ghost' || exType === 'context_blank') {
                meaningEl.textContent = exType === 'context_ghost'
                    ? `${currentWordObj.meaning} (${currentWordObj.pos})`
                    : 'Điền từ tiếng Anh vào chỗ trống';
                renderBlankSentence();
            } else {
                meaningEl.textContent = `${splitMeaningAndNotes(currentWordObj.meaning).core} (${currentWordObj.pos})`;
            }

            targetChars = Array.from(currentWordObj.word.trim());
            typedChars = new Array(targetChars.length).fill('');
            hintIndices = computeHintIndices(targetChars, exType);
            cursorPos = 0;
            renderGhostSlots();
            setTimeout(() => focusHiddenInput(), 50);

            if (effectiveLvl <= 2 && !muteAudioExercisesForSession) {
                speakCurrentWord(1.0);
            }
        }

        function renderMcqExercise(exType, wordObj) {
            const grid = document.getElementById('mcqOptionsGrid');
            if (!grid) return;

            const isAudioChoice = exType === 'meaning_to_audio' || exType === 'context_to_audio';
            const isMeaningOption = exType === 'context_mcq' || exType === 'audio_to_meaning';
            const optCount = (exType === 'context_mcq' || exType === 'audio_to_meaning' || isAudioChoice) ? 3 : 4;
            const exMatch = exType === 'context_word_mcq' ? matchWordInExample(wordObj.example, wordObj.word) : null;
            const matchedForm = exMatch && exMatch.matchedText ? exMatch.matchedText : '';

            const distractors = buildDistractorWords(wordObj, optCount - 1, { mode: exType });
            const items = [
                { ...wordObj, __isCorrect: true },
                ...distractors.map(d => ({ ...d, __isCorrect: false }))
            ];

            // Pad with basic word bank if deck is small for word-based MCQs
            if (!isMeaningOption && items.length < optCount) {
                const used = new Set(items.map(x => String(x.word || '').trim().toLowerCase()));
                const targetLen = String(wordObj.word || '').trim().length;
                const sortedFallbacks = [...BASIC_ENGLISH_WORD_BANK].sort(
                    (a, b) => Math.abs(a.length - targetLen) - Math.abs(b.length - targetLen)
                );
                for (const bw of sortedFallbacks) {
                    if (items.length >= optCount) break;
                    if (!used.has(bw.toLowerCase())) {
                        used.add(bw.toLowerCase());
                        items.push({ word: bw, meaning: bw, pos: 'n', __isCorrect: false });
                    }
                }
            }

            const shuffled = shuffleArray(items);
            const correctIndex = shuffled.findIndex(x => Boolean(x.__isCorrect));

            currentMcqData = {
                exType,
                isAudioChoice,
                selectedIndex: -1,
                options: shuffled.map(x => {
                    const baseW = String(x.word || '').trim();
                    const displayWord = matchedForm
                        ? (x.__isCorrect ? matchedForm : inflectWordToMatchForm(baseW, matchedForm, wordObj.word))
                        : baseW;
                    return {
                        word: baseW,
                        label: isMeaningOption ? String(x.meaning || '').trim() : displayWord
                    };
                }),
                correctIndex
            };

            if (isAudioChoice) {
                grid.innerHTML = currentMcqData.options.map((opt, idx) => `
                    <button type="button" data-mcq-idx="${idx}" onclick="pickMcqOption(${idx})"
                        aria-label="Nghe và chọn đáp án ${idx + 1}"
                        class="audio-choice-btn min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 cursor-pointer w-full">
                        <span class="w-7 h-7 rounded-full bento-pill flex items-center justify-center text-xs font-extrabold shrink-0">${idx + 1}</span>
                        <span class="flex items-center justify-center gap-2 flex-1 min-w-0">
                            <svg class="ic ic-lg audio-choice-icon text-neutral-500 shrink-0" aria-hidden="true"><use href="#i-volume"/></svg>
                            <span class="audio-choice-label font-extrabold text-sm sm:text-base truncate">Phát âm</span>
                        </span>
                        <span class="w-7 shrink-0" aria-hidden="true"></span>
                    </button>
                `).join('');
            } else {
                grid.innerHTML = currentMcqData.options.map((opt, idx) => `
                    <button type="button" data-mcq-idx="${idx}" onclick="pickMcqOption(${idx})"
                        class="quiz-opt-btn min-h-[58px] px-4 py-3 text-left flex items-center gap-3 font-extrabold text-sm sm:text-base">
                        <span class="w-7 h-7 rounded-lg bento-pill flex items-center justify-center text-xs font-extrabold shrink-0">${idx + 1}</span>
                        <span class="truncate">${escapeHtml(opt.label)}</span>
                    </button>
                `).join('');
            }
        }

        function pickMcqOption(idx) {
            if (!isQuizActive || isAnswered || !MCQ_EXERCISE_TYPES.has(currentMode) || !currentMcqData) return;
            if (idx < 0 || idx >= currentMcqData.options.length) return;

            if (currentMcqData.isAudioChoice) {
                const picked = currentMcqData.options[idx];
                currentMcqData.selectedIndex = idx;
                speakText(picked.word, 1.0);
                document.querySelectorAll('#mcqOptionsGrid [data-mcq-idx]').forEach(el => {
                    el.classList.toggle('is-selected', Number(el.dataset.mcqIdx) === idx);
                });
                const checkBtn = document.getElementById('btnCheckAnswer');
                if (checkBtn) checkBtn.disabled = false;
                return;
            }

            const isCorrect = idx === currentMcqData.correctIndex;
            const picked = currentMcqData.options[idx];

            document.querySelectorAll('#mcqOptionsGrid [data-mcq-idx]').forEach(el => {
                const i = Number(el.dataset.mcqIdx);
                el.disabled = true;
                if (i === currentMcqData.correctIndex) el.classList.add('is-correct');
                else if (i === idx && !isCorrect) el.classList.add('is-wrong');
            });

            finalizeQuestion(isCorrect, isCorrect ? '' : picked.label);
        }

        function renderTileExercise(exType, wordObj, effectiveLvl) {
            const hintEl = document.getElementById('tileHintText');
            let chunks = [];
            let maxSlots = 0;
            let expectedAnswer = String(wordObj.word || '').trim();

            if (exType === 'word_bank') {
                const exMatch = matchWordInExample(wordObj.example, wordObj.word);
                const matchedForm = exMatch && exMatch.matchedText ? exMatch.matchedText : '';
                expectedAnswer = matchedForm || String(wordObj.word || '').trim();

                const rawDeckDist = buildDistractorWords(wordObj, 3, { mode: 'word_bank' });
                const used = new Set([expectedAnswer.toLowerCase(), String(wordObj.word || '').trim().toLowerCase()]);
                const distractors = [];

                for (const d of rawDeckDist) {
                    const baseW = String(d.word || '').trim();
                    if (!baseW) continue;
                    const displayW = matchedForm ? inflectWordToMatchForm(baseW, matchedForm, wordObj.word) : baseW;
                    const norm = displayW.toLowerCase();
                    if (!used.has(norm)) {
                        used.add(norm);
                        distractors.push(displayW);
                    }
                }

                const targetLen = String(wordObj.word || '').trim().length;
                const sortedFallbacks = [...BASIC_ENGLISH_WORD_BANK].sort(
                    (a, b) => Math.abs(a.length - targetLen) - Math.abs(b.length - targetLen)
                );
                for (const bw of sortedFallbacks) {
                    if (distractors.length >= 4) break;
                    const displayBw = matchedForm ? inflectWordToMatchForm(bw, matchedForm, wordObj.word) : bw;
                    const norm = displayBw.toLowerCase();
                    if (!used.has(norm)) {
                        used.add(norm);
                        distractors.push(displayBw);
                    }
                }

                chunks = shuffleArray([expectedAnswer, ...distractors]);
                maxSlots = 1;
                if (hintEl) {
                    hintEl.textContent = effectiveLvl <= 2
                        ? 'Chọn thẻ từ đúng điền vào chỗ trống trong câu'
                        : `Gợi ý nghĩa: ${wordObj.meaning} (${wordObj.pos})`;
                }
            } else if (exType === 'scramble_letters') {
                const rawChunks = buildScrambleChunks(wordObj.word);
                chunks = shuffleArray(rawChunks);
                if (rawChunks.length > 1 && chunks.join('') === rawChunks.join('')) {
                    chunks.reverse();
                }
                maxSlots = rawChunks.length;
                if (hintEl) hintEl.textContent = 'Nhấn vào các mảnh chữ để xếp thành từ đúng (Backspace để hoàn tác)';
            } else {
                const rawChunks = buildSentenceChunks(wordObj.example);
                chunks = shuffleArray(rawChunks);
                if (rawChunks.length > 1 && chunks.join(' ') === rawChunks.join(' ')) {
                    chunks.reverse();
                }
                maxSlots = rawChunks.length;
                if (hintEl) {
                    hintEl.textContent = effectiveLvl <= 4
                        ? `Từ mục tiêu: "${wordObj.word}" — ${wordObj.meaning}`
                        : 'Ghép các cụm từ theo đúng thứ tự câu hoàn chỉnh';
                }
            }

            currentTileData = {
                exType,
                maxSlots,
                expectedAnswer,
                bank: chunks.map((text, id) => ({ id, text })),
                placedIds: []
            };
            renderTileSlotsAndBank();
        }

        function renderTileSlotsAndBank() {
            const slotsEl = document.getElementById('tileAnswerSlots');
            const bankEl = document.getElementById('tileBankPool');
            if (!slotsEl || !bankEl || !currentTileData) return;

            const placedSet = new Set(currentTileData.placedIds);
            const bankMap = new Map(currentTileData.bank.map(item => [item.id, item]));

            if (currentTileData.placedIds.length === 0) {
                slotsEl.innerHTML = `<div class="tile-slot text-xs font-bold text-neutral-400 px-4">Chọn thẻ bên dưới để điền vào đây</div>`;
            } else {
                slotsEl.innerHTML = currentTileData.placedIds.map((id, slotIdx) => {
                    const item = bankMap.get(id);
                    return `
                        <button type="button" onclick="removeTileFromSlot(${slotIdx})" ${isAnswered ? 'disabled' : ''}
                            class="tile-chip is-placed">
                            ${escapeHtml(item ? item.text : '')}
                        </button>
                    `;
                }).join('');
            }

            bankEl.innerHTML = currentTileData.bank.map(item => {
                const isUsed = placedSet.has(item.id);
                return `
                    <button type="button" onclick="placeTileFromBank(${item.id})" ${isUsed || isAnswered ? 'disabled' : ''}
                        class="tile-chip ${isUsed ? 'is-used' : ''}">
                        ${escapeHtml(item.text)}
                    </button>
                `;
            }).join('');
        }

        function placeTileFromBank(tileId) {
            if (!isQuizActive || isAnswered || !currentTileData) return;
            if (currentTileData.placedIds.includes(tileId)) return;
            if (currentTileData.exType === 'word_bank' && currentTileData.placedIds.length >= 1) {
                currentTileData.placedIds = [tileId];
            } else {
                currentTileData.placedIds.push(tileId);
            }
            playSfx('key');
            renderTileSlotsAndBank();
        }

        function removeTileFromSlot(slotIdx) {
            if (!isQuizActive || isAnswered || !currentTileData) return;
            if (slotIdx < 0 || slotIdx >= currentTileData.placedIds.length) return;
            currentTileData.placedIds.splice(slotIdx, 1);
            playSfx('key');
            renderTileSlotsAndBank();
        }

        function removeLastPlacedTile() {
            if (!isQuizActive || isAnswered || !currentTileData) return;
            if (currentTileData.placedIds.length === 0) return;
            currentTileData.placedIds.pop();
            playSfx('key');
            renderTileSlotsAndBank();
        }

        function renderGhostSlots() {
            const box = document.getElementById('ghostInputBox');
            if (!box) return;

            box.innerHTML = targetChars.map((expectedChar, idx) => {
                const isSpace = expectedChar === ' ';
                const typed = typedChars[idx] || '';
                const isHinted = hintIndices.has(idx);
                const isActive = !isAnswered && idx === cursorPos;

                let statusClass = '';
                if (isAnswered) {
                    const matched = isSpace
                        ? typed === ' '
                        : stripVietnameseToAscii(typed).toLowerCase() === expectedChar.toLowerCase();
                    statusClass = matched ? 'is-correct' : 'is-wrong';
                } else {
                    if (isActive) statusClass = 'is-active';
                    else if (typed !== '') statusClass = 'is-filled';
                }

                let inner = '';
                if (isSpace) {
                    // Không hiện ký hiệu dấu cách, chỉ để khoảng trắng tự nhiên
                    inner = `<span class="opacity-0">&nbsp;</span>`;
                } else if (typed !== '') {
                    inner = `<span class="ghost-typed-char">${escapeHtml(typed)}</span>`;
                } else if (isHinted) {
                    inner = `<span class="ghost-hint-char">${escapeHtml(expectedChar)}</span>`;
                } else {
                    inner = `<span class="opacity-0">a</span>`;
                }

                return `<div onclick="setCursorPos(${idx})" class="ghost-slot ${isSpace ? 'is-space' : ''} ${statusClass}">${inner}</div>`;
            }).join('');
        }

        function setCursorPos(idx) {
            if (isAnswered) return;
            cursorPos = Math.max(0, Math.min(targetChars.length - 1, idx));
            renderGhostSlots();
            focusHiddenInput();
        }

        function isGhostTypingMode() {
            return GHOST_EXERCISE_TYPES.has(currentMode);
        }

        function focusHiddenInput() {
            const hidden = document.getElementById('hiddenGhostInput');
            if (hidden && isQuizActive && !isAnswered && isGhostTypingMode()) {
                hidden.focus({ preventScroll: true });
                document.getElementById('ghostInputBox')?.classList.add('is-focused');
            }
        }

        function handleGhostInput(rawVal) {
            if (!rawVal) return;
            let val = String(rawVal);
            // Strip trailing auto-space injected by mobile IME when expected char is NOT a space
            while (val.length > 1 && val.endsWith(' ')) {
                const landingPos = cursorPos + val.length - 1;
                if (landingPos >= targetChars.length || targetChars[landingPos] !== ' ') {
                    val = val.slice(0, -1);
                } else {
                    break;
                }
            }
            if (val === ' ' && cursorPos < targetChars.length && targetChars[cursorPos] !== ' ') {
                return;
            }
            for (const ch of val) {
                handleGhostCharInput(ch);
            }
        }

        function handleGhostCharInput(rawChar) {
            if (!isQuizActive || isAnswered || !isGhostTypingMode()) return;
            if (cursorPos >= targetChars.length) return;

            const expected = targetChars[cursorPos];

            // Nếu đang ở ô khoảng trắng -> yêu cầu bấm Space
            if (expected === ' ') {
                if (rawChar === ' ') {
                    typedChars[cursorPos] = ' ';
                    playSfx('key');
                    if (cursorPos < targetChars.length - 1) cursorPos++;
                    renderGhostSlots();
                } else {
                    // Nhắc nhẹ người dùng bấm Space
                    const box = document.getElementById('ghostInputBox');
                    box.classList.remove('animate-shake');
                    void box.offsetWidth;
                    box.classList.add('animate-shake');
                    playSfx('wrong');
                }
                return;
            }

            if (rawChar === ' ') return; // Bỏ qua space khi đang ở ô chữ cái

            let ch = rawChar;
            const ascii = stripVietnameseToAscii(ch);
            if (ascii !== ch) {
                document.getElementById('imeWarningHint').classList.remove('hidden');
                ch = ascii;
            }
            if (!/^[a-zA-Z0-9\-']$/.test(ch)) return;

            typedChars[cursorPos] = ch;
            playSfx('key');
            if (cursorPos < targetChars.length - 1) {
                cursorPos++;
            }
            renderGhostSlots();
        }

        function handleGhostBackspace() {
            if (!isQuizActive || isAnswered || !isGhostTypingMode()) return;
            if (typedChars[cursorPos] !== '') {
                typedChars[cursorPos] = '';
            } else if (cursorPos > 0) {
                cursorPos--;
                typedChars[cursorPos] = '';
            }
            playSfx('key');
            renderGhostSlots();
        }

        function revealOneMoreHint() {
            if (!isQuizActive || isAnswered || !isGhostTypingMode()) return;
            const candidates = [];
            for (let i = 0; i < targetChars.length; i++) {
                if (targetChars[i] !== ' ' && !hintIndices.has(i) && typedChars[i].toLowerCase() !== targetChars[i].toLowerCase()) {
                    candidates.push(i);
                }
            }
            if (candidates.length === 0) {
                showToast('Đã mở hết các chữ gợi ý rồi!', 'info');
                return;
            }
            const pick = candidates[0];
            hintIndices.add(pick);
            playSfx('click');
            renderGhostSlots();
            focusHiddenInput();
        }

        function checkCurrentAnswer() {
            if (!isQuizActive || isAnswered || !currentWordObj) return;

            if (MCQ_EXERCISE_TYPES.has(currentMode) && currentMcqData && currentMcqData.isAudioChoice) {
                const idx = currentMcqData.selectedIndex;
                if (idx < 0 || idx >= currentMcqData.options.length) {
                    showToast('Vui lòng chọn một phát âm trước khi kiểm tra.', 'warning');
                    return;
                }
                const isCorrect = idx === currentMcqData.correctIndex;
                const picked = currentMcqData.options[idx];
                document.querySelectorAll('#mcqOptionsGrid [data-mcq-idx]').forEach(el => {
                    const i = Number(el.dataset.mcqIdx);
                    el.disabled = true;
                    el.classList.remove('is-selected');
                    if (i === currentMcqData.correctIndex) el.classList.add('is-correct');
                    else if (i === idx && !isCorrect) el.classList.add('is-wrong');
                    const lbl = el.querySelector('.audio-choice-label');
                    if (lbl && currentMcqData.options[i]) {
                        lbl.textContent = currentMcqData.options[i].word;
                    }
                });
                finalizeQuestion(isCorrect, isCorrect ? '' : picked.word);
                return;
            }

            if (TILE_EXERCISE_TYPES.has(currentMode) && currentTileData) {
                if (currentTileData.placedIds.length === 0) {
                    showToast('Vui lòng ghép thẻ từ vào ô trả lời trước.', 'warning');
                    return;
                }
                const bankMap = new Map(currentTileData.bank.map(item => [item.id, item.text]));
                const placedTexts = currentTileData.placedIds.map(id => bankMap.get(id) || '');

                let isCorrect = false;
                let userAnswer = '';
                if (currentMode === 'word_bank') {
                    userAnswer = (placedTexts[0] || '').trim();
                    const expectedWord = String(currentTileData.expectedAnswer || currentWordObj.word || '').trim();
                    isCorrect = userAnswer.toLowerCase() === expectedWord.toLowerCase()
                        || userAnswer.toLowerCase() === currentWordObj.word.trim().toLowerCase();
                } else if (currentMode === 'scramble_letters') {
                    userAnswer = placedTexts.join('');
                    const expectedCompact = currentWordObj.word.trim().replace(/\s+/g, '').toLowerCase();
                    isCorrect = userAnswer.replace(/\s+/g, '').toLowerCase() === expectedCompact;
                    if (!isCorrect && currentWordObj.word.includes(' ')) {
                        userAnswer = placedTexts.join(' ');
                    }
                } else {
                    userAnswer = placedTexts.join(' ').trim();
                    const expectedSentence = String(currentWordObj.example || '').trim().replace(/\s+/g, ' ').toLowerCase();
                    isCorrect = userAnswer.replace(/\s+/g, ' ').toLowerCase() === expectedSentence;
                }

                renderTileSlotsAndBank();
                document.querySelectorAll('#tileAnswerSlots .tile-chip').forEach(chip => {
                    chip.disabled = true;
                    chip.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
                });
                finalizeQuestion(isCorrect, userAnswer);
                return;
            }

            let userAnswer = '';
            if (currentMode === 'dictation' || currentMode === 'listen') {
                userAnswer = (document.getElementById('dictationInput').value || '').trim();
                if (!userAnswer) {
                    showToast('Hãy gõ từ bạn nghe được trước khi kiểm tra!', 'warning');
                    return;
                }
            } else {
                userAnswer = typedChars.join('');
                if (userAnswer.replace(/\s/g, '').length === 0) {
                    showToast('Hãy gõ từ vựng vào ô trước nhé!', 'warning');
                    focusHiddenInput();
                    return;
                }
            }

            const expectedNorm = currentWordObj.word.trim().toLowerCase().replace(/\s+/g, ' ');
            const userNorm = stripVietnameseToAscii(userAnswer).trim().toLowerCase();
            const isCorrect = userNorm === expectedNorm;

            if (
                !isCorrect &&
                !currentQuestionTypoUsed &&
                expectedNorm.length >= 5 &&
                levenshteinDistance(userNorm, expectedNorm) === 1
            ) {
                currentQuestionTypoUsed = true;
                const typoBanner = document.getElementById('typoHintBanner');
                if (typoBanner) {
                    typoBanner.textContent = 'Gần đúng! Bạn bị lệch 1 ký tự chính tả — hãy kiểm tra và gõ lại.';
                    typoBanner.classList.remove('hidden');
                }
                playSfx('click');
                if (currentMode === 'dictation' || currentMode === 'listen') {
                    document.getElementById('dictationInput')?.focus();
                } else {
                    focusHiddenInput();
                }
                return;
            }

            finalizeQuestion(isCorrect, userAnswer);
        }

        function giveUpCurrentQuestion() {
            if (!isQuizActive || isAnswered || !currentWordObj) return;
            finalizeQuestion(false, '', true);
        }

        function buildChoiceOptions(target, pool, count = 4) {
            if (!target || !target.word) return null;
            const targetNorm = String(target.word).trim().toLowerCase();
            const targetMeaning = String(target.meaning || '').trim().toLowerCase();
            const seenWords = new Set([targetNorm]);
            const candidates = [];

            for (const item of (pool || [])) {
                if (!item || !item.word) continue;
                const wText = String(item.word).trim();
                const wNorm = wText.toLowerCase();
                if (!wText || seenWords.has(wNorm)) continue;
                const mNorm = String(item.meaning || '').trim().toLowerCase();
                if (targetMeaning && mNorm === targetMeaning) continue;
                seenWords.add(wNorm);
                candidates.push({
                    word: wText,
                    score: scoreDistractorCandidate(target, item, 'meaning_to_word_mcq')
                });
            }

            if (candidates.length < count - 1) return null;
            candidates.sort((a, b) => b.score - a.score);
            const distractors = candidates.slice(0, count - 1).map(c => c.word);
            const options = shuffleArray([String(target.word).trim(), ...distractors]);
            const correctIndex = options.findIndex(o => o.toLowerCase() === targetNorm);
            return { options, correctIndex };
        }

        function flipFlashcard() {
            if (!isQuizActive || currentMode !== 'flashcard') return;
            playSfx('click');
            flashcardFlipped = !flashcardFlipped;
            document.getElementById('fcFront').classList.toggle('hidden', flashcardFlipped);
            document.getElementById('fcBack').classList.toggle('hidden', !flashcardFlipped);
            if (flashcardFlipped && sfxEnabled && !muteAudioExercisesForSession && currentWordObj && currentWordObj.example) {
                speakText(currentWordObj.example, 0.95);
            }
        }

        function editCurrentFlashcardWord() {
            if (!currentWordObj) return;
            openEditWordModal(currentWordObj.id);
        }

        function gradeFlashcard(remembered) {
            if (!isQuizActive || isAnswered || currentMode !== 'flashcard') return;
            isAnswered = true;
            const isCorrect = Boolean(remembered);
            const isRetry = Boolean(currentQuestionItem && currentQuestionItem.isRetry);
            const itemStage = currentQuestionItem ? (currentQuestionItem.stage || null) : null;
            recordAnswer(isCorrect, isRetry, itemStage, !isCorrect);

            // Nếu bấm chưa nhớ ở Flashcard, chèn lại sau vài thẻ để ôn tiếp — không hiện banner đúng/sai
            if (!isCorrect && currentWordObj) {
                const wordId = currentWordObj.id;
                const usedRetries = retryTracker[wordId] || 0;
                if (usedRetries < 2) {
                    retryTracker[wordId] = usedRetries + 1;
                    const insertPos = Math.min(sessionQueue.length, currentIndex + 3);
                    sessionQueue.splice(insertPos, 0, {
                        wordObj: currentWordObj,
                        stage: itemStage,
                        isRetry: true,
                        retryTier: 1,
                        avoidType: null
                    });
                    updateQuizProgressUI();
                }
            }
            // Chuyển thẳng sang thẻ tiếp theo mượt mà, không hiện thông báo đúng/sai
            nextQuestion();
        }

        function pickChoice(index) {
            if (!isQuizActive || isAnswered || currentMode !== 'choice' || !currentChoiceData) return;
            const isCorrect = index === currentChoiceData.correctIndex;
            const pickedText = currentChoiceData.options[index] || '';
            document.querySelectorAll('#choiceOptionsGrid [data-choice-idx]').forEach(btn => {
                const idx = Number(btn.dataset.choiceIdx);
                btn.disabled = true;
                if (idx === currentChoiceData.correctIndex) btn.classList.add('is-correct');
                else if (idx === index && !isCorrect) btn.classList.add('is-wrong');
            });
            finalizeQuestion(isCorrect, isCorrect ? '' : pickedText);
        }

        function startMicroSprint(count = 5) {
            const prevSize = sessionSize;
            const sprintCount = Math.max(1, Math.min(15, Number(count) || 5));
            sessionSize = sprintCount;
            startQuizSession('smart');
            sessionSize = prevSize;
        }

        function continueToDailyGoal() {
            const goal = Math.max(1, Math.min(200, Number(dailyGoal) || 15));
            const learnedToday = getTodayLearnedCount();
            const remaining = Math.max(1, goal - learnedToday);
            startMicroSprint(Math.min(5, remaining));
        }

        function bumpDailyLog(isCorrect, wordId = null, stage = null) {
            const k = localDateKey();
            if (!dailyLog || typeof dailyLog !== 'object') dailyLog = {};
            const cur = dailyLog[k] || { reviewed: 0, correct: 0 };
            const nextRev = (Number(cur.reviewed) || 0) + 1;
            let nextCor = Number(cur.correct) || 0;
            if (isCorrect && stage !== 'learn_flashcard' && wordId) {
                const uniqueToday = recordLearnedWordToday(wordId);
                nextCor = Math.max(nextCor, uniqueToday);
            }
            nextCor = Math.min(nextRev, nextCor);
            dailyLog[k] = { reviewed: nextRev, correct: nextCor };

            const keys = Object.keys(dailyLog).sort().reverse();
            if (keys.length > 120) {
                const pruned = {};
                keys.slice(0, 120).forEach(dayKey => { pruned[dayKey] = dailyLog[dayKey]; });
                dailyLog = pruned;
            }
        }

        function recordAnswer(isCorrect, isRetry = false, stage = null, isForgot = false) {
            const oldMastery = Math.min(5, Math.max(0, Number(currentWordObj.mastery) || 0));
            let newMastery;
            if (stage === 'learn_flashcard') {
                newMastery = isCorrect ? Math.max(1, oldMastery) : oldMastery;
            } else if (stage === 'learn_level1' || stage === 'learn_step2') {
                newMastery = Math.max(1, oldMastery);
            } else {
                const safeOld = Math.max(1, oldMastery);
                if (isCorrect) {
                    newMastery = isRetry ? safeOld : Math.min(5, safeOld + 1);
                } else {
                    const dropSteps = (isForgot && safeOld >= 4) ? 2 : 1;
                    newMastery = Math.max(1, safeOld - dropSteps);
                }
            }

            if (isCorrect) {
                correctCount++;
                streakCount++;
                playSfx('correct');
            } else {
                streakCount = 0;
                if (!wrongWordsList.some(w => w.id === currentWordObj.id)) {
                    wrongWordsList.push(currentWordObj);
                }
                playSfx('wrong');
            }
            syncQuizFocusStreakUI();

            const deckWord = vocabDeck.find(w => w.id === currentWordObj.id);
            if (deckWord) {
                const now = Date.now();
                const prefs = getLearningPrefs();
                const useFsrs = prefs.srsEngine !== 'legacy'
                    && typeof window !== 'undefined'
                    && window.FsrsEngine
                    && typeof window.FsrsEngine.reviewCard === 'function';

                deckWord.reviewCount = (Number(deckWord.reviewCount) || 0) + 1;
                if (!isCorrect) {
                    deckWord.wrongCount = (Number(deckWord.wrongCount) || 0) + 1;
                }

                const isLearnIntroStage = (stage === 'learn_flashcard' || stage === 'learn_level1' || stage === 'learn_step2');

                if (useFsrs) {
                    const responseMs = questionStartedAt > 0 ? Math.max(0, now - questionStartedAt) : 0;
                    const rating = window.FsrsEngine.mapQuizOutcomeToRating({
                        isCorrect,
                        isForgot,
                        isRetry,
                        exerciseType: currentMode || '',
                        responseMs
                    });
                    // IMPORTANT: Call reviewCard BEFORE updating deckWord.lastReviewedAt so elapsedDays uses the previous review timestamp!
                    const result = window.FsrsEngine.reviewCard(deckWord, rating, now, prefs);
                    const nextFsrs = { ...result.fsrs };
                    let nextReviewAt = result.nextReviewAt;
                    let reasonLabel = result.reasonLabel;

                    if (isLearnIntroStage) {
                        deckWord.mastery = newMastery;
                        if (oldMastery === 0 && isCorrect) {
                            nextFsrs.state = window.FsrsEngine.STATE_LEARNING;
                            nextFsrs.stability = Math.min(nextFsrs.stability || 0.8, 0.9);
                            const oneDayMs = 24 * 60 * 60 * 1000;
                            nextReviewAt = window.FsrsEngine.applyEveningAnchor(now + oneDayMs, prefs);
                            const labelInt = typeof window.FsrsEngine.formatIntervalLabel === 'function'
                                ? window.FsrsEngine.formatIntervalLabel(oneDayMs, 1, prefs)
                                : '1 ngày';
                            reasonLabel = `FSRS · Cấp 1 · Ôn lại sau ${labelInt}`;
                        }
                    } else {
                        deckWord.mastery = newMastery;
                        if (typeof window.FsrsEngine.minStabilityForMastery === 'function') {
                            const targetFloor = window.FsrsEngine.minStabilityForMastery(newMastery);
                            if (isCorrect && !isRetry) {
                                nextFsrs.state = window.FsrsEngine.STATE_REVIEW;
                                if (nextFsrs.stability < targetFloor) {
                                    nextFsrs.stability = targetFloor;
                                    const adjDays = Math.max(1, window.FsrsEngine.nextIntervalDays(nextFsrs.stability, prefs.desiredRetention));
                                    const adjMs = adjDays * 24 * 60 * 60 * 1000;
                                    nextReviewAt = window.FsrsEngine.applyEveningAnchor(now + adjMs, prefs);
                                    const labelInt = typeof window.FsrsEngine.formatIntervalLabel === 'function'
                                        ? window.FsrsEngine.formatIntervalLabel(adjMs, adjDays, prefs)
                                        : `${adjDays} ngày`;
                                    reasonLabel = `FSRS · Ôn lại sau ${labelInt}`;
                                }
                            } else if (!isCorrect && nextFsrs.stability > targetFloor) {
                                nextFsrs.stability = targetFloor;
                            }
                        }
                    }

                    deckWord.fsrs = nextFsrs;
                    deckWord.nextReviewAt = nextReviewAt;
                    deckWord.lastReviewedAt = now;
                    newMastery = deckWord.mastery;
                    deckWord.masteryStreak = (isCorrect && newMastery === 5 && !isRetry)
                        ? Math.min(100, (Number(deckWord.masteryStreak) || 0) + 1)
                        : (newMastery < 5 ? 0 : Number(deckWord.masteryStreak) || 0);
                    const badgeEl = document.getElementById('quizSrsReasonBadge');
                    if (badgeEl) badgeEl.textContent = reasonLabel;
                } else {
                    deckWord.lastReviewedAt = now;
                    deckWord.mastery = newMastery;
                    if (isCorrect) {
                        if (newMastery === 5 && !isRetry) {
                            const nextStreak = Math.min(100, (Number(deckWord.masteryStreak) || 0) + 1);
                            deckWord.masteryStreak = nextStreak;
                            const stepIdx = Math.min(nextStreak - 1, LEVEL5_SRS_STEPS_MS.length - 1);
                            deckWord.nextReviewAt = now + LEVEL5_SRS_STEPS_MS[stepIdx];
                        } else {
                            if (newMastery < 5) deckWord.masteryStreak = 0;
                            deckWord.nextReviewAt = now + (SRS_INTERVALS_MS[newMastery] || SRS_INTERVALS_MS[1]);
                        }
                    } else {
                        deckWord.masteryStreak = 0;
                        deckWord.nextReviewAt = now + 5 * 60 * 1000;
                    }
                }
                if (currentWordObj && currentWordObj !== deckWord) {
                    currentWordObj.mastery = deckWord.mastery;
                    currentWordObj.lastReviewedAt = deckWord.lastReviewedAt;
                    currentWordObj.nextReviewAt = deckWord.nextReviewAt;
                    if (deckWord.fsrs) currentWordObj.fsrs = deckWord.fsrs;
                }
            }
            bumpDailyLog(Boolean(isCorrect), currentWordObj ? currentWordObj.id : null, stage);
            if (typeof window !== 'undefined' && window.FourStrands && typeof window.FourStrands.logMinutes === 'function') {
                window.FourStrands.logMinutes('language', 0.5);
            }
            saveDeckToStorage();
            refreshDashboardChart();
            return { oldMastery, newMastery };
        }

        function finalizeQuestion(isCorrect, userAnswer, isForgot = false) {
            isAnswered = true;
            document.getElementById('typoHintBanner')?.classList.add('hidden');
            const isRetry = Boolean(currentQuestionItem && currentQuestionItem.isRetry);
            const currentTier = (currentQuestionItem && currentQuestionItem.retryTier)
                ? Math.min(5, Math.max(1, Number(currentQuestionItem.retryTier)))
                : Math.min(5, Math.max(1, Number(currentWordObj.mastery) || 1));

            if (isGhostTypingMode()) {
                renderGhostSlots();
            } else if (currentMode === 'dictation' || currentMode === 'listen') {
                document.getElementById('dictationInput').disabled = true;
            } else if (TILE_EXERCISE_TYPES.has(currentMode)) {
                renderTileSlotsAndBank();
            }

            if (!isCorrect && (isGhostTypingMode() || currentMode === 'dictation' || currentMode === 'listen' || TILE_EXERCISE_TYPES.has(currentMode))) {
                const boxId = (currentMode === 'dictation' || currentMode === 'listen')
                    ? 'dictationInputWrap'
                    : (TILE_EXERCISE_TYPES.has(currentMode) ? 'tileExerciseWrap' : 'ghostInputBox');
                const box = document.getElementById(boxId);
                if (box) {
                    box.classList.remove('animate-shake');
                    void box.offsetWidth;
                    box.classList.add('animate-shake');
                }
            }

            const itemStage = currentQuestionItem ? (currentQuestionItem.stage || null) : null;
            const { oldMastery, newMastery } = recordAnswer(isCorrect, isRetry, itemStage, isForgot);

            // Adaptive Retry: khi trả lời sai hoặc bỏ qua, chèn lại tối đa 2 lần ở mức dễ hơn (hoặc lặp lại Flashcard nếu quên từ Cấp 0)
            if (!isCorrect && currentWordObj) {
                const wordId = currentWordObj.id;
                const usedRetries = retryTracker[wordId] || 0;
                if (usedRetries < 2) {
                    retryTracker[wordId] = usedRetries + 1;
                    const retryTier = Math.max(1, currentTier - 1);
                    const avoidType = currentMode;
                    let insertPos = Math.min(sessionQueue.length, currentIndex + 3);
                    if (insertPos === currentIndex + 1 && sessionQueue.length > currentIndex + 1) {
                        insertPos = Math.min(sessionQueue.length, currentIndex + 2);
                    }
                    const preservedStage = (itemStage === 'learn_flashcard' || itemStage === 'learn_level1' || itemStage === 'learn_step2')
                        ? itemStage
                        : null;
                    sessionQueue.splice(insertPos, 0, {
                        wordObj: currentWordObj,
                        stage: preservedStage,
                        isLearnStep2: Boolean(currentQuestionItem && currentQuestionItem.isLearnStep2),
                        isRetry: true,
                        retryTier,
                        avoidType
                    });
                    // Avoid showing the just-missed word immediately on the very next card when another card exists
                    const nextIdx = currentIndex + 1;
                    if (nextIdx < sessionQueue.length && sessionQueue[nextIdx]?.wordObj?.id === wordId) {
                        const swapIdx = sessionQueue.findIndex((it, idx) => idx > nextIdx && it?.wordObj?.id !== wordId);
                        if (swapIdx !== -1) {
                            const tmp = sessionQueue[nextIdx];
                            sessionQueue[nextIdx] = sessionQueue[swapIdx];
                            sessionQueue[swapIdx] = tmp;
                        }
                    }
                    updateQuizProgressUI();
                }
            }

            // Hiển thị Slide-up Feedback Drawer
            const drawer = document.getElementById('feedbackDrawer');
            drawer.classList.remove('bg-[#15803D]', 'bg-[#DC2626]');
            drawer.classList.add(isCorrect ? 'bg-[#15803D]' : 'bg-[#DC2626]');

            document.getElementById('fbStatusTitle').textContent = isCorrect
                ? (isRetry ? `Chính xác! (Giữ nguyên Cấp ${newMastery})` : `Chính xác! (Cấp ${oldMastery} → ${newMastery})`)
                : `Chưa đúng rồi! (Về Cấp ${newMastery})`;
            document.getElementById('fbWordTitle').textContent = `${currentWordObj.word} (${currentWordObj.pos})`;
            document.getElementById('fbPhonetic').textContent = currentWordObj.phonetic || '';
            const parsedFb = splitMeaningAndNotes(currentWordObj.meaning);
            document.getElementById('fbMeaning').textContent = parsedFb.notes.length > 0
                ? `${parsedFb.core} — ${parsedFb.notes[0]}`
                : parsedFb.core;
            document.getElementById('fbExample').textContent = currentWordObj.example || '';
            const fbExBtn = document.getElementById('btnTranslateFbEx');
            const fbExVi = document.getElementById('fbExampleVi');
            if (fbExBtn) fbExBtn.classList.toggle('hidden', !currentWordObj.example);
            if (fbExVi) { fbExVi.classList.add('hidden'); fbExVi.textContent = ''; fbExVi.dataset.src = ''; }

            const diffEl = document.getElementById('fbUserDiff');
            if (!isCorrect && userAnswer) {
                diffEl.textContent = `Bạn vừa chọn/gõ: "${userAnswer}"`;
                diffEl.classList.remove('hidden');
            } else {
                diffEl.classList.add('hidden');
            }

            const fbMasterBtn = document.getElementById('btnFeedbackMasterNow');
            if (fbMasterBtn) {
                fbMasterBtn.classList.toggle('hidden', newMastery >= 5);
            }

            drawer.classList.add('is-open');
            if (!muteAudioExercisesForSession) {
                speakCurrentWord(1.0);
            }
        }

        function masterCurrentWordNow() {
            if (!currentWordObj) return;
            const deckWord = vocabDeck.find(w => w.id === currentWordObj.id);
            const now = Date.now();
            if (deckWord) {
                deckWord.mastery = 5;
                deckWord.masteryStreak = Math.max(1, Number(deckWord.masteryStreak) || 0);
                deckWord.lastReviewedAt = now;
                deckWord.reviewCount = (Number(deckWord.reviewCount) || 0) + 1;
                deckWord.nextReviewAt = now + LEVEL5_SRS_STEPS_MS[0];
                if (typeof window !== 'undefined' && window.FsrsEngine && typeof window.FsrsEngine.normalizeFsrs === 'function') {
                    const prevFsrs = window.FsrsEngine.normalizeFsrs(deckWord);
                    const floor5 = typeof window.FsrsEngine.minStabilityForMastery === 'function'
                        ? window.FsrsEngine.minStabilityForMastery(5)
                        : 14.0;
                    deckWord.fsrs = {
                        ...prevFsrs,
                        state: window.FsrsEngine.STATE_REVIEW,
                        stability: Math.max(prevFsrs.stability || 0, floor5),
                        reps: Math.max(prevFsrs.reps || 0, 5),
                        step: 0
                    };
                }
            }
            currentWordObj.mastery = 5;
            if (!isAnswered) {
                correctCount++;
                streakCount++;
                syncQuizFocusStreakUI();
                bumpDailyLog(true, currentWordObj.id, null);
            }
            // Loại bỏ mọi lượt lặp lại sau này của từ này trong phiên hiện tại
            for (let i = sessionQueue.length - 1; i > currentIndex; i--) {
                const qItem = sessionQueue[i];
                const qWord = (qItem && qItem.wordObj) ? qItem.wordObj : qItem;
                if (qWord && qWord.id === currentWordObj.id) {
                    sessionQueue.splice(i, 1);
                }
            }
            wrongWordsList = wrongWordsList.filter(w => w.id !== currentWordObj.id);
            saveDeckToStorage();
            refreshDashboardChart();
            playSfx('correct');
            showToast(`Đã đánh dấu "${currentWordObj.word}" thuộc hẳn (→ Cấp 5)!`, 'success');
            nextQuestion();
        }

        function nextQuestion() {
            document.getElementById('feedbackDrawer').classList.remove('is-open');
            currentIndex++;
            loadQuestion();
        }

        function showSessionResult() {
            isQuizActive = false;
            isAnswered = false;
            clearInterruptedSession();
            setFocusMode(false, false);
            closeQuizShortcutPopover();
            document.getElementById('feedbackDrawer').classList.remove('is-open');
            playSfx('win');
            launchConfetti(38);

            document.getElementById('quizScreen').classList.add('hidden');
            document.getElementById('quizScreen').classList.remove('flex');
            const resScreen = document.getElementById('resultScreen');
            resScreen.classList.remove('hidden');
            resScreen.classList.add('flex');

            const total = sessionQueue.length;
            const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
            document.getElementById('resultSubText').textContent = `Hoàn thành ${total} từ với tỷ lệ chính xác ${pct}%. Lịch ôn tập đã được cập nhật.`;
            document.getElementById('resultCorrectNum').textContent = String(correctCount);
            document.getElementById('resultWrongNum').textContent = String(wrongWordsList.length);

            // Behavioral Nudge #2: Daily Goal Momentum + Clean Off-Ramp
            const todayKey = localDateKey();
            const learnedToday = getTodayLearnedCount(todayKey);
            const goal = Math.max(1, Math.min(200, Number(dailyGoal) || 15));
            const remaining = Math.max(0, goal - learnedToday);
            const goalPct = Math.min(100, Math.round((learnedToday / goal) * 100));
            const sInfo = getStreakInfo(dailyLog, todayKey);

            const rLabel = document.getElementById('resultDailyGoalLabel');
            const rStreak = document.getElementById('resultDayStreakPill');
            const rBar = document.getElementById('resultDailyGoalBar');
            const rCopy = document.getElementById('resultMomentumCopy');
            const rContinueBtn = document.getElementById('btnContinueToGoal');
            const rTomorrow = document.getElementById('resultTomorrowAnchor');
            const rTomorrowText = document.getElementById('resultTomorrowText');
            const rBackBtn = document.getElementById('btnResultBackDash');

            if (rLabel) rLabel.textContent = `Mục tiêu hôm nay: ${learnedToday} / ${goal} từ đã thuộc`;
            if (rStreak) rStreak.textContent = `🔥 ${sInfo.streak} ngày${sInfo.shieldUsed ? ' · 🛡️ Khiên' : ''}`;
            if (rBar) rBar.style.width = `${goalPct}%`;

            if (remaining > 0) {
                const nextSprint = Math.min(5, remaining);
                const estMin = Math.max(1, Math.ceil(nextSprint * 0.4));
                if (rCopy) rCopy.textContent = `Chỉ còn ${remaining} từ đã thuộc nữa là cán đích hôm nay (~${estMin} phút).`;
                if (rContinueBtn) {
                    rContinueBtn.textContent = `⚡ Làm nốt ${nextSprint} từ để cán đích`;
                    rContinueBtn.classList.remove('hidden');
                }
                if (rTomorrow) rTomorrow.classList.add('hidden');
                if (rBackBtn) rBackBtn.textContent = 'Nghỉ tại đây, mai học tiếp';
            } else {
                const slot = getHabitTimeSlot();
                if (rCopy) rCopy.textContent = 'Xuất sắc! Bạn đã hoàn thành mục tiêu từ đã thuộc hôm nay.';
                if (rContinueBtn) rContinueBtn.classList.add('hidden');
                if (rTomorrow && rTomorrowText) {
                    rTomorrowText.textContent = `Lượt học tiếp theo gợi ý: ${slot} ngày mai`;
                    rTomorrow.classList.remove('hidden');
                }
                if (rBackBtn) rBackBtn.textContent = 'Về trang Ôn tập';
            }

            const wrongBox = document.getElementById('wrongWordsSummary');
            const retryBtn = document.getElementById('btnRetryWrong');
            const retryLabel = document.getElementById('btnRetryWrongLabel');
            if (wrongWordsList.length > 0) {
                wrongBox.classList.remove('hidden');
                retryBtn.classList.remove('hidden');
                if (retryLabel) retryLabel.textContent = `Ôn lại các từ vừa sai (${wrongWordsList.length})`;
                document.getElementById('wrongWordsChips').innerHTML = wrongWordsList.map(w => `
                    <span class="px-3 py-1 rounded-full bg-white border border-rose-200 text-xs font-extrabold text-rose-700">
                        ${escapeHtml(w.word)} <span class="font-bold text-neutral-500">— ${escapeHtml(w.meaning)}</span>
                    </span>
                `).join('');
            } else {
                wrongBox.classList.add('hidden');
                retryBtn.classList.add('hidden');
            }
        }

        function retryWrongWords() {
            if (wrongWordsList.length === 0) return;
            playSfx('click');
            sessionQueue = shuffleArray(wrongWordsList).map(w => ({
                wordObj: w,
                isRetry: false,
                retryTier: null,
                avoidType: null
            }));
            retryTracker = {};
            muteAudioExercisesForSession = false;
            isLearnNewMode = false;
            updateMuteAudioButtonUI();
            currentIndex = 0;
            correctCount = 0;
            wrongWordsList = [];
            isQuizActive = true;

            document.getElementById('resultScreen').classList.add('hidden');
            document.getElementById('resultScreen').classList.remove('flex');
            document.getElementById('quizScreen').classList.remove('hidden');
            document.getElementById('quizScreen').classList.add('flex');
            setFocusMode(getFocusModePreference(), false);
            loadQuestion();
        }

        function clearInterruptedSession() {
            try {
                localStorage.removeItem(INTERRUPTED_SESSION_KEY);
            } catch (e) {}
        }

        function loadValidInterruptedSession() {
            try {
                const raw = localStorage.getItem(INTERRUPTED_SESSION_KEY);
                if (!raw) return null;
                const parsed = JSON.parse(raw);
                if (!parsed || typeof parsed !== 'object') {
                    clearInterruptedSession();
                    return null;
                }
                const savedAt = Number(parsed.savedAt) || 0;
                const ageMs = Date.now() - savedAt;
                const queue = Array.isArray(parsed.sessionQueue) ? parsed.sessionQueue : [];
                const idx = Number(parsed.currentIndex);
                if (
                    savedAt <= 0 ||
                    ageMs >= INTERRUPTED_SESSION_TTL_MS ||
                    queue.length === 0 ||
                    !Number.isFinite(idx) ||
                    idx < 0 ||
                    idx >= queue.length
                ) {
                    clearInterruptedSession();
                    return null;
                }
                return parsed;
            } catch (e) {
                clearInterruptedSession();
                return null;
            }
        }

        function requestExitQuiz() {
            if (isQuizActive && Array.isArray(sessionQueue) && sessionQueue.length > 0 && currentIndex < sessionQueue.length) {
                const modal = document.getElementById('exitQuizConfirmModal');
                if (!modal) {
                    exitQuiz();
                    return;
                }
                playSfx('click');
                const total = sessionQueue.length;
                const done = Math.max(0, Math.min(total, currentIndex));
                const remaining = Math.max(0, total - done);

                const progressEl = document.getElementById('exitConfirmProgressText');
                if (progressEl) {
                    progressEl.textContent = `Bạn đã hoàn thành ${done}/${total} câu, chỉ còn ${remaining} câu nữa.`;
                }
                const streakNoteEl = document.getElementById('exitConfirmStreakNote');
                if (streakNoteEl) {
                    streakNoteEl.textContent = streakCount > 0
                        ? `Bạn đang giữ chuỗi ${streakCount} câu đúng liên tiếp. Tiến độ phiên học sẽ được lưu tạm để bạn quay lại tiếp tục sau.`
                        : 'Tiến độ phiên học sẽ được lưu tạm trong 24 giờ để bạn có thể quay lại tiếp tục bất cứ lúc nào.';
                }
                modal.classList.remove('hidden');
                return;
            }
            exitQuiz();
        }

        function cancelExitQuiz() {
            playSfx('click');
            const modal = document.getElementById('exitQuizConfirmModal');
            if (modal) modal.classList.add('hidden');
            if (isQuizActive && !isAnswered) {
                if (isGhostTypingMode()) {
                    setTimeout(() => focusHiddenInput(), 30);
                } else if (currentMode === 'dictation' || currentMode === 'listen') {
                    setTimeout(() => document.getElementById('dictationInput')?.focus(), 30);
                }
            }
        }

        function confirmExitQuiz() {
            if (Array.isArray(sessionQueue) && sessionQueue.length > 0 && currentIndex < sessionQueue.length) {
                const snapshot = {
                    savedAt: Date.now(),
                    currentIndex,
                    sessionQueue,
                    sessionCorrect: correctCount,
                    wrongWordsInSession: wrongWordsList,
                    retryTracker,
                    muteAudioExercisesForSession,
                    isLearnNewMode,
                    sessionReviewMode
                };
                try {
                    localStorage.setItem(INTERRUPTED_SESSION_KEY, JSON.stringify(snapshot));
                } catch (e) {}
            }
            const modal = document.getElementById('exitQuizConfirmModal');
            if (modal) modal.classList.add('hidden');
            exitQuiz();
        }

        function renderResumeSessionBanner() {
            const banner = document.getElementById('resumeSessionBanner');
            if (!banner) return;
            const saved = loadValidInterruptedSession();
            if (!saved) {
                banner.classList.add('hidden');
                return;
            }
            const total = saved.sessionQueue.length;
            const done = Math.max(0, Math.min(total, Number(saved.currentIndex) || 0));
            const remaining = Math.max(0, total - done);
            const metaEl = document.getElementById('resumeSessionMeta');
            if (metaEl) {
                metaEl.textContent = `Đã làm ${done}/${total} câu · Còn ${remaining} câu chưa hoàn thành`;
            }
            banner.classList.remove('hidden');
        }

        function resumeInterruptedSession() {
            const saved = loadValidInterruptedSession();
            if (!saved) {
                renderResumeSessionBanner();
                return;
            }
            playSfx('click');
            const deckById = new Map((vocabDeck || []).map(w => [w.id, w]));
            const restoredQueue = saved.sessionQueue.map(item => {
                const rawWord = (item && item.wordObj) ? item.wordObj : item;
                const freshWord = (rawWord && deckById.get(rawWord.id)) || rawWord;
                return {
                    wordObj: freshWord,
                    stage: item?.stage || null,
                    isLearnStep2: Boolean(item?.isLearnStep2),
                    forcedType: item?.forcedType || null,
                    isRetry: Boolean(item?.isRetry),
                    retryTier: item?.retryTier ?? null,
                    avoidType: item?.avoidType || null
                };
            }).filter(item => item.wordObj && item.wordObj.word);

            if (restoredQueue.length === 0) {
                clearInterruptedSession();
                renderResumeSessionBanner();
                return;
            }

            sessionQueue = restoredQueue;
            sessionPool = [...vocabDeck];
            currentIndex = Math.max(0, Math.min(sessionQueue.length - 1, Number(saved.currentIndex) || 0));
            correctCount = Math.max(0, Number(saved.sessionCorrect) || 0);
            wrongWordsList = Array.isArray(saved.wrongWordsInSession)
                ? saved.wrongWordsInSession.map(w => (w && deckById.get(w.id)) || w).filter(Boolean)
                : [];
            retryTracker = (saved.retryTracker && typeof saved.retryTracker === 'object')
                ? { ...saved.retryTracker }
                : {};
            muteAudioExercisesForSession = Boolean(saved.muteAudioExercisesForSession);
            isLearnNewMode = Boolean(saved.isLearnNewMode);
            sessionReviewMode = saved.sessionReviewMode || (isLearnNewMode ? 'typing' : activeReviewMode);
            updateMuteAudioButtonUI();

            clearInterruptedSession();
            renderResumeSessionBanner();

            isQuizActive = true;
            isAnswered = false;

            activeTab = 'review';
            document.querySelectorAll('.tab-section').forEach(sec => sec.classList.add('hidden'));
            document.getElementById('tab-review')?.classList.remove('hidden');
            updateSubTabBars(isLearnNewMode ? 'learn' : 'review');
            document.getElementById('feedbackDrawer')?.classList.remove('is-open');
            document.getElementById('reviewDashboard')?.classList.add('hidden');
            document.getElementById('resultScreen')?.classList.add('hidden');
            document.getElementById('resultScreen')?.classList.remove('flex');
            const quizEl = document.getElementById('quizScreen');
            if (quizEl) {
                quizEl.classList.remove('hidden');
                quizEl.classList.add('flex');
            }
            setFocusMode(getFocusModePreference(), false);
            loadQuestion();
        }

        function dismissInterruptedSession() {
            playSfx('click');
            clearInterruptedSession();
            renderResumeSessionBanner();
        }

        window.addEventListener('beforeunload', (e) => {
            if (isQuizActive && Array.isArray(sessionQueue) && sessionQueue.length > 0 && currentIndex < sessionQueue.length) {
                e.preventDefault();
                e.returnValue = '';
            }
        });

        function exitQuiz() {
            playSfx('click');
            isQuizActive = false;
            isAnswered = false;
            setFocusMode(false, false);
            closeQuizShortcutPopover();
            document.getElementById('feedbackDrawer').classList.remove('is-open');
            backToDashboard();
        }

        function backToDashboard() {
            setFocusMode(false, false);
            closeQuizShortcutPopover();
            document.getElementById('feedbackDrawer').classList.remove('is-open');
            document.getElementById('quizScreen').classList.add('hidden');
            document.getElementById('quizScreen').classList.remove('flex');
            document.getElementById('resultScreen').classList.add('hidden');
            document.getElementById('resultScreen').classList.remove('flex');
            document.getElementById('reviewDashboard').classList.remove('hidden');
            const targetTab = isLearnNewMode ? 'learn' : 'review';
            isLearnNewMode = false;
            document.querySelectorAll('.tab-section').forEach(sec => sec.classList.add('hidden'));
            document.getElementById(`tab-${targetTab}`)?.classList.remove('hidden');
            activeTab = targetTab;
            updateSubTabBars(targetTab);
            if (targetTab === 'learn' && typeof refreshLearnNewTab === 'function') refreshLearnNewTab();
            refreshDashboardChart();
            renderResumeSessionBanner();
        }

        // Keyboard Listeners cho Quiz & Đóng Modal
        document.addEventListener('keydown', (e) => {
            if (isAnyModalOpen()) {
                if (e.key === 'Escape') {
                    closeAllModals();
                }
                return;
            }
            if (!isQuizActive) return;

            // Phím F: Bật/tắt chế độ tập trung (CHỈ khi focus KHÔNG nằm trong input/textarea và không đang gõ chữ)
            const activeEl = document.activeElement;
            const activeTag = (activeEl && activeEl.tagName || '').toLowerCase();
            const isEditableFocused = activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select' || Boolean(activeEl && (activeEl.isContentEditable || (activeEl.closest && activeEl.closest('[contenteditable]'))));
            if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditableFocused && (!isGhostTypingMode() || isAnswered)) {
                e.preventDefault();
                toggleFocusMode();
                return;
            }

            // Tab / Shift+Tab: phát âm lại
            if (e.key === 'Tab') {
                e.preventDefault();
                speakCurrentWord(e.shiftKey ? 0.7 : 1.0);
                return;
            }

            if (e.key === 'Enter') {
                e.preventDefault();
                if (isAnswered) nextQuestion();
                else if (currentMode === 'flashcard') flipFlashcard();
                else if (currentMcqData && currentMcqData.isAudioChoice) checkCurrentAnswer();
                else if (currentMode !== 'choice' && !MCQ_EXERCISE_TYPES.has(currentMode)) checkCurrentAnswer();
                return;
            }

            if (e.key === 'Escape' && !isAnswered) {
                e.preventDefault();
                if (currentMode === 'flashcard') gradeFlashcard(false);
                else if (currentMode !== 'choice' && !MCQ_EXERCISE_TYPES.has(currentMode)) giveUpCurrentQuestion();
                return;
            }

            if (currentMode === 'flashcard') {
                if (!isAnswered && !isEditableFocused) {
                    if (e.key === ' ' || e.code === 'Space') {
                        e.preventDefault();
                        flipFlashcard();
                    } else if (e.key === 'ArrowLeft' || e.key === '1') {
                        e.preventDefault();
                        gradeFlashcard(false);
                    } else if (e.key === 'ArrowRight' || e.key === '2') {
                        e.preventDefault();
                        gradeFlashcard(true);
                    }
                }
                return;
            }

            if (currentMode === 'choice') {
                if (!isAnswered && !isEditableFocused && ['1', '2', '3', '4'].includes(e.key)) {
                    e.preventDefault();
                    pickChoice(Number(e.key) - 1);
                }
                return;
            }

            if (MCQ_EXERCISE_TYPES.has(currentMode)) {
                if (!isAnswered && !isEditableFocused && ['1', '2', '3', '4'].includes(e.key)) {
                    const idx = Number(e.key) - 1;
                    if (currentMcqData && idx < currentMcqData.options.length) {
                        e.preventDefault();
                        pickMcqOption(idx);
                    }
                }
                return;
            }

            if (TILE_EXERCISE_TYPES.has(currentMode)) {
                if (!isAnswered && e.key === 'Backspace') {
                    e.preventDefault();
                    removeLastPlacedTile();
                }
                return;
            }

            if (currentMode === 'dictation' || currentMode === 'listen') return; // Mode nghe viết dùng input bình thường

            if (e.key === 'ArrowUp' && !isAnswered) {
                e.preventDefault();
                revealOneMoreHint();
                return;
            }
            if (e.key === 'ArrowLeft' && !isAnswered) {
                e.preventDefault();
                setCursorPos(cursorPos - 1);
                return;
            }
            if (e.key === 'ArrowRight' && !isAnswered) {
                e.preventDefault();
                setCursorPos(cursorPos + 1);
                return;
            }
            if (e.key === 'Backspace' && !isAnswered) {
                e.preventDefault();
                handleGhostBackspace();
                return;
            }

            if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 && !isAnswered) {
                e.preventDefault();
                handleGhostCharInput(e.key);
            }
        });

        // Hỗ trợ gõ trên bàn phím ảo điện thoại qua hiddenGhostInput
        document.getElementById('hiddenGhostInput').addEventListener('input', (e) => {
            const val = e.target.value;
            e.target.value = '';
            handleGhostInput(val);
        });

        // =========================================================================
        // 8. TAB CHỦ ĐỀ (TOPICS)
        // =========================================================================
        let starterDecksCache = null;

        async function loadStarterDecks() {
            if (Array.isArray(starterDecksCache)) return starterDecksCache;
            try {
                const res = await fetch('/static/starter_decks.json', { method: 'GET', cache: 'no-cache' });
                if (!res.ok) throw new Error('Không tải được thư viện bộ từ.');
                const data = await res.json();
                starterDecksCache = Array.isArray(data.decks) ? data.decks : [];
                return starterDecksCache;
            } catch (e) {
                return [];
            }
        }

        function mergeStarterDeck(deck, currentDeck) {
            const existing = new Set((currentDeck || []).map(w => String(w.word || '').trim().toLowerCase()).filter(Boolean));
            let nextId = (currentDeck || []).reduce((m, w) => Math.max(m, Number(w.id) || 0), 0) + 1;
            const added = [];
            let skipped = 0;

            for (const raw of (deck && Array.isArray(deck.words) ? deck.words : [])) {
                const word = String(raw.word || '').trim();
                if (!word) continue;
                const key = word.toLowerCase();
                if (existing.has(key)) {
                    skipped++;
                    continue;
                }
                existing.add(key);
                added.push(normalizeWordItem({
                    id: nextId++,
                    word,
                    pos: raw.pos || 'n',
                    phonetic: raw.phonetic || '',
                    meaning: raw.meaning || '',
                    example: raw.example || '',
                    topic: deck.title || 'Thư viện',
                    mastery: 0
                }));
            }
            return { added, skipped };
        }

        async function addStarterDeckToNotebook(deckId) {
            playSfx('click');
            const decks = await loadStarterDecks();
            const deck = decks.find(d => d.id === deckId);
            if (!deck) {
                showToast('Không tìm thấy bộ từ mẫu này.', 'error');
                return;
            }
            const { added, skipped } = mergeStarterDeck(deck, vocabDeck);
            if (added.length > 0) {
                vocabDeck = [...added, ...vocabDeck];
                saveDeckToStorage();
                refreshAllViews();
                renderStarterLibrary();
                playSfx('win');
                launchConfetti(18);
                showToast(`Đã thêm ${added.length} từ từ "${deck.title}"${skipped ? ` (bỏ qua ${skipped} từ đã có)` : ''}!`, 'success');
            } else {
                showToast(`Toàn bộ ${skipped} từ trong "${deck.title}" đều đã có trong sổ tay của bạn!`, 'info');
            }
        }

        async function renderStarterLibrary() {
            const container = document.getElementById('starterLibrary');
            if (!container) return;
            const decks = await loadStarterDecks();
            if (decks.length === 0) {
                container.innerHTML = `<div class="md:col-span-3 text-center py-6 text-xs font-bold text-neutral-400">Không tải được thư viện bộ từ mẫu.</div>`;
                return;
            }
            const existingSet = new Set(vocabDeck.map(w => String(w.word || '').trim().toLowerCase()));
            container.innerHTML = decks.map(deck => {
                const total = (deck.words || []).length;
                const already = (deck.words || []).filter(w => existingSet.has(String(w.word || '').trim().toLowerCase())).length;
                const allAdded = total > 0 && already === total;
                return `
                    <div class="bento-card p-5 flex flex-col justify-between gap-4">
                        <div class="space-y-2">
                            <div class="flex items-center justify-between gap-2">
                                <span class="px-2.5 py-0.5 rounded-full bento-pill text-[11px] font-extrabold text-[#4F46E5]">${escapeHtml(deck.level)}</span>
                                <span class="text-[11px] font-bold text-neutral-400">${total} từ</span>
                            </div>
                            <h4 class="text-base font-extrabold">${escapeHtml(deck.title)}</h4>
                            <p class="text-xs font-semibold text-neutral-500 leading-relaxed">${escapeHtml(deck.description)}</p>
                        </div>
                        <button type="button" data-deck-id="${escapeHtml(deck.id)}" onclick="addStarterDeckToNotebook(this.dataset.deckId)" ${allAdded ? 'disabled' : ''}
                            class="w-full py-2.5 px-4 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1.5 ${allAdded ? 'btn-ghost opacity-60' : 'btn-primary'}">
                            <svg class="ic" aria-hidden="true"><use href="#i-${allAdded ? 'check' : 'plus'}"/></svg>
                            <span>${allAdded ? 'Đã có đủ trong sổ tay' : `Thêm vào sổ tay (${total - already} từ mới)`}</span>
                        </button>
                    </div>
                `;
            }).join('');
        }

        function renderTopicsGrid() {
            const grid = document.getElementById('topicsGrid');
            if (!grid) return;
            const topics = getUniqueTopics();
            const icons = ['i-layers', 'i-bot', 'i-book-open', 'i-target', 'i-lightbulb', 'i-zap', 'i-star', 'i-sparkles'];

            grid.innerHTML = topics.map((topic, idx) => {
                const words = vocabDeck.filter(w => (w.topic || 'Chưa phân loại') === topic);
                const rec = getSmartRecommendation(words, SMART_SESSION_SIZE);
                const mastered = words.filter(w => (w.mastery || 1) >= 4).length;
                const pct = words.length ? Math.round((mastered / words.length) * 100) : 0;

                return `
                    <div class="mochi-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div class="flex items-center gap-4">
                            <div class="w-14 h-14 rounded-2xl bg-amber-50 border-2 border-amber-200 flex items-center justify-center text-3xl shrink-0">
                                <svg class="ic ic-lg" aria-hidden="true"><use href="#${icons[idx % icons.length]}"/></svg>
                            </div>
                            <div>
                                <div class="flex items-center gap-1.5">
                                    <div class="text-base sm:text-lg font-extrabold text-neutral-900">${escapeHtml(topic)}</div>
                                    <button type="button" data-topic="${escapeHtml(topic)}" onclick="event.stopPropagation(); renameTopicPrompt(this.dataset.topic)" title="Đổi tên chủ đề" aria-label="Đổi tên chủ đề ${escapeHtml(topic)}" class="w-7 h-7 rounded-full hover:bg-amber-100 text-neutral-400 hover:text-[#F59E0B] flex items-center justify-center transition-colors shrink-0">
                                        <svg class="ic" aria-hidden="true"><use href="#i-pencil"/></svg>
                                    </button>
                                </div>
                                <div class="flex flex-wrap items-center gap-2 mt-1 text-xs font-bold text-neutral-500">
                                    <span>${words.length} từ</span>
                                    <span>•</span>
                                    <span class="${rec.totalDue > 0 ? 'text-primary-token' : 'text-accent-token'}">
                                        ${rec.totalDue > 0 ? `${rec.totalDue} từ đến giờ vàng` : 'Đã ôn hết hạn'}
                                    </span>
                                </div>
                                <div class="w-44 h-2 bg-neutral-100 rounded-full overflow-hidden mt-2">
                                    <div class="h-full bg-[#16A34A] rounded-full" style="width: ${pct}%;"></div>
                                </div>
                            </div>
                        </div>
                        <button type="button" data-topic="${escapeHtml(topic)}" onclick="startQuizSession('smart', this.dataset.topic)" class="w-full sm:w-auto btn-primary px-5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold shrink-0">
                            Học ngay
                        </button>
                    </div>
                `;
            }).join('');
        }

        let pendingRenameOldTopic = '';

        function renameTopicPrompt(oldTopic) {
            const cleanOld = String(oldTopic || '').trim();
            if (!cleanOld) return;
            pendingRenameOldTopic = cleanOld;
            const modal = document.getElementById('renameTopicModal');
            const input = document.getElementById('renameTopicInput');
            if (!modal || !input) return;
            input.value = cleanOld;
            modal.classList.remove('hidden');
            playSfx('click');
            setTimeout(() => {
                input.focus();
                input.select();
            }, 30);
        }

        function submitRenameTopicModal(event) {
            if (event) event.preventDefault();
            const cleanOld = pendingRenameOldTopic;
            const input = document.getElementById('renameTopicInput');
            if (!cleanOld || !input) return;
            const newTopic = input.value.trim().slice(0, 120);
            if (!newTopic || newTopic === cleanOld) {
                closeModal('renameTopicModal');
                return;
            }

            let updatedCount = 0;
            vocabDeck.forEach(w => {
                if ((w.topic || 'Chưa phân loại').trim() === cleanOld) {
                    w.topic = newTopic;
                    updatedCount++;
                }
            });
            if (Array.isArray(writingHistory)) {
                writingHistory.forEach(h => {
                    if ((h.topic || '').trim() === cleanOld) h.topic = newTopic;
                });
            }
            closeModal('renameTopicModal');
            pendingRenameOldTopic = '';
            if (updatedCount > 0) {
                saveDeckToStorage();
                refreshAllViews();
                playSfx('correct');
                showToast(`Đã đổi tên chủ đề thành "${newTopic}" (${updatedCount} từ).`, 'success');
            }
        }

        // =========================================================================
        // 9. GỌI TRỢ LÝ AI QUA MÁY CHỦ (CÓ HẠN MỨC MIỄN PHÍ HẰNG NGÀY)
        // =========================================================================
        async function callGeminiStructured(userPrompt, systemPrompt, responseSchema, taskName = null) {
            const resolvedTask = taskName || (activeTab === 'writing' ? 'writing' : 'scan');
            let res;
            try {
                res = await fetch('/api/ai', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        task: resolvedTask,
                        payload: { userPrompt, systemPrompt, responseSchema }
                    })
                });
            } catch (netErr) {
                const msg = 'Hệ thống phân tích đang bận. Vui lòng thử lại sau ít phút.';
                showToast(msg, 'warning');
                throw new Error(msg);
            }

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                const msg = data.error || 'Hệ thống phân tích đang bận. Vui lòng thử lại sau ít phút.';
                if (res.status === 429) {
                    aiQuota.remaining = 0;
                    aiQuota.used = aiQuota.limit;
                    updateAiQuotaIndicator();
                }
                if (res.status === 429 || res.status === 503) {
                    showToast(msg, 'warning');
                }
                throw new Error(msg);
            }

            if (data.quota) {
                aiQuota = data.quota;
                updateAiQuotaIndicator();
            }
            return data.result;
        }

        // =========================================================================
        // 10. TAB QUÉT VĂN BẢN AI & KÉO CHUỘT PHẢI THÊM TỪ
        // =========================================================================
        async function runAiPassageScan() {
            const text = document.getElementById('scannerTextarea').value.trim();
            if (!text) {
                showToast('Hãy dán đoạn văn bản hoặc danh sách từ cần quét trước!', 'warning');
                return;
            }

            const depth = document.getElementById('scannerDepthSelect').value;
            const btn = document.getElementById('btnRunAiScan');
            const oldHtml = btn.innerHTML;
            btn.disabled = true;
            btn.textContent = 'Đang phân tích văn bản (10–15 giây)...';

            try {
                const schema = {
                    type: "OBJECT",
                    properties: {
                        words: {
                            type: "ARRAY",
                            items: {
                                type: "OBJECT",
                                properties: {
                                    word: { type: "STRING" },
                                    pos: { type: "STRING" },
                                    phonetic: { type: "STRING" },
                                    meaning: { type: "STRING" },
                                    example: { type: "STRING" }
                                },
                                required: ["word", "pos", "meaning", "example"]
                            }
                        }
                    },
                    required: ["words"]
                };

                const countInstruction = depth === 'deep'
                    ? 'Extract 18 to 35 high-value English vocabulary items, prioritizing collocations, phrasal verbs, idioms, academic B2-C2 words, and nuanced expressions (skip overly basic A1 words like the, is, good).'
                    : 'Extract 10 to 15 key English vocabulary words or phrases from the text.';

                const sysPrompt = `You are an expert English-Vietnamese vocabulary extractor. ${countInstruction} Return concise Vietnamese meanings, IPA phonetics, part of speech (n, v, adj, adv, phr.v, np), and a clean natural English example sentence using the word.`;
                const res = await callGeminiStructured(text, sysPrompt, schema);

                lastScannedExtracted = (res.words || []).filter(w => w.word && w.meaning);
                renderScannedPassage(text, lastScannedExtracted);
                renderScannedCards();
                document.getElementById('scannedPassageWrapper').classList.remove('hidden');
                playSfx('correct');
                showToast(`Đã trích xuất ${lastScannedExtracted.length} từ và cụm từ.`, 'success');
            } catch (err) {
                showToast(`Lỗi quét AI: ${err.message}`, 'error');
            } finally {
                btn.disabled = false;
                btn.innerHTML = oldHtml;
            }
        }

        function renderScannedPassage(rawText, extractedList) {
            const box = document.getElementById('scannedPassageBox');
            const aiSet = new Set(extractedList.map(w => w.word.toLowerCase()));
            const deckSet = new Set(vocabDeck.map(w => w.word.toLowerCase()));

            // Tách từng token từ & dấu câu để hỗ trợ giữ chuột phải kéo chọn mượt
            const tokens = rawText.split(/(\s+)/);
            let wordIdx = 0;
            box.innerHTML = tokens.map(tok => {
                if (/^\s+$/.test(tok)) return tok.replace(/\n/g, '<br>');
                const clean = tok.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '').toLowerCase();
                let cls = 'scan-token';
                if (clean && deckSet.has(clean)) cls += ' is-in-deck';
                else if (clean && aiSet.has(clean)) cls += ' is-ai-hit';
                const idx = wordIdx++;
                return `<span class="${cls}" data-tidx="${idx}" data-raw="${escapeHtml(tok)}">${escapeHtml(tok)}</span>`;
            }).join('');
        }

        function renderScannedCards() {
            const container = document.getElementById('scannedResultsList');
            const topic = document.getElementById('scannerTopicInput').value.trim() || 'Bài đọc mới';
            container.innerHTML = lastScannedExtracted.map((item, idx) => {
                const exists = vocabDeck.some(w => w.word.toLowerCase() === item.word.toLowerCase());
                return `
                    <div class="rounded-2xl bg-neutral-50 border-2 border-neutral-200 p-3.5 flex items-start justify-between gap-3">
                        <div class="min-w-0">
                            <div class="flex items-center gap-2 flex-wrap">
                                <span class="text-sm font-extrabold text-neutral-900">${escapeHtml(item.word)}</span>
                                <span class="text-[11px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">${escapeHtml(item.pos)}</span>
                                <button type="button" data-word="${escapeHtml(item.word)}" onclick="speakText(this.dataset.word)" aria-label="Nghe phát âm ${escapeHtml(item.word)}" class="text-sm hover:scale-110"><svg class="ic" aria-hidden="true"><use href="#i-volume"/></svg></button>
                            </div>
                            <div class="text-xs font-bold text-neutral-700 mt-1">${escapeHtml(item.meaning)}</div>
                            <div class="text-[11px] font-semibold text-neutral-500 italic mt-0.5">${escapeHtml(item.example || '')}</div>
                        </div>
                        <button type="button" onclick="addSingleScannedWord(${idx})" ${exists ? 'disabled' : ''}
                            class="shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold ${exists ? 'bg-emerald-100 text-emerald-700' : 'mochi-btn-green'}">
                            ${exists ? '<svg class="ic" aria-hidden="true"><use href="#i-check"/></svg> Đã có' : '+ Lưu'}
                        </button>
                    </div>
                `;
            }).join('');
        }

        function addWordToDeckIfNew(item) {
            const exists = vocabDeck.some(w => w.word.toLowerCase() === item.word.toLowerCase());
            if (exists) return false;
            const nextId = vocabDeck.reduce((m, w) => Math.max(m, Number(w.id) || 0), 0) + 1;
            vocabDeck.unshift(normalizeWordItem({
                id: nextId,
                word: item.word,
                pos: item.pos || 'n',
                phonetic: item.phonetic || '',
                meaning: item.meaning || '(chưa có nghĩa)',
                example: item.example || '',
                topic: item.topic || document.getElementById('scannerTopicInput')?.value.trim() || 'Bài đọc mới',
                mastery: 0
            }));
            saveDeckToStorage();
            refreshAllViews();
            return true;
        }

        function addSingleScannedWord(idx) {
            const item = lastScannedExtracted[idx];
            if (!item) return;
            if (addWordToDeckIfNew(item)) {
                playSfx('correct');
                renderScannedCards();
                showToast(`Đã thêm "${item.word}" vào sổ tay!`, 'success');
            }
        }

        function addAllScannedWords() {
            let added = 0;
            lastScannedExtracted.forEach(item => {
                if (addWordToDeckIfNew(item)) added++;
            });
            renderScannedCards();
            if (added > 0) {
                playSfx('win');
                launchConfetti(20);
                showToast(`Đã thêm ${added} từ mới vào sổ tay!`, 'success');
            } else {
                showToast('Tất cả các từ này đều đã có trong sổ tay!', 'info');
            }
        }

        const SAMPLE_ACADEMIC_PASSAGE = "The rapid proliferation of artificial intelligence is reshaping modern education by helping teachers tailor instruction to each learner's pace. Rather than replacing human mentors, adaptive platforms act as an indispensable tool to bridge the gap between theoretical knowledge and practical application. However, educators must still foster critical thinking and ethical awareness so students do not over-rely on automated answers. When institutions strike a balance between technological innovation and collaborative inquiry, learners develop resilient problem-solving skills that remain valuable throughout their careers.";

        function updateSampleButtonState() {
            const ta = document.getElementById('scannerTextarea');
            const btn = document.getElementById('btnPasteSamplePassage');
            if (!ta) return;
            const raw = ta.value || '';
            const trimmed = raw.trim();
            if (btn) btn.classList.toggle('opacity-55', trimmed.length > 0);
            const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
            const countEl = document.getElementById('scannerWordCharCount');
            const warnEl = document.getElementById('scannerLengthWarn');
            if (countEl) countEl.textContent = `${wordCount} từ · ${raw.length} ký tự`;
            if (warnEl) warnEl.classList.toggle('hidden', wordCount <= 450);
        }

        function pasteSamplePassage() {
            const ta = document.getElementById('scannerTextarea');
            const topicInput = document.getElementById('scannerTopicInput');
            if (!ta) return;
            playSfx('click');
            ta.value = SAMPLE_ACADEMIC_PASSAGE;
            if (topicInput && (!topicInput.value.trim() || topicInput.value.trim() === 'Bài đọc mới')) {
                topicInput.value = 'AI & Modern Education';
            }
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            ta.focus();
            showToast('Đã điền đoạn văn mẫu. Nhấn "Quét ngay" để trích xuất từ vựng.', 'info');
        }

        // Right-click drag selection + Left-click highlight selection trên đoạn văn đã quét
        const scannedBoxEl = document.getElementById('scannedPassageBox');
        scannedBoxEl.addEventListener('contextmenu', (e) => e.preventDefault());
        scannedBoxEl.addEventListener('mousedown', (e) => {
            if (e.button !== 2) return;
            const tok = e.target.closest('.scan-token');
            if (!tok) return;
            rightDragActive = true;
            rightDragStartIdx = Number(tok.dataset.tidx);
            rightDragEndIdx = rightDragStartIdx;
            highlightRightDragRange();
        });
        scannedBoxEl.addEventListener('mouseover', (e) => {
            if (!rightDragActive) return;
            const tok = e.target.closest('.scan-token');
            if (!tok) return;
            rightDragEndIdx = Number(tok.dataset.tidx);
            highlightRightDragRange();
        });
        let leftSelectionOpenedMenu = false;
        scannedBoxEl.addEventListener('mouseup', (e) => {
            if (e.button !== 0 || rightDragActive) return;
            const sel = window.getSelection ? window.getSelection() : null;
            if (!sel || sel.isCollapsed) return;
            const rawText = sel.toString().replace(/\s+/g, ' ').replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '').trim();
            if (rawText.length >= 2 && rawText.length <= 80 && /[a-zA-Z]/.test(rawText)) {
                leftSelectionOpenedMenu = true;
                openRightClickMenu(e.clientX, e.clientY, rawText);
                setTimeout(() => { leftSelectionOpenedMenu = false; }, 120);
            }
        });
        document.addEventListener('mouseup', (e) => {
            if (e.button === 2 && rightDragActive) {
                rightDragActive = false;
                const lo = Math.min(rightDragStartIdx, rightDragEndIdx);
                const hi = Math.max(rightDragStartIdx, rightDragEndIdx);
                const selected = [];
                scannedBoxEl.querySelectorAll('.scan-token').forEach(el => {
                    const i = Number(el.dataset.tidx);
                    if (i >= lo && i <= hi) selected.push(el.dataset.raw);
                });
                const phrase = selected.join(' ').replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '').trim();
                if (phrase) openRightClickMenu(e.clientX, e.clientY, phrase);
            }
        });
        document.addEventListener('click', (e) => {
            if (leftSelectionOpenedMenu) return;
            const menu = document.getElementById('rclickMenu');
            if (!menu.contains(e.target)) {
                menu.classList.add('hidden');
                scannedBoxEl.querySelectorAll('.is-rdrag').forEach(el => el.classList.remove('is-rdrag'));
            }
        });

        function highlightRightDragRange() {
            const lo = Math.min(rightDragStartIdx, rightDragEndIdx);
            const hi = Math.max(rightDragStartIdx, rightDragEndIdx);
            scannedBoxEl.querySelectorAll('.scan-token').forEach(el => {
                const i = Number(el.dataset.tidx);
                el.classList.toggle('is-rdrag', i >= lo && i <= hi);
            });
        }

        // Track mobile text selection inside scanned passage before button tap clears it
        let lastMobileSelectedPhrase = '';
        document.addEventListener('selectionchange', () => {
            const sel = window.getSelection ? window.getSelection() : null;
            if (!sel || sel.isCollapsed || !scannedBoxEl) return;
            const anchorNode = sel.anchorNode;
            if (!anchorNode || !scannedBoxEl.contains(anchorNode)) return;
            const phrase = sel.toString().replace(/\s+/g, ' ').replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '').trim();
            if (phrase.length >= 2 && phrase.length <= 80 && /[a-zA-Z]/.test(phrase)) {
                lastMobileSelectedPhrase = phrase;
            }
        });

        function saveCurrentSelectedPhrase() {
            const sel = window.getSelection ? window.getSelection() : null;
            let phrase = '';
            if (sel && !sel.isCollapsed && scannedBoxEl && sel.anchorNode && scannedBoxEl.contains(sel.anchorNode)) {
                phrase = sel.toString().replace(/\s+/g, ' ').replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '').trim();
            }
            if (!phrase) phrase = lastMobileSelectedPhrase || pendingRightClickPhrase || '';
            if (!phrase || phrase.length < 2 || !/[a-zA-Z]/.test(phrase)) {
                showToast('Hãy bôi đen một từ hoặc cụm từ trong đoạn văn trước!', 'warning');
                return;
            }
            lastMobileSelectedPhrase = '';
            pendingRightClickPhrase = phrase;
            confirmAddRightClickedPhrase();
        }

        function openRightClickMenu(x, y, phrase) {
            pendingRightClickPhrase = phrase;
            const menu = document.getElementById('rclickMenu');
            document.getElementById('rclickWordPreview').textContent = phrase;
            menu.style.left = Math.min(window.innerWidth - 240, x + 8) + 'px';
            menu.style.top = Math.min(window.innerHeight - 130, y + 8) + 'px';
            menu.classList.remove('hidden');
        }

        async function confirmAddRightClickedPhrase() {
            const phrase = pendingRightClickPhrase;
            document.getElementById('rclickMenu').classList.add('hidden');
            scannedBoxEl.querySelectorAll('.is-rdrag').forEach(el => el.classList.remove('is-rdrag'));
            if (!phrase) return;

            showToast(`Đang tra cứu nghĩa cho "${phrase}"...`, 'info');
            try {
                const schema = {
                    type: "OBJECT",
                    properties: {
                        word: { type: "STRING" },
                        pos: { type: "STRING" },
                        phonetic: { type: "STRING" },
                        meaning: { type: "STRING" },
                        example: { type: "STRING" }
                    },
                    required: ["word", "pos", "meaning", "example"]
                };
                const ctxText = document.getElementById('scannerTextarea').value.slice(0, 600);
                const res = await callGeminiStructured(
                    `Phrase: "${phrase}"\nContext: "${ctxText}"`,
                    "Provide accurate Vietnamese meaning in this context, IPA phonetic, part of speech, and a concise English example sentence.",
                    schema
                );
                if (addWordToDeckIfNew({ ...res, word: phrase })) {
                    playSfx('correct');
                    showToast(`Đã lưu "${phrase}" (${res.meaning})!`, 'success');
                } else {
                    showToast(`"${phrase}" đã có sẵn trong sổ tay!`, 'info');
                }
            } catch (err) {
                showToast(`Lỗi tra nghĩa AI: ${err.message}`, 'error');
            }
        }

        // =========================================================================
        // 11. TAB LUYỆN VIẾT & AI CHẤM LỖI NGỮ PHÁP / TỪ VỰNG
        // =========================================================================
        const WRITING_WORD_COUNTS = new Set([3, 5, 7, 10]);
        const WRITING_MAX_MANUAL_WORDS = 15;
        const WRITING_LENGTH_SPECS = {
            short: {
                label: 'Ngắn',
                prompt: '50–80 Vietnamese words (3–4 concise sentences)'
            },
            medium: {
                label: 'Trung bình',
                prompt: '90–140 Vietnamese words (5–6 coherent sentences)'
            },
            long: {
                label: 'Dài',
                prompt: '150–220 Vietnamese words (7–9 well-developed sentences)'
            }
        };
        const WRITING_DIFFICULTY_SPECS = {
            basic: {
                label: 'Cơ bản',
                cefr: 'A2–B1',
                prompt: 'CEFR A2–B1 level (simple, clear sentences in everyday communication contexts, easy to express in English)'
            },
            intermediate: {
                label: 'Trung cấp',
                cefr: 'B2',
                prompt: 'CEFR B2 level (natural compound sentences in study/workplace contexts with clear flow and coherence)'
            },
            advanced: {
                label: 'Học thuật / IELTS',
                cefr: 'C1 IELTS',
                prompt: 'CEFR C1 / IELTS Academic level (formal academic tone, sharp argumentation, complex sentence structures and advanced collocations)'
            }
        };

        function getWritingConfig() {
            const rawCount = Number(document.getElementById('writingWordCountSelect')?.value);
            const rawLen = String(document.getElementById('writingLengthSelect')?.value || '').trim();
            const rawDiff = String(document.getElementById('writingDifficultySelect')?.value || '').trim();
            return {
                wordCount: WRITING_WORD_COUNTS.has(rawCount) ? rawCount : 5,
                length: WRITING_LENGTH_SPECS[rawLen] ? rawLen : 'medium',
                difficulty: WRITING_DIFFICULTY_SPECS[rawDiff] ? rawDiff : 'intermediate'
            };
        }

        function restoreWritingConfig() {
            let saved = null;
            try {
                const raw = localStorage.getItem(WRITING_CONFIG_KEY);
                if (raw) saved = JSON.parse(raw);
            } catch (e) {}
            if (!saved || typeof saved !== 'object') return;

            const wcEl = document.getElementById('writingWordCountSelect');
            const lenEl = document.getElementById('writingLengthSelect');
            const diffEl = document.getElementById('writingDifficultySelect');
            const savedCount = Number(saved.wordCount);
            if (wcEl && WRITING_WORD_COUNTS.has(savedCount)) {
                wcEl.value = String(savedCount);
            }
            if (lenEl && WRITING_LENGTH_SPECS[saved.length]) {
                lenEl.value = saved.length;
            }
            if (diffEl && WRITING_DIFFICULTY_SPECS[saved.difficulty]) {
                diffEl.value = saved.difficulty;
            }
        }

        function onWritingConfigChange(repickWords = false) {
            const cfg = getWritingConfig();
            try {
                localStorage.setItem(WRITING_CONFIG_KEY, JSON.stringify(cfg));
            } catch (e) {}
            playSfx('click');
            if (repickWords) {
                pickWritingWords();
            }
        }

        function getWritingTopicPool() {
            const topicVal = document.getElementById('writingTopicSelect')?.value || 'ALL';
            return topicVal === 'ALL'
                ? [...vocabDeck]
                : vocabDeck.filter(w => (w.topic || 'Chưa phân loại') === topicVal);
        }

        function isWritingWordSelected(wordObj) {
            const targetKey = String(wordObj.word || '').trim().toLowerCase();
            return writingSelectedWords.some(w =>
                (w.id !== undefined && wordObj.id !== undefined && String(w.id) === String(wordObj.id)) ||
                String(w.word || '').trim().toLowerCase() === targetKey
            );
        }

        function getShortWritingMeaning(meaning) {
            let text = String(meaning || '').trim();
            if (!text) return '';
            text = text.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
            if (text.includes(';')) text = text.split(';')[0].trim();
            if (text.length > 38) text = text.slice(0, 36).trimEnd() + '…';
            return text;
        }

        let writingPickerLimit = 120;
        let lastWritingSearchQuery = '';

        function isTargetWordUsedInText(word, text) {
            const cleanWord = String(word || '').trim().toLowerCase();
            const cleanText = String(text || '').toLowerCase();
            if (!cleanWord || !cleanText) return false;
            const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            if (cleanWord.includes(' ')) {
                return new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`, 'i').test(cleanText);
            }
            if (cleanWord.length >= 4) {
                return new RegExp(`\\b${escaped}(s|es|ed|d|ing)?\\b`, 'i').test(cleanText);
            }
            return new RegExp(`\\b${escaped}\\b`, 'i').test(cleanText);
        }

        function updateWritingLiveFeedback() {
            const answerText = document.getElementById('writingUserAnswer')?.value || '';
            const trimmed = answerText.trim();
            const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
            const counterEl = document.getElementById('writingWordCounter');
            if (counterEl) counterEl.textContent = `${wordCount} từ`;

            let usedCount = 0;
            writingSelectedWords.forEach(w => {
                if (isTargetWordUsedInText(w.word, answerText)) usedCount++;
            });
            const usedEl = document.getElementById('writingUsedWordsCount');
            if (usedEl) {
                const total = writingSelectedWords.length;
                usedEl.textContent = `Đã dùng: ${usedCount}/${total} từ mục tiêu`;
                usedEl.className = (total > 0 && usedCount === total)
                    ? 'px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200';
            }
            renderWritingTargetChips(answerText);
        }

        function renderWritingTargetChips(answerTextOverride = null) {
            const chipsEl = document.getElementById('writingTargetChips');
            const countEl = document.getElementById('writingSelectedCount');
            if (countEl) countEl.textContent = String(writingSelectedWords.length);
            const answerText = answerTextOverride !== null
                ? answerTextOverride
                : (document.getElementById('writingUserAnswer')?.value || '');
            if (!chipsEl) return;
            if (writingSelectedWords.length === 0) {
                chipsEl.innerHTML = `<span class="text-xs font-semibold text-neutral-500">Chưa chọn từ nào — bấm "Chọn từ" hoặc "Đổi nhóm từ".</span>`;
                return;
            }
            chipsEl.innerHTML = writingSelectedWords.map((w, idx) => {
                const shortMeaning = getShortWritingMeaning(w.meaning);
                const used = isTargetWordUsedInText(w.word, answerText);
                const chipCls = used
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                    : 'bg-white border-amber-200 text-neutral-800';
                const meaningCls = used ? 'text-emerald-700' : 'text-amber-700';
                return `
                    <span title="${escapeHtml(w.meaning || '')}" class="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl border transition-colors ${chipCls}">
                        <span class="flex flex-col leading-tight text-left">
                            <span class="text-xs font-extrabold">${used ? '✓ ' : ''}${escapeHtml(w.word)}</span>
                            <span class="text-[10px] font-semibold ${meaningCls} truncate max-w-[150px]">${escapeHtml(shortMeaning)}</span>
                        </span>
                        <button type="button" data-remove-writing-idx="${idx}" aria-label="Bỏ từ ${escapeHtml(w.word)}" class="text-neutral-400 hover:text-rose-600 font-black leading-none px-0.5 text-sm">×</button>
                    </span>
                `;
            }).join('');
        }

        function loadMoreWritingPickerWords() {
            writingPickerLimit += 120;
            playSfx('click');
            renderWritingWordPicker();
        }

        function renderWritingWordPicker() {
            const panel = document.getElementById('writingWordPickerPanel');
            const listEl = document.getElementById('writingWordPickerList');
            const headingEl = document.getElementById('writingPickerHeading');
            if (!panel || !listEl || panel.classList.contains('hidden')) return;

            const topicVal = document.getElementById('writingTopicSelect')?.value || 'ALL';
            const pool = getWritingTopicPool();
            const q = String(document.getElementById('writingWordSearch')?.value || '').trim().toLowerCase();
            if (q !== lastWritingSearchQuery) {
                writingPickerLimit = 120;
                lastWritingSearchQuery = q;
            }
            const filtered = q
                ? pool.filter(w =>
                    String(w.word || '').toLowerCase().includes(q) ||
                    String(w.meaning || '').toLowerCase().includes(q)
                )
                : pool;

            if (headingEl) {
                const topicTitle = topicVal === 'ALL' ? 'Tất cả chủ đề' : topicVal;
                headingEl.textContent = `${topicTitle} · ${pool.length} từ`;
            }

            if (filtered.length === 0) {
                listEl.innerHTML = `<span class="text-xs font-semibold text-neutral-500">Không có từ nào phù hợp trong chủ đề này.</span>`;
                return;
            }

            const visibleItems = filtered.slice(0, writingPickerLimit);
            const remaining = filtered.length - visibleItems.length;
            const cardsHtml = visibleItems.map(w => {
                const selected = isWritingWordSelected(w);
                const shortMeaning = getShortWritingMeaning(w.meaning);
                const cls = selected
                    ? 'bg-[#FFF2CC] border-[#F59E0B] text-[#0F2926]'
                    : 'bg-white border-neutral-300 text-neutral-800 hover:border-[#F59E0B]';
                return `
                    <button type="button" title="${escapeHtml(w.meaning || '')}" data-pick-writing-id="${escapeHtml(String(w.id))}" class="flex flex-col items-start text-left px-3 py-1.5 rounded-xl border transition leading-tight ${cls}">
                        <span class="text-xs font-extrabold">${selected ? '✓ ' : ''}${escapeHtml(w.word)}</span>
                        <span class="text-[10px] font-semibold opacity-75 truncate max-w-[150px]">${escapeHtml(shortMeaning)}</span>
                    </button>
                `;
            }).join('');

            const moreBtnHtml = remaining > 0
                ? `<div class="w-full pt-1.5 flex justify-center"><button type="button" onclick="loadMoreWritingPickerWords()" class="px-4 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-extrabold transition-colors">Xem thêm (${remaining} từ còn lại)</button></div>`
                : '';

            listEl.innerHTML = cardsHtml + moreBtnHtml;
        }

        function toggleWritingWordPicker(forceOpen = null) {
            const panel = document.getElementById('writingWordPickerPanel');
            const btn = document.getElementById('btnToggleWritingPicker');
            if (!panel) return;
            const willOpen = forceOpen !== null ? Boolean(forceOpen) : panel.classList.contains('hidden');
            panel.classList.toggle('hidden', !willOpen);
            if (btn) btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
            if (willOpen) renderWritingWordPicker();
            playSfx('click');
        }

        function toggleWritingWordSelection(wordId) {
            const wordObj = vocabDeck.find(w => String(w.id) === String(wordId));
            if (!wordObj) return;
            const idx = writingSelectedWords.findIndex(w =>
                (w.id !== undefined && String(w.id) === String(wordObj.id)) ||
                String(w.word || '').trim().toLowerCase() === String(wordObj.word || '').trim().toLowerCase()
            );
            if (idx >= 0) {
                writingSelectedWords.splice(idx, 1);
            } else {
                if (writingSelectedWords.length >= WRITING_MAX_MANUAL_WORDS) {
                    showToast(`Chỉ nên chọn tối đa ${WRITING_MAX_MANUAL_WORDS} từ mỗi đoạn văn.`, 'warning');
                    return;
                }
                writingSelectedWords.push(wordObj);
            }
            playSfx('click');
            updateWritingLiveFeedback();
            renderWritingWordPicker();
        }

        function clearWritingSelectedWords() {
            writingSelectedWords = [];
            playSfx('click');
            updateWritingLiveFeedback();
            renderWritingWordPicker();
        }

        function onWritingTopicChange() {
            const searchEl = document.getElementById('writingWordSearch');
            if (searchEl) searchEl.value = '';
            writingPickerLimit = 120;
            lastWritingSearchQuery = '';
            if (writingSelectedWords.length === 0) {
                pickWritingWords();
            } else {
                renderWritingWordPicker();
            }
        }

        function pickWritingWords() {
            const pool = getWritingTopicPool();
            const config = getWritingConfig();
            const targetCount = Math.min(pool.length, config.wordCount);

            if (targetCount <= 0) {
                writingSelectedWords = [];
                updateWritingLiveFeedback();
                renderWritingWordPicker();
                return;
            }

            const rec = getSmartRecommendation(pool, targetCount);
            const picked = rec.selected.map(x => x.word).slice(0, targetCount);
            if (picked.length < targetCount) {
                const pickedIds = new Set(picked.map(w => w.id));
                const extras = shuffleArray(pool).filter(w => !pickedIds.has(w.id));
                for (const w of extras) {
                    if (picked.length >= targetCount) break;
                    picked.push(w);
                }
            }
            writingSelectedWords = picked.slice(0, targetCount);
            updateWritingLiveFeedback();
            renderWritingWordPicker();
        }

        document.addEventListener('click', (e) => {
            const removeBtn = e.target.closest('[data-remove-writing-idx]');
            if (removeBtn) {
                const idx = Number(removeBtn.getAttribute('data-remove-writing-idx'));
                if (!Number.isNaN(idx) && idx >= 0 && idx < writingSelectedWords.length) {
                    writingSelectedWords.splice(idx, 1);
                    playSfx('click');
                    updateWritingLiveFeedback();
                    renderWritingWordPicker();
                }
                return;
            }
            const pickBtn = e.target.closest('[data-pick-writing-id]');
            if (pickBtn) {
                const wordId = pickBtn.getAttribute('data-pick-writing-id');
                if (wordId) toggleWritingWordSelection(wordId);
            }
        });

        async function generateVietnamesePrompt() {
            if (writingSelectedWords.length === 0) pickWritingWords();
            if (writingSelectedWords.length === 0) {
                showToast('Chưa có từ vựng nào để tạo đề!', 'warning');
                return;
            }

            const config = getWritingConfig();
            const lengthSpec = WRITING_LENGTH_SPECS[config.length] || WRITING_LENGTH_SPECS.medium;
            const diffSpec = WRITING_DIFFICULTY_SPECS[config.difficulty] || WRITING_DIFFICULTY_SPECS.intermediate;

            const btn = document.getElementById('btnGenViPassage');
            const oldHtml = btn.innerHTML;
            btn.disabled = true;
            btn.textContent = 'Đang tạo đề...';

            try {
                const schema = {
                    type: "OBJECT",
                    properties: {
                        vietnameseParagraph: { type: "STRING" }
                    },
                    required: ["vietnameseParagraph"]
                };
                const wordList = writingSelectedWords.map(w => `- ${w.word} (${w.meaning})`).join('\n');
                const res = await callGeminiStructured(
                    `Create a natural, coherent Vietnamese paragraph that naturally requires using all of these English target words when translated to English.\n\nLength requirement: ${lengthSpec.prompt}.\nDifficulty & style requirement: ${diffSpec.prompt}.\n\nTarget English vocabulary (${writingSelectedWords.length} words):\n${wordList}`,
                    "You are a Vietnamese-English translation coach. Write only a smooth, natural Vietnamese paragraph matching the requested length and CEFR difficulty level (do not include any English words inside the Vietnamese paragraph).",
                    schema
                );

                document.getElementById('writingViText').textContent = res.vietnameseParagraph;
                const metaEl = document.getElementById('writingPromptMeta');
                if (metaEl) {
                    metaEl.textContent = `${lengthSpec.label} · ${diffSpec.label}`;
                    metaEl.classList.remove('hidden');
                }
                document.getElementById('writingPromptBox').classList.remove('hidden');
                document.getElementById('writingGradeResult').classList.add('hidden');
                playSfx('correct');
            } catch (err) {
                showToast(`Lỗi tạo đề: ${err.message}`, 'error');
            } finally {
                btn.disabled = false;
                btn.innerHTML = oldHtml;
            }
        }

        async function gradeUserWriting() {
            const viText = document.getElementById('writingViText').textContent.trim();
            const enText = document.getElementById('writingUserAnswer').value.trim();
            if (!viText) {
                showToast('Vui lòng tạo đề tiếng Việt trước khi chấm bài.', 'warning');
                return;
            }
            if (!enText) {
                showToast('Hãy viết bản dịch tiếng Anh của bạn trước khi chấm!', 'warning');
                return;
            }

            const btn = document.getElementById('btnGradeWriting');
            const oldHtml = btn.innerHTML;
            btn.disabled = true;
            btn.textContent = 'AI đang chấm chi tiết...';

            try {
                const schema = {
                    type: "OBJECT",
                    properties: {
                        score: { type: "INTEGER" },
                        summary: { type: "STRING" },
                        targetChecks: {
                            type: "ARRAY",
                            items: {
                                type: "OBJECT",
                                properties: {
                                    word: { type: "STRING" },
                                    usedCorrectly: { type: "BOOLEAN" },
                                    note: { type: "STRING" }
                                },
                                required: ["word", "usedCorrectly", "note"]
                            }
                        },
                        errors: {
                            type: "ARRAY",
                            items: {
                                type: "OBJECT",
                                properties: {
                                    category: { type: "STRING" },
                                    original: { type: "STRING" },
                                    suggestion: { type: "STRING" },
                                    explanationVi: { type: "STRING" }
                                },
                                required: ["category", "original", "suggestion", "explanationVi"]
                            }
                        },
                        modelTranslation: { type: "STRING" }
                    },
                    required: ["score", "summary", "targetChecks", "errors", "modelTranslation"]
                };

                const config = getWritingConfig();
                const diffSpec = WRITING_DIFFICULTY_SPECS[config.difficulty] || WRITING_DIFFICULTY_SPECS.intermediate;
                const targets = writingSelectedWords.map(w => w.word).join(', ');
                const prompt = `Target difficulty level: ${diffSpec.cefr} (${diffSpec.prompt})\n\nVietnamese source:\n${viText}\n\nTarget English vocabulary:\n${targets}\n\nStudent's English translation:\n${enText}`;
                const sys = `You are a supportive, sharp English/IELTS writing tutor. Evaluate the student's translation strictly against the ${diffSpec.cefr} target level from 0 to 100, check each target vocabulary word, point out grammar/vocabulary/phrasing errors clearly in Vietnamese, and provide a natural model English translation written at the ${diffSpec.cefr} level.`;
                const res = await callGeminiStructured(prompt, sys, schema);

                // Lưu vào lịch sử luyện viết
                const topicSelect = document.getElementById('writingTopicSelect');
                const topicLabel = topicSelect && topicSelect.value !== 'ALL' ? topicSelect.value : 'Tổng hợp';
                const newEntry = {
                    id: Date.now(),
                    createdAt: Date.now(),
                    topic: topicLabel,
                    targetWords: writingSelectedWords.map(w => ({
                        word: w.word,
                        meaning: w.meaning,
                        pos: w.pos || 'n'
                    })),
                    viText,
                    userAnswer: enText,
                    score: res.score,
                    summary: res.summary,
                    gradeResult: res
                };
                writingHistory.unshift(newEntry);
                if (writingHistory.length > 50) writingHistory = writingHistory.slice(0, 50);
                saveDeckToStorage();
                renderWritingHistory();

                renderWritingGrade(res, newEntry.id);
                playSfx(res.score >= 75 ? 'win' : 'correct');
                if (res.score >= 80) launchConfetti(26);
            } catch (err) {
                showToast(`Lỗi chấm bài: ${err.message}`, 'error');
            } finally {
                btn.disabled = false;
                btn.innerHTML = oldHtml;
            }
        }

        function renderWritingGrade(res, historyId = null) {
            const box = document.getElementById('writingGradeResult');
            const goodWords = (res.targetChecks || []).filter(t => t && t.usedCorrectly && t.word).map(t => String(t.word));
            lastGradedGoodWords = goodWords;
            const safeScore = Math.min(100, Math.max(0, Math.round(Number(res.score) || 0)));
            const safeHistId = Math.trunc(Number(historyId)) || 0;
            const scoreColor = safeScore >= 80 ? 'text-emerald-600' : (safeScore >= 60 ? 'text-amber-600' : 'text-rose-600');

            box.innerHTML = `
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4">
                    <div>
                        <div class="text-xs font-extrabold text-neutral-500 uppercase">Điểm bài dịch</div>
                        <div class="text-3xl font-extrabold ${scoreColor}">${safeScore}/100</div>
                    </div>
                    <p class="flex-1 text-xs sm:text-sm font-bold text-neutral-700">${escapeHtml(res.summary)}</p>
                    <div class="flex flex-wrap items-center gap-2">
                        ${safeHistId ? `
                            <button type="button" onclick="redoWritingHistory(${safeHistId})" class="mochi-btn-yellow px-4 py-2 rounded-full text-xs font-extrabold">
                                <svg class="ic" aria-hidden="true"><use href="#i-repeat"/></svg> Làm lại đề này
                            </button>
                        ` : ''}
                        ${goodWords.length > 0 ? `
                            <button type="button" onclick="boostWritingMastery()" class="mochi-btn-green px-4 py-2 rounded-full text-xs font-extrabold">
                                <svg class="ic" aria-hidden="true"><use href="#i-star"/></svg> +1 Cấp cho ${goodWords.length} từ dùng chuẩn
                            </button>
                        ` : ''}
                    </div>
                </div>

                <div>
                    <div class="text-xs font-extrabold text-neutral-700 uppercase mb-2">Chi tiết lỗi ngữ pháp & từ vựng (${(res.errors || []).length}):</div>
                    ${(res.errors || []).length === 0
                        ? `<div class="text-xs font-bold text-emerald-700 bg-emerald-50 p-3 rounded-2xl"><svg class="ic" aria-hidden="true"><use href="#i-trophy"/></svg> Không có lỗi đáng kể nào — bài viết rất tự nhiên!</div>`
                        : `<div class="space-y-2">
                            ${res.errors.map(e => `
                                <div class="bg-white rounded-2xl border border-neutral-200 p-3 text-xs">
                                    <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-extrabold text-[10px] uppercase">${escapeHtml(e.category)}</span>
                                    <div class="mt-1.5 font-bold">
                                        <span class="line-through text-rose-600">${escapeHtml(e.original)}</span>
                                        <span class="mx-1.5 text-neutral-400">→</span>
                                        <span class="text-emerald-700">${escapeHtml(e.suggestion)}</span>
                                    </div>
                                    <p class="text-neutral-600 font-semibold mt-1">${escapeHtml(e.explanationVi)}</p>
                                </div>
                            `).join('')}
                           </div>`
                    }
                </div>

                <div class="bg-emerald-50/80 border-2 border-emerald-200 rounded-2xl p-4">
                    <div class="text-xs font-extrabold text-emerald-800 uppercase mb-1"><svg class="ic" aria-hidden="true"><use href="#i-sparkles"/></svg> Bản dịch mẫu tự nhiên:</div>
                    <p class="text-sm font-bold text-neutral-800 leading-relaxed">${escapeHtml(res.modelTranslation)}</p>
                </div>
            `;
            box.classList.remove('hidden');
        }

        function formatHistoryTime(ts) {
            try {
                const d = new Date(ts);
                const pad = n => String(n).padStart(2, '0');
                return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} • ${pad(d.getHours())}:${pad(d.getMinutes())}`;
            } catch (e) {
                return '';
            }
        }

        function renderWritingHistory() {
            const listEl = document.getElementById('writingHistoryList');
            const countEl = document.getElementById('writingHistoryCount');
            if (countEl) countEl.textContent = `${writingHistory.length} bài`;
            if (!listEl) return;

            if (writingHistory.length === 0) {
                listEl.innerHTML = `
                    <div class="rounded-3xl bg-neutral-50 border-2 border-dashed border-neutral-200 p-6 text-center text-xs sm:text-sm font-bold text-neutral-400">
                        Chưa có bài viết nào được lưu. Hãy tạo đề và bấm "Chấm bài" để lưu lại lịch sử nhé!
                    </div>
                `;
                return;
            }

            listEl.innerHTML = writingHistory.map(item => {
                const safeId = Math.trunc(Number(item.id)) || 0;
                const safeScore = Math.min(100, Math.max(0, Math.round(Number(item.score) || 0)));
                const badgeCls = safeScore >= 80
                    ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                    : (safeScore >= 60 ? 'bg-amber-100 text-amber-800 border-amber-200' : 'bg-rose-100 text-rose-700 border-rose-200');
                const wordsHtml = (item.targetWords || []).slice(0, 6).map(w =>
                    `<span class="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-extrabold text-amber-800">${escapeHtml(w.word)}</span>`
                ).join('');

                return `
                    <div class="bento-card p-4 space-y-2.5">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex flex-wrap items-center gap-2">
                                <span class="px-2.5 py-1 rounded-full border text-xs font-extrabold ${badgeCls}">${safeScore}/100 điểm</span>
                                <span class="px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-600 text-[11px] font-extrabold">${escapeHtml(item.topic || 'Tổng hợp')}</span>
                                <span class="text-[11px] font-bold text-neutral-400">${formatHistoryTime(item.createdAt)}</span>
                            </div>
                            <div class="flex items-center gap-1.5">
                                <button type="button" onclick="redoWritingHistory(${safeId})" class="mochi-btn-yellow px-3.5 py-1.5 rounded-full text-xs font-extrabold">
                                    <svg class="ic" aria-hidden="true"><use href="#i-repeat"/></svg> Làm lại
                                </button>
                                <button type="button" onclick="viewWritingHistory(${safeId})" class="mochi-btn-white px-3 py-1.5 rounded-full text-xs font-extrabold">
                                    <svg class="ic" aria-hidden="true"><use href="#i-eye"/></svg> Xem bài
                                </button>
                                <button type="button" onclick="deleteWritingHistory(${safeId})" title="Xóa lịch sử bài này" aria-label="Xóa lịch sử bài này" class="w-8 h-8 rounded-full hover:bg-rose-50 text-neutral-400 hover:text-rose-600 flex items-center justify-center text-lg font-extrabold leading-none">
                                    ×
                                </button>
                            </div>
                        </div>

                        <p class="text-xs sm:text-sm font-bold text-neutral-800 line-clamp-2 leading-relaxed">
                            ${escapeHtml(item.viText)}
                        </p>

                        <div class="flex flex-wrap gap-1.5">${wordsHtml}</div>
                    </div>
                `;
            }).join('');
        }

        function redoWritingHistory(id) {
            const item = writingHistory.find(h => h.id === id);
            if (!item) return;
            playSfx('click');

            writingSelectedWords = (item.targetWords || []).map(w => ({ ...w }));
            renderWritingTargetChips();

            document.getElementById('writingViText').textContent = item.viText;
            document.getElementById('writingPromptBox').classList.remove('hidden');

            const textarea = document.getElementById('writingUserAnswer');
            textarea.value = '';
            document.getElementById('writingGradeResult').classList.add('hidden');

            document.getElementById('tab-writing').scrollIntoView({ behavior: 'smooth', block: 'start' });
            setTimeout(() => textarea.focus(), 250);
            showToast('Đã nạp lại đề bài. Bạn có thể viết bản dịch mới.', 'info');
        }

        function viewWritingHistory(id) {
            const item = writingHistory.find(h => h.id === id);
            if (!item) return;
            playSfx('click');

            writingSelectedWords = (item.targetWords || []).map(w => ({ ...w }));
            renderWritingTargetChips();

            document.getElementById('writingViText').textContent = item.viText;
            document.getElementById('writingPromptBox').classList.remove('hidden');
            document.getElementById('writingUserAnswer').value = item.userAnswer || '';

            if (item.gradeResult) {
                renderWritingGrade(item.gradeResult, item.id);
            }
            document.getElementById('writingGradeResult').scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        function deleteWritingHistory(id) {
            writingHistory = writingHistory.filter(h => h.id !== id);
            saveDeckToStorage();
            renderWritingHistory();
            playSfx('click');
            showToast('Đã xóa bài viết khỏi lịch sử.', 'info');
        }

        function boostWritingMastery(wordList = null) {
            const listToBoost = Array.isArray(wordList) ? wordList : lastGradedGoodWords;
            let count = 0;
            const now = Date.now();
            listToBoost.forEach(wStr => {
                const item = vocabDeck.find(w => w.word.toLowerCase() === String(wStr).toLowerCase());
                if (item) {
                    item.mastery = Math.min(5, (Number(item.mastery) || 1) + 1);
                    item.lastReviewedAt = now;
                    item.nextReviewAt = now + (SRS_INTERVALS_MS[item.mastery] || SRS_INTERVALS_MS[1]);
                    if (typeof window !== 'undefined' && window.FsrsEngine && typeof window.FsrsEngine.normalizeFsrs === 'function') {
                        const prevFsrs = window.FsrsEngine.normalizeFsrs(item);
                        const floorM = typeof window.FsrsEngine.minStabilityForMastery === 'function'
                            ? window.FsrsEngine.minStabilityForMastery(item.mastery)
                            : 3.0;
                        item.fsrs = {
                            ...prevFsrs,
                            state: window.FsrsEngine.STATE_REVIEW,
                            stability: Math.max(prevFsrs.stability || 0, floorM),
                            reps: (prevFsrs.reps || 0) + 1,
                            step: 0
                        };
                    }
                    count++;
                }
            });
            if (count > 0) {
                saveDeckToStorage();
                refreshAllViews();
                playSfx('win');
                showToast(`Đã tăng +1 cấp thông thạo cho ${count} từ!`, 'success');
            }
        }

        // =========================================================================
        // 12. TAB SỔ TAY (NOTEBOOK) & AI PHÂN LOẠI CHỦ ĐỀ
        // =========================================================================
        async function aiFillSingleWord() {
            const word = document.getElementById('newWordInput').value.trim();
            if (!word) {
                showToast('Vui lòng nhập từ tiếng Anh trước khi tự động điền.', 'warning');
                return;
            }
            const btn = document.getElementById('btnAiAutoFill');
            const oldHtml = btn.innerHTML;
            btn.disabled = true;
            btn.textContent = 'Đang tra...';
            try {
                const schema = {
                    type: "OBJECT",
                    properties: {
                        pos: { type: "STRING" },
                        phonetic: { type: "STRING" },
                        meaning: { type: "STRING" },
                        example: { type: "STRING" }
                    },
                    required: ["pos", "phonetic", "meaning", "example"]
                };
                const res = await callGeminiStructured(
                    `English word/phrase: "${word}"`,
                    "Return part of speech, IPA phonetic, concise Vietnamese meaning, and a natural English example sentence.",
                    schema
                );
                document.getElementById('newPosInput').value = res.pos || 'n';
                document.getElementById('newPhoneticInput').value = res.phonetic || '';
                document.getElementById('newMeaningInput').value = res.meaning || '';
                document.getElementById('newExampleInput').value = res.example || '';
                playSfx('correct');
            } catch (err) {
                showToast(`Lỗi AI điền từ: ${err.message}`, 'error');
            } finally {
                btn.disabled = false;
                btn.innerHTML = oldHtml;
            }
        }

        function addManualWord() {
            const word = document.getElementById('newWordInput').value.trim();
            const meaning = document.getElementById('newMeaningInput').value.trim();
            if (!word || !meaning) {
                showToast('Vui lòng nhập ít nhất Từ tiếng Anh và Nghĩa tiếng Việt!', 'warning');
                return;
            }
            const added = addWordToDeckIfNew({
                word,
                pos: document.getElementById('newPosInput').value.trim() || 'n',
                phonetic: document.getElementById('newPhoneticInput').value.trim(),
                meaning,
                example: document.getElementById('newExampleInput').value.trim(),
                topic: document.getElementById('newTopicInput').value.trim() || 'Sổ tay cá nhân'
            });
            if (added) {
                playSfx('correct');
                document.getElementById('newWordInput').value = '';
                document.getElementById('newPosInput').value = '';
                document.getElementById('newMeaningInput').value = '';
                document.getElementById('newPhoneticInput').value = '';
                document.getElementById('newExampleInput').value = '';
                showToast(`Đã lưu "${word}" vào sổ tay!`, 'success');
            } else {
                showToast(`Từ "${word}" đã có trong sổ tay rồi!`, 'info');
            }
        }

        function deleteWordById(id) {
            vocabDeck = vocabDeck.filter(w => w.id !== id);
            saveDeckToStorage();
            refreshAllViews();
            playSfx('click');
            showToast('Đã xóa từ khỏi sổ tay.', 'info');
        }

        function cycleWordMastery(id) {
            const item = vocabDeck.find(w => w.id === id);
            if (!item) return;
            playSfx('click');
            item.mastery = ((Math.max(0, Number(item.mastery) || 0) + 1) % 6);
            saveDeckToStorage();
            refreshAllViews();
            showToast(`Đã đổi "${item.word}" sang Cấp độ ${item.mastery}`, 'info');
        }

        async function aiCategorizeWords(mode = 'new') {
            if (vocabDeck.length === 0) {
                showToast('Sổ tay chưa có từ nào để phân loại!', 'warning');
                return;
            }

            const existingGoodTopics = Array.from(new Set(
                vocabDeck
                    .map(w => (w.topic || '').trim())
                    .filter(t => t && !GENERIC_TOPICS.has(t.toLowerCase()))
            ));

            const targetWords = mode === 'new'
                ? vocabDeck.filter(w => GENERIC_TOPICS.has((w.topic || '').trim().toLowerCase()))
                : [...vocabDeck];

            if (targetWords.length === 0) {
                showToast('Tất cả từ của bạn đều đã có chủ đề rồi! Hãy bấm "Phân loại lại tất cả" nếu muốn AI gom nhóm lại toàn bộ.', 'info');
                return;
            }

            const btn = document.getElementById(mode === 'new' ? 'aiCatNewBtn' : 'aiCatAllBtn');
            const oldHtml = btn ? btn.innerHTML : '';
            if (btn) {
                btn.disabled = true;
                btn.textContent = 'AI đang gom chủ đề...';
            }

            try {
                const schema = {
                    type: "OBJECT",
                    properties: {
                        assignments: {
                            type: "ARRAY",
                            items: {
                                type: "OBJECT",
                                properties: {
                                    id: { type: "INTEGER" },
                                    topic: { type: "STRING" }
                                },
                                required: ["id", "topic"]
                            }
                        }
                    },
                    required: ["assignments"]
                };

                const wordLines = targetWords.map(w => `id:${w.id} | ${w.word} (${w.pos}) - ${w.meaning}`).join('\n');
                const sysPrompt = "You are a vocabulary curriculum organizer for Vietnamese learners. Group English words into clean, cohesive, easy-to-remember thematic topics (concise Vietnamese or bilingual topic names like 'Công nghệ & AI', 'Kinh tế & Công việc', 'Tư duy & Ra quyết định', 'Giao tiếp & Xã hội', etc.). Reuse existing topics whenever a word fits well; create a new clear topic name if the word belongs to a new theme. Avoid overly fragmented 1-word topics unless truly unrelated.";
                const userPrompt = mode === 'new'
                    ? `Existing topics: ${existingGoodTopics.length ? existingGoodTopics.join(', ') : '(none yet)'}\n\nAssign each of these new words to the best matching existing topic OR create a clean new topic name if it does not fit any existing topic:\n${wordLines}`
                    : `Organize ALL of the following vocabulary words across all days into cohesive thematic topic groups (aim for clear, memorable topics with related words grouped together):\n${wordLines}`;

                const res = await callGeminiStructured(userPrompt, sysPrompt, schema);
                const map = new Map((res.assignments || []).map(a => [Number(a.id), String(a.topic || '').trim()]));

                let movedCount = 0;
                const newTopicsCreated = new Set();
                vocabDeck.forEach(w => {
                    const assigned = map.get(Number(w.id));
                    if (assigned && assigned !== w.topic) {
                        w.topic = assigned;
                        movedCount++;
                        if (!existingGoodTopics.includes(assigned)) {
                            newTopicsCreated.add(assigned);
                        }
                    }
                });

                saveDeckToStorage();
                refreshAllViews();
                playSfx('win');
                launchConfetti(22);

                const createdNote = newTopicsCreated.size > 0
                    ? ` (Tạo mới ${newTopicsCreated.size} nhóm: ${Array.from(newTopicsCreated).slice(0, 3).join(', ')})`
                    : '';
                showToast(`Đã sắp xếp ${movedCount} từ vào các chủ đề${createdNote}.`, 'success');
            } catch (err) {
                showToast(`Lỗi AI phân loại chủ đề: ${err.message}`, 'error');
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = oldHtml;
                }
            }
        }

        const NOTEBOOK_PAGE_SIZE = 50;
        let notebookCurrentPage = 1;
        let pendingDeleteTopicName = '';
        let notebookSelectedIds = new Set();
        let currentNotebookPageIds = [];

        function updateNotebookBulkBar() {
            const bar = document.getElementById('notebookBulkBar');
            const countEl = document.getElementById('notebookBulkCount');
            const selectAllChk = document.getElementById('notebookSelectAllChk');
            if (!bar) return;
            const count = notebookSelectedIds.size;
            bar.classList.toggle('hidden', count === 0);
            if (countEl) countEl.textContent = `Đã chọn ${count} từ`;
            if (selectAllChk) {
                selectAllChk.checked = currentNotebookPageIds.length > 0 && currentNotebookPageIds.every(id => notebookSelectedIds.has(id));
            }
        }

        function toggleNotebookWordSelect(id, checked) {
            const safeId = Math.trunc(Number(id)) || 0;
            if (!safeId) return;
            if (checked) notebookSelectedIds.add(safeId);
            else notebookSelectedIds.delete(safeId);
            updateNotebookBulkBar();
        }

        function toggleSelectAllNotebookPage(checked) {
            currentNotebookPageIds.forEach(id => {
                if (checked) notebookSelectedIds.add(id);
                else notebookSelectedIds.delete(id);
            });
            document.querySelectorAll('#deckListContainer .nb-row-chk').forEach(chk => {
                chk.checked = Boolean(checked);
            });
            updateNotebookBulkBar();
        }

        function clearNotebookSelection() {
            notebookSelectedIds.clear();
            document.querySelectorAll('#deckListContainer .nb-row-chk').forEach(chk => {
                chk.checked = false;
            });
            updateNotebookBulkBar();
        }

        function bulkHibernateSelectedWords() {
            if (notebookSelectedIds.size === 0) return;
            const now = Date.now();
            const oneYearMs = 365 * 86400000;
            let count = 0;
            vocabDeck.forEach(w => {
                if (notebookSelectedIds.has(Math.trunc(Number(w.id)) || 0)) {
                    w.mastery = 5;
                    w.lastReviewedAt = now;
                    w.nextReviewAt = now + oneYearMs;
                    count++;
                }
            });
            notebookSelectedIds.clear();
            if (count > 0) {
                saveDeckToStorage();
                refreshAllViews();
                playSfx('correct');
                showToast(`Đã đưa ${count} từ vào chế độ ngủ đông (tạm ẩn khỏi lịch ôn 1 năm).`, 'success');
            }
        }

        function bulkDeleteSelectedWords() {
            if (notebookSelectedIds.size === 0) return;
            const before = vocabDeck.length;
            vocabDeck = vocabDeck.filter(w => !notebookSelectedIds.has(Math.trunc(Number(w.id)) || 0));
            const removed = before - vocabDeck.length;
            notebookSelectedIds.clear();
            if (removed > 0) {
                saveDeckToStorage();
                refreshAllViews();
                playSfx('click');
                showToast(`Đã xóa ${removed} từ khỏi sổ tay.`, 'success');
            }
        }

        function toggleNotebookRowExpand(cardEl) {
            if (!cardEl) return;
            const detail = cardEl.querySelector('.nb-expand-detail');
            if (!detail) return;
            detail.classList.toggle('hidden');
            const caret = cardEl.querySelector('.nb-expand-caret');
            if (caret) caret.textContent = detail.classList.contains('hidden') ? '▸' : '▾';
        }

        let notebookStatusTab = 'active';

        function setNotebookStatusTab(tab) {
            notebookStatusTab = tab === 'dormant' ? 'dormant' : 'active';
            notebookCurrentPage = 1;
            const activeBtn = document.getElementById('nbTabActive');
            const dormantBtn = document.getElementById('nbTabDormant');
            if (activeBtn) {
                activeBtn.classList.toggle('is-active', notebookStatusTab === 'active');
                activeBtn.setAttribute('aria-selected', notebookStatusTab === 'active' ? 'true' : 'false');
            }
            if (dormantBtn) {
                dormantBtn.classList.toggle('is-active', notebookStatusTab === 'dormant');
                dormantBtn.setAttribute('aria-selected', notebookStatusTab === 'dormant' ? 'true' : 'false');
            }
            playSfx('click');
            renderDeckList();
        }

        function toggleWordDormant(id) {
            const target = vocabDeck.find(w => w.id === id);
            if (!target) return;
            target.dormant = !target.dormant;
            saveDeckToStorage();
            refreshAllViews();
            playSfx('click');
            showToast(target.dormant
                ? `Đã chuyển "${target.word}" sang Từ ngủ đông (tạm dừng nhắc ôn).`
                : `Đã đánh thức "${target.word}" quay lại danh sách Từ ôn tập!`, 'info');
        }

        function onNotebookFilterChange() {
            notebookCurrentPage = 1;
            renderDeckList();
        }

        function setNotebookPage(page) {
            notebookCurrentPage = Math.max(1, Number(page) || 1);
            playSfx('click');
            renderDeckList();
            const tabEl = document.getElementById('tab-notebook');
            if (tabEl) tabEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        function openDeleteTopicModal() {
            const topicFilter = document.getElementById('notebookTopicFilter')?.value || 'ALL';
            if (topicFilter === 'ALL') return;
            const count = vocabDeck.filter(w => (w.topic || 'Chưa phân loại') === topicFilter).length;
            if (count <= 0) return;
            pendingDeleteTopicName = topicFilter;
            const desc = document.getElementById('deleteTopicModalDesc');
            if (desc) {
                desc.textContent = `Bạn có chắc muốn xóa toàn bộ ${count} từ thuộc chủ đề "${topicFilter}" khỏi sổ tay không? Hành động này không thể hoàn tác.`;
            }
            document.getElementById('deleteTopicModal')?.classList.remove('hidden');
            playSfx('click');
        }

        function confirmDeleteSelectedTopic() {
            const topicName = pendingDeleteTopicName;
            if (!topicName) return;
            const before = vocabDeck.length;
            vocabDeck = vocabDeck.filter(w => (w.topic || 'Chưa phân loại') !== topicName);
            const removed = before - vocabDeck.length;
            pendingDeleteTopicName = '';
            closeModal('deleteTopicModal');
            if (removed > 0) {
                const topicSel = document.getElementById('notebookTopicFilter');
                if (topicSel) topicSel.value = 'ALL';
                notebookCurrentPage = 1;
                saveDeckToStorage();
                refreshAllViews();
                playSfx('correct');
                showToast(`Đã xóa chủ đề "${topicName}" (${removed} từ).`, 'success');
            }
        }

        function renderDeckList() {
            const container = document.getElementById('deckListContainer');
            const paginationEl = document.getElementById('notebookPagination');
            const deleteTopicBtn = document.getElementById('btnDeleteSelectedTopic');
            if (!container) return;

            const q = (document.getElementById('notebookSearchInput')?.value || '').trim().toLowerCase();
            const topicFilter = document.getElementById('notebookTopicFilter')?.value || 'ALL';
            const masteryFilter = document.getElementById('notebookMasteryFilter')?.value || 'ALL';

            if (deleteTopicBtn) {
                const showBulkDelete = topicFilter !== 'ALL' && vocabDeck.some(w => (w.topic || 'Chưa phân loại') === topicFilter);
                deleteTopicBtn.classList.toggle('hidden', !showBulkDelete);
            }

            const activeTotal = vocabDeck.filter(w => !w.dormant).length;
            const dormantTotal = vocabDeck.filter(w => Boolean(w.dormant)).length;
            const nbActiveEl = document.getElementById('nbActiveCount');
            const nbDormantEl = document.getElementById('nbDormantCount');
            if (nbActiveEl) nbActiveEl.textContent = String(activeTotal);
            if (nbDormantEl) nbDormantEl.textContent = String(dormantTotal);

            const filtered = vocabDeck.filter(w => {
                if (notebookStatusTab === 'dormant' && !w.dormant) return false;
                if (notebookStatusTab === 'active' && w.dormant) return false;
                if (topicFilter !== 'ALL' && (w.topic || 'Chưa phân loại') !== topicFilter) return false;
                const lvl = Math.min(5, Math.max(0, Number(w.mastery) || 0));
                if (masteryFilter === '0' && lvl !== 0) return false;
                if (masteryFilter === '1-5' && (lvl < 1 || lvl > 5)) return false;
                if (['1', '2', '3', '4', '5'].includes(masteryFilter) && lvl !== Number(masteryFilter)) return false;
                if (masteryFilter === 'leech' && (Number(w.wrongCount) || 0) < 2) return false;
                if (!q) return true;
                return (
                    w.word.toLowerCase().includes(q) ||
                    w.meaning.toLowerCase().includes(q) ||
                    (w.topic || '').toLowerCase().includes(q)
                );
            });

            if (filtered.length === 0) {
                currentNotebookPageIds = [];
                updateNotebookBulkBar();
                container.innerHTML = `<div class="text-center py-8 text-sm font-bold text-neutral-400">Không tìm thấy từ vựng nào phù hợp.</div>`;
                if (paginationEl) paginationEl.innerHTML = '';
                return;
            }

            // Prune deleted IDs from selection (only allocate Set when items are selected)
            if (notebookSelectedIds.size > 0) {
                const validIds = new Set(vocabDeck.map(w => Math.trunc(Number(w.id)) || 0));
                for (const id of Array.from(notebookSelectedIds)) {
                    if (!validIds.has(id)) notebookSelectedIds.delete(id);
                }
            }

            const totalPages = Math.max(1, Math.ceil(filtered.length / NOTEBOOK_PAGE_SIZE));
            notebookCurrentPage = Math.min(Math.max(1, notebookCurrentPage), totalPages);
            const startIdx = (notebookCurrentPage - 1) * NOTEBOOK_PAGE_SIZE;
            const pageItems = filtered.slice(startIdx, startIdx + NOTEBOOK_PAGE_SIZE);
            currentNotebookPageIds = pageItems.map(w => Math.trunc(Number(w.id)) || 0).filter(Boolean);

            const lvlBadgeColors = {
                0: 'bg-neutral-200 text-neutral-700',
                1: 'bg-rose-100 text-rose-700',
                2: 'bg-amber-100 text-amber-800',
                3: 'bg-sky-100 text-sky-700',
                4: 'bg-blue-100 text-blue-700',
                5: 'bg-indigo-100 text-indigo-800'
            };

            container.innerHTML = pageItems.map(w => {
                const safeId = Math.trunc(Number(w.id)) || 0;
                const lvl = Math.min(5, Math.max(0, Number(w.mastery) || 0));
                const srs = getWordSrsStatus(w);
                const isChecked = notebookSelectedIds.has(safeId);
                const hasDetail = Boolean(w.example);
                return `
                    <div onclick="toggleNotebookRowExpand(this)" class="rounded-2xl bg-white border-2 border-neutral-100 hover:border-amber-200 px-3 py-2.5 flex flex-col gap-1.5 transition-colors ${hasDetail ? 'cursor-pointer' : ''}">
                        <div class="flex items-start sm:items-center justify-between gap-2.5">
                            <div class="flex items-start gap-2.5 min-w-0 flex-1">
                                <input type="checkbox" ${isChecked ? 'checked' : ''} onclick="event.stopPropagation()" onchange="toggleNotebookWordSelect(${safeId}, this.checked)" aria-label="Chọn từ ${escapeHtml(w.word)}" class="nb-row-chk mt-1.5 w-4 h-4 accent-[#F59E0B] rounded shrink-0">
                                <button type="button" data-word="${escapeHtml(w.word)}" onclick="event.stopPropagation(); speakText(this.dataset.word)" aria-label="Nghe phát âm ${escapeHtml(w.word)}" class="mt-0.5 w-7 h-7 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 flex items-center justify-center text-xs shrink-0"><svg class="ic" aria-hidden="true"><use href="#i-volume"/></svg></button>
                                <div class="min-w-0 flex-1">
                                    <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-snug">
                                        <span class="text-sm font-extrabold text-neutral-900">${escapeHtml(w.word)}</span>
                                        <span class="text-[11px] font-bold text-neutral-400">(${escapeHtml(w.pos)})</span>
                                        ${w.phonetic ? `<span class="text-[11px] font-semibold text-neutral-400">${escapeHtml(w.phonetic)}</span>` : ''}
                                        <span class="px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600 text-[10px] font-extrabold">${escapeHtml(w.topic || 'Chưa phân loại')}</span>
                                    </div>
                                    <div class="text-xs font-bold text-neutral-700 truncate leading-snug mt-0.5">
                                        ${escapeHtml(w.meaning)}${hasDetail ? ' <span class="nb-expand-caret text-neutral-400 ml-1" aria-hidden="true">▸</span>' : ''}
                                    </div>
                                </div>
                            </div>
                            <div class="flex items-center gap-1 shrink-0" onclick="event.stopPropagation()">
                                <span class="hidden sm:inline-block px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-extrabold">${srs.reason}</span>
                                <button type="button" onclick="toggleWordDormant(${safeId})" title="${w.dormant ? 'Đánh thức từ để ôn lại' : 'Cho từ ngủ đông (tạm ẩn khỏi lịch ôn)'}" class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900">
                                    ${w.dormant ? 'Đánh thức' : 'Ngủ đông'}
                                </button>
                                <button type="button" onclick="cycleWordMastery(${safeId})" title="Bấm để đổi nhanh cấp độ" class="px-2 py-0.5 rounded-full text-[11px] font-extrabold ${lvlBadgeColors[lvl]} hover:opacity-80">
                                    Cấp ${lvl}
                                </button>
                                <button type="button" onclick="openEditWordModal(${safeId})" title="Sửa thông tin từ" aria-label="Sửa từ ${escapeHtml(w.word)}" class="w-8 h-8 rounded-full hover:bg-amber-50 text-neutral-500 hover:text-amber-700 flex items-center justify-center text-xs">
                                    <svg class="ic" aria-hidden="true"><use href="#i-pencil"/></svg>
                                </button>
                                <button type="button" onclick="deleteWordById(${safeId})" title="Xóa từ" aria-label="Xóa từ ${escapeHtml(w.word)}" class="w-8 h-8 rounded-full hover:bg-rose-50 text-neutral-400 hover:text-rose-600 flex items-center justify-center text-xs">
                                    <svg class="ic" aria-hidden="true"><use href="#i-trash"/></svg>
                                </button>
                            </div>
                        </div>
                        ${hasDetail ? `<div class="nb-expand-detail hidden pl-12 pr-2 pt-1.5 border-t border-neutral-100 space-y-1" onclick="event.stopPropagation()">
                            <div class="flex items-start justify-between gap-2">
                                <span class="text-[11px] font-semibold text-neutral-500 italic leading-relaxed">${escapeHtml(w.example)}</span>
                                <button type="button" data-ex="${escapeHtml(w.example)}" onclick="toggleNotebookExampleTranslate(this)" title="Dịch câu ví dụ sang tiếng Việt" aria-label="Dịch câu ví dụ sang tiếng Việt" class="shrink-0 w-6 h-6 rounded-full bg-amber-50 hover:bg-amber-100 border border-[#F2DFC1] text-amber-800 inline-flex items-center justify-center transition-colors">
                                    <svg class="ic" aria-hidden="true"><use href="#i-languages"/></svg>
                                </button>
                            </div>
                            <div class="nb-ex-vi hidden text-[11px] font-semibold text-amber-900 bg-amber-50/90 border border-[#F2DFC1] rounded-lg px-2.5 py-1"></div>
                        </div>` : ''}
                    </div>
                `;
            }).join('');
            updateNotebookBulkBar();

            if (paginationEl) {
                const endIdx = Math.min(filtered.length, startIdx + pageItems.length);
                const infoHtml = `<span class="text-xs font-bold text-neutral-500">Hiển thị ${startIdx + 1}–${endIdx} / ${filtered.length} từ (Trang ${notebookCurrentPage}/${totalPages})</span>`;
                if (totalPages > 1) {
                    paginationEl.innerHTML = `
                        ${infoHtml}
                        <div class="flex items-center gap-2">
                            <button type="button" onclick="setNotebookPage(${notebookCurrentPage - 1})" ${notebookCurrentPage <= 1 ? 'disabled' : ''} class="btn-ghost px-3.5 py-1.5 rounded-full text-xs font-extrabold">← Trước</button>
                            <button type="button" onclick="setNotebookPage(${notebookCurrentPage + 1})" ${notebookCurrentPage >= totalPages ? 'disabled' : ''} class="btn-ghost px-3.5 py-1.5 rounded-full text-xs font-extrabold">Sau →</button>
                        </div>
                    `;
                } else {
                    paginationEl.innerHTML = infoHtml;
                }
            }
        }

        function openEditWordModal(id) {
            const item = vocabDeck.find(w => w.id === id);
            if (!item) return;
            playSfx('click');
            editingWordId = item.id;
            document.getElementById('editWordText').value = item.word || '';
            document.getElementById('editWordPos').value = item.pos || 'n';
            document.getElementById('editWordPhonetic').value = item.phonetic || '';
            document.getElementById('editWordTopic').value = item.topic || 'Chưa phân loại';
            document.getElementById('editWordMeaning').value = item.meaning || '';
            document.getElementById('editWordExample').value = item.example || '';
            document.getElementById('editWordMastery').value = String(Math.min(5, Math.max(0, Number(item.mastery) || 0)));
            document.getElementById('editWordModal').classList.remove('hidden');
            setTimeout(() => document.getElementById('editWordText').focus(), 40);
        }

        function saveEditedWord(event) {
            if (event) event.preventDefault();
            const item = vocabDeck.find(w => w.id === editingWordId);
            if (!item) return;

            const newWord = document.getElementById('editWordText').value.trim();
            const newMeaning = document.getElementById('editWordMeaning').value.trim();
            if (!newWord || !newMeaning) {
                showToast('Vui lòng nhập đầy đủ Từ tiếng Anh và Nghĩa tiếng Việt!', 'warning');
                return;
            }

            const duplicate = vocabDeck.some(w => w.id !== editingWordId && w.word.toLowerCase() === newWord.toLowerCase());
            if (duplicate) {
                showToast(`Từ "${newWord}" đã tồn tại ở một mục khác trong sổ tay!`, 'warning');
                return;
            }

            item.word = newWord;
            item.pos = document.getElementById('editWordPos').value.trim() || 'n';
            item.phonetic = document.getElementById('editWordPhonetic').value.trim();
            item.topic = document.getElementById('editWordTopic').value.trim() || 'Chưa phân loại';
            item.meaning = newMeaning;
            item.example = document.getElementById('editWordExample').value.trim();
            item.mastery = Math.min(5, Math.max(0, Number(document.getElementById('editWordMastery').value) || 0));

            if (isQuizActive && currentWordObj && currentWordObj.id === item.id) {
                Object.assign(currentWordObj, item);
                const fcWord = document.getElementById('fcWord');
                const fcBackWord = document.getElementById('fcBackWord');
                const fcPos = document.getElementById('fcPos');
                const fcPhonetic = document.getElementById('fcPhonetic');
                const fcMeaning = document.getElementById('fcMeaning');
                const fcExample = document.getElementById('fcExample');
                if (fcWord) fcWord.textContent = item.word;
                if (fcBackWord) fcBackWord.textContent = item.word;
                if (fcPos) fcPos.textContent = item.pos || 'n';
                if (fcPhonetic) fcPhonetic.textContent = item.phonetic || '';
                if (fcMeaning) renderFlashcardMeaning(item.meaning);
                if (fcExample) fcExample.textContent = item.example || '';
            }

            saveDeckToStorage();
            refreshAllViews();
            closeModal('editWordModal');
            playSfx('correct');
            showToast(`Đã cập nhật từ "${newWord}"!`, 'success');
        }

        function renderLastBackupTimestamp() {
            const el = document.getElementById('lastBackupAtText');
            if (!el) return;
            let raw = '';
            try { raw = localStorage.getItem(LAST_BACKUP_AT_KEY) || ''; } catch (e) {}
            if (!raw) {
                el.textContent = 'Chưa sao lưu lần nào';
                return;
            }
            const dt = new Date(raw);
            if (Number.isNaN(dt.getTime())) {
                el.textContent = 'Chưa sao lưu lần nào';
                return;
            }
            const formatted = dt.toLocaleString('vi-VN', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit'
            });
            el.textContent = `Sao lưu gần nhất: ${formatted}`;
        }

        function exportDeckJson() {
            playSfx('click');
            const exportedAt = new Date().toISOString();
            const payload = {
                version: 2,
                exportedAt,
                streakCount,
                deck: vocabDeck,
                writingHistory
            };
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const dateStr = exportedAt.slice(0, 10);
            const a = document.createElement('a');
            a.href = url;
            a.download = `vocabdaily-backup-${dateStr}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            try { localStorage.setItem(LAST_BACKUP_AT_KEY, exportedAt); } catch (e) {}
            renderLastBackupTimestamp();
            showToast(`Đã tải xuống dữ liệu học tập (${vocabDeck.length} từ vựng)!`, 'success');
        }

        function triggerImportDeckFile(mode = 'merge') {
            playSfx('click');
            pendingImportMode = mode === 'replace' ? 'replace' : 'merge';
            const input = document.getElementById('importDeckFileInput');
            if (input) {
                input.value = '';
                input.click();
            }
        }

        function handleImportDeckFileChange(event) {
            const file = event.target.files && event.target.files[0];
            if (!file) return;
            if (file.size > 2 * 1024 * 1024) {
                showToast('File quá lớn (tối đa 2MB).', 'error');
                return;
            }
            const reader = new FileReader();
            reader.onload = () => {
                importDeckJsonData(String(reader.result || ''), pendingImportMode);
            };
            reader.onerror = () => {
                showToast('Không thể đọc file vừa chọn.', 'error');
            };
            reader.readAsText(file, 'utf-8');
        }

        function importDeckJsonData(rawJsonText, mode = 'merge') {
            let parsed;
            try {
                parsed = JSON.parse(rawJsonText);
            } catch (err) {
                showToast('Tệp dữ liệu không hợp lệ hoặc bị lỗi định dạng!', 'error');
                return false;
            }

            let incomingList = [];
            let incomingHistory = [];
            if (Array.isArray(parsed)) {
                incomingList = parsed;
            } else if (parsed && typeof parsed === 'object') {
                if (Array.isArray(parsed.deck)) {
                    incomingList = parsed.deck;
                    if (Array.isArray(parsed.writingHistory)) incomingHistory = parsed.writingHistory;
                } else if (parsed.vocabDaily && Array.isArray(parsed.vocabDaily.deck)) {
                    incomingList = parsed.vocabDaily.deck;
                    if (Array.isArray(parsed.vocabDaily.writingHistory)) incomingHistory = parsed.vocabDaily.writingHistory;
                }
            }

            const validWords = incomingList
                .filter(x => x && typeof x === 'object' && String(x.word || '').trim().length > 0)
                .map(normalizeWordItem);

            if (validWords.length === 0) {
                showToast('Không tìm thấy từ vựng hợp lệ nào trong file này!', 'warning');
                return false;
            }

            if (mode === 'replace') {
                const seen = new Set();
                const cleanDeck = [];
                validWords.forEach((w, idx) => {
                    const k = w.word.toLowerCase();
                    if (!seen.has(k)) {
                        seen.add(k);
                        w.id = idx + 1;
                        cleanDeck.push(w);
                    }
                });
                vocabDeck = cleanDeck;
                const validHist = incomingHistory.map(normalizeWritingEntry).filter(Boolean);
                if (validHist.length > 0) {
                    writingHistory = validHist.slice(0, 50);
                }
                saveDeckToStorage();
                refreshAllViews();
                playSfx('win');
                launchConfetti(22);
                showToast(`Đã thay thế sổ tay bằng ${vocabDeck.length} từ vựng từ file!`, 'success');
                return true;
            }

            // Chế độ gộp (merge): từ chưa có thì thêm mới, từ trùng thì giữ cấp độ cao hơn
            let addedCount = 0;
            let upgradedCount = 0;
            let maxId = vocabDeck.reduce((m, w) => Math.max(m, Number(w.id) || 0), 0);
            validWords.forEach(w => {
                const existing = vocabDeck.find(cur => cur.word.toLowerCase() === w.word.toLowerCase());
                if (!existing) {
                    maxId += 1;
                    w.id = maxId;
                    vocabDeck.push(w);
                    addedCount++;
                } else if (w.mastery > existing.mastery) {
                    existing.mastery = w.mastery;
                    existing.lastReviewedAt = Math.max(existing.lastReviewedAt || 0, w.lastReviewedAt || 0);
                    existing.nextReviewAt = Math.max(existing.nextReviewAt || 0, w.nextReviewAt || 0);
                    upgradedCount++;
                }
            });

            const validIncomingHist = incomingHistory.map(normalizeWritingEntry).filter(Boolean);
            if (validIncomingHist.length > 0) {
                const existingIds = new Set(writingHistory.map(h => h.id));
                validIncomingHist.forEach(h => {
                    if (!existingIds.has(h.id)) {
                        writingHistory.push(h);
                        existingIds.add(h.id);
                    }
                });
                writingHistory.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                writingHistory = writingHistory.slice(0, 50);
            }

            saveDeckToStorage();
            refreshAllViews();
            playSfx('win');
            showToast(`Đã gộp thêm ${addedCount} từ mới${upgradedCount ? ` (cập nhật cấp độ ${upgradedCount} từ)` : ''}!`, 'success');
            return true;
        }

        // =========================================================================
        // 13. KHỞI CHẠY ỨNG DỤNG
        // =========================================================================
        window.toggleLeftStatsDrawer = function (forceOpen) {
            const drawer = document.getElementById('leftStatsDrawer');
            const btn = document.getElementById('btnToggleLeftStats');
            if (!drawer) return;
            const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : drawer.classList.contains('hidden');
            drawer.classList.toggle('hidden', !shouldOpen);
            if (btn) btn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
        };

        window.enrollCourseWords = function (items, topicTag) {
            if (!Array.isArray(items) || !items.length) return 0;
            const existing = new Set(vocabDeck.map(w => String(w.word || '').trim().toLowerCase()));
            let nextId = vocabDeck.reduce((m, w) => Math.max(m, Number(w.id) || 0), 0) + 1;
            const now = Date.now();
            let added = 0;
            for (const item of items) {
                const key = String(item.w || '').trim().toLowerCase();
                if (!key || existing.has(key)) continue;
                existing.add(key);
                vocabDeck.unshift(normalizeWordItem({
                    id: nextId++,
                    word: item.w,
                    pos: item.p || 'n',
                    phonetic: item.ipa || '',
                    meaning: String(item.m || '').trim(),
                    collocation: String(item.pat || item.collocation || '').trim(),
                    semanticCluster: String(item.t || item.semanticCluster || '').trim(),
                    frequencyBand: item.frequencyBand || 'other',
                    example: item.ex || '',
                    exampleVi: String(item.exVi || item.exampleVi || '').trim(),
                    topic: topicTag || 'Khóa học IELTS',
                    mastery: 0,
                    masteryStreak: 0,
                    lastReviewedAt: 0,
                    nextReviewAt: 0,
                    wrongCount: 0,
                    reviewCount: 0,
                    dormant: false,
                    addedAt: now
                }));
                added++;
            }
            if (added > 0) {
                saveDeckToStorage();
                refreshAllViews();
            }
            return added;
        };

        function captureUtmAttribution() {
            try {
                const params = new URLSearchParams(window.location.search || '');
                const src = (params.get('utm_source') || params.get('ref') || '').trim();
                const med = (params.get('utm_medium') || '').trim();
                const cmp = (params.get('utm_campaign') || '').trim();
                if (!src && !med && !cmp) return;
                const key = 'vocabDaily_utm_v1';
                if (!localStorage.getItem(key)) {
                    localStorage.setItem(key, JSON.stringify({
                        source: src || 'direct',
                        medium: med,
                        campaign: cmp,
                        landingPath: window.location.pathname || '/',
                        capturedAt: new Date().toISOString()
                    }));
                }
            } catch (e) {}
        }

        window.addEventListener('DOMContentLoaded', async () => {
            captureUtmAttribution();
            initTheme();
            preferredAccent = getAccentPreference();
            renderAccentToggle();
            loadVoices();
            renderSfxIcon();
            renderLastBackupTimestamp();
            updateSampleButtonState();
            activeReviewMode = getReviewMode();
            renderReviewModeButtons();
            loadDeckFromStorage();
            refreshAllViews();
            restoreWritingConfig();
            pickWritingWords();
            updateWritingLiveFeedback();
            const initialHashTab = window.location.hash.replace(/^#/, '').trim().toLowerCase();
            if (VALID_HASH_TABS.has(initialHashTab) && initialHashTab !== 'review') {
                switchTab(initialHashTab, { skipHash: true, silent: true });
            }
            await initAppConfigAndSession();
            loadStudyArenaPortal(true);
            window.addEventListener('focus', () => {
                loadStudyArenaPortal(false);
            });
            try {
                const params = new URLSearchParams(window.location.search);
                if (params.get('auth') === 'login' && !currentUser) {
                    openAuthModal('login');
                }
            } catch (e) {}

            // Tự động cập nhật đồng hồ đếm ngược Thời Điểm Vàng mỗi 30 giây
            setInterval(() => {
                if (!isQuizActive && activeTab === 'review') {
                    refreshDashboardChart();
                }
            }, 30000);
        });

        window.addEventListener('load', () => {
            try {
                if ('serviceWorker' in navigator && typeof navigator.serviceWorker.register === 'function') {
                    navigator.serviceWorker.register('/static/sw.js', { scope: '/' }).catch(() => {});
                }
            } catch (e) {}
        });
