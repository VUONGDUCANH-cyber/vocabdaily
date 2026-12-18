import os
import re
import shutil
import subprocess
import unittest


class TestReviewEngineUIAndContract(unittest.TestCase):
    def setUp(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        with open(os.path.join(root, "vocab_quiz.html"), encoding="utf-8") as f:
            self.html = f.read()
        with open(os.path.join(root, "static", "app.js"), encoding="utf-8") as f:
            self.js = f.read()
        with open(os.path.join(root, "static", "app.css"), encoding="utf-8") as f:
            self.css = f.read()

    def test_dashboard_session_size_controls(self):
        self.assertIn('id="sessionSizeButtons"', self.html)
        for size in (5, 10, 15, 20, 30):
            self.assertIn(f'data-size="{size}"', self.html)
            self.assertIn(f'onclick="setSessionSize({size})"', self.html)
        self.assertRegex(
            self.html,
            r'<input[^>]*id="sessionSizeInput"[^>]*type="number"[^>]*min="1"[^>]*max="100"[^>]*value="12"[^>]*onchange="setSessionSize\(this\.value\)"'
            r'|<input[^>]*type="number"[^>]*id="sessionSizeInput"[^>]*min="1"[^>]*max="100"[^>]*value="12"[^>]*onchange="setSessionSize\(this\.value\)"',
        )

    def test_dashboard_mastery_bar_chart_and_preserved_ids(self):
        expected_colors = {
            1: "#EF4444",
            2: "#F59E0B",
            3: "#38BDF8",
            4: "#3B82F6",
            5: "#1E3A8A",
        }
        self.assertIn("h-48", self.html)
        for lvl, color in expected_colors.items():
            self.assertIn(f'id="barCount{lvl}"', self.html)
            self.assertIn(f'id="barFill{lvl}"', self.html)
            self.assertRegex(
                self.html,
                rf'id="barFill{lvl}"[^>]*bg-\[{re.escape(color)}\][^>]*style="height:\s*10px;"',
            )

        for preserved_id in (
            'id="smartCountdownBadge"',
            'id="dueSummaryText"',
            'id="dueCountText"',
            'id="smartPreviewChips"',
            'id="smartStartBtn"',
            'id="sideStreakNum"',
            'id="goalRing"',
            'id="weekChart"',
            "Ôn toàn bộ",
        ):
            self.assertIn(preserved_id, self.html)

    def test_quiz_screen_adaptive_containers_and_controls(self):
        for marker in (
            'id="quizModeLabel"',
            'id="quizMasteryBadge"',
            'id="quizSrsReasonBadge"',
            'id="quizRetryBadge"',
            "🔁 Học lại mức dễ hơn",
            'id="btnMuteAudioSession"',
            'onclick="muteAudioForCurrentSession()"',
            "Tạm thời không nghe được",
            'id="mcqOptionsWrap"',
            'id="mcqOptionsGrid"',
            'id="tileExerciseWrap"',
            'id="tileHintText"',
            'id="tileAnswerSlots"',
            'id="tileBankPool"',
            'id="btnGiveUp"',
            "Mình không nhớ từ này (Esc)",
        ):
            self.assertIn(marker, self.html, f"Missing UI marker in vocab_quiz.html: {marker}")

    def test_js_required_review_engine_symbols_exist(self):
        required_symbols = (
            "matchWordInExample",
            "buildDistractorWords",
            "pickExerciseTypeForLevel",
            "muteAudioForCurrentSession",
            "setSessionSize",
            "retryTracker",
            "STREAK_KEY",
            "SESSION_SIZE_KEY",
            "SRS_INTERVALS_MS",
            "AUDIO_EXERCISE_TYPES",
        )
        for sym in required_symbols:
            self.assertIn(sym, self.js, f"Missing symbol in static/app.js: {sym}")

    def test_js_audio_exercise_types_has_four_items(self):
        m = re.search(
            r"AUDIO_EXERCISE_TYPES\s*=\s*(?:new\s+Set\s*\(\s*)?\[([^\]]+)\]",
            self.js,
        )
        self.assertIsNotNone(m, "AUDIO_EXERCISE_TYPES array/Set definition not found in static/app.js")
        items = re.findall(r"['\"]([a-zA-Z0-9_:-]+)['\"]", m.group(1))
        self.assertEqual(len(items), 4, f"Expected 4 audio exercise types, found {len(items)}: {items}")

    def test_js_fifteen_exercise_types_exist(self):
        # Match an exercise type registry/map or level-to-types mapping in static/app.js
        m = re.search(
            r"(?:const|let|var)\s+(?:EXERCISE_LABELS|EXERCISE_TYPES|EXERCISE_META|EXERCISE_CONFIG|REVIEW_EXERCISES)\s*=\s*\{([\s\S]*?)\n\s*\};",
            self.js,
        )
        if m:
            keys = re.findall(r"^\s*['\"]?([a-zA-Z0-9_:-]+)['\"]?\s*:", m.group(1), re.MULTILINE)
            expected_original_15 = {
                "context_mcq",
                "meaning_to_word_mcq",
                "context_word_mcq",
                "word_bank",
                "scramble_letters",
                "sentence_order",
                "meaning_ghost_easy",
                "meaning_ghost_hard",
                "context_ghost",
                "meaning_blank",
                "context_blank",
                "audio_to_meaning",
                "meaning_to_audio",
                "context_to_audio",
                "dictation",
            }
            self.assertTrue(
                expected_original_15.issubset(set(keys)),
                f"Missing original exercise keys: {sorted(expected_original_15 - set(keys))}",
            )
            self.assertIn("collocation_blank", keys)
            self.assertEqual(len(keys), 16, f"Expected 16 exercise type keys (15 original + collocation_blank), found {len(keys)}: {keys}")
            return

        # Fallback: inspect pickExerciseTypeForLevel body for 15 distinct exercise type strings
        fn = re.search(
            r"function\s+pickExerciseTypeForLevel\s*\([^)]*\)\s*\{([\s\S]*?)\n\s*\}",
            self.js,
        )
        self.assertIsNotNone(fn, "Neither EXERCISE_TYPES registry nor pickExerciseTypeForLevel found in static/app.js")
        types = set(re.findall(r"['\"]([a-z][a-z0-9_]{2,})['\"]", fn.group(1)))
        self.assertGreaterEqual(len(types), 15, f"Expected 15 exercise types, found {len(types)}: {sorted(types)}")

    def test_learner_retention_html_and_css_contract(self):
        for marker in (
            'onclick="requestExitQuiz()"',
            'id="exitQuizConfirmModal"',
            'id="exitQuizConfirmTitle"',
            'id="exitConfirmProgressText"',
            'id="exitConfirmStreakNote"',
            'onclick="cancelExitQuiz()"',
            'onclick="confirmExitQuiz()"',
            'id="resumeSessionBanner"',
            'id="resumeSessionMeta"',
            'onclick="resumeInterruptedSession()"',
            'onclick="dismissInterruptedSession()"',
            "/static/mascot/mascot_logo.png",
            "/static/mascot/mascot_study.jpg",
            "Bạn sắp hoàn thành phiên học rồi",
            "Tiếp tục học nốt",
            "Lưu dở &amp; Thoát",
            "Bạn có một phiên học đang dang dở",
            "Học tiếp phiên dở",
            "Bỏ qua",
        ):
            self.assertIn(marker, self.html, f"Missing learner-retention HTML marker: {marker}")

        # Shell-pure HTML (zero inline <style> or <script>)
        self.assertNotIn("<style", self.html)
        inline_scripts = re.findall(r"<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)</script>", self.html)
        self.assertEqual([s for s in inline_scripts if s.strip()], [])

        # Light & Dark CSS styles present without conflicting display rules
        for css_marker in (
            ".resume-session-banner",
            ':root[data-theme="dark"] .resume-session-banner',
            ".exit-confirm-card",
            ".exit-confirm-note",
            ".exit-confirm-secondary",
        ):
            self.assertIn(css_marker, self.css, f"Missing CSS rule: {css_marker}")

        banner_rule = re.search(r"\.resume-session-banner\s*\{([^}]*)\}", self.css)
        self.assertIsNotNone(banner_rule)
        self.assertNotIn("display:", banner_rule.group(1))

    def test_learner_retention_js_contract_and_xss_safety(self):
        for sym in (
            "INTERRUPTED_SESSION_KEY = 'vocabdaily_interrupted_session_v1'",
            "INTERRUPTED_SESSION_TTL_MS = 24 * 60 * 60 * 1000",
            "function clearInterruptedSession()",
            "function loadValidInterruptedSession()",
            "function requestExitQuiz()",
            "function cancelExitQuiz()",
            "function confirmExitQuiz()",
            "function renderResumeSessionBanner()",
            "function resumeInterruptedSession()",
            "function dismissInterruptedSession()",
            "function exitQuiz()",
        ):
            self.assertIn(sym, self.js, f"Missing retention JS symbol: {sym}")

        # beforeunload guard active only during an unfinished quiz
        self.assertRegex(
            self.js,
            r"window\.addEventListener\('beforeunload'[\s\S]{0,240}isQuizActive[\s\S]{0,120}currentIndex\s*<\s*sessionQueue\.length",
        )

        # Modal registered in isAnyModalOpen & closeAllModals
        self.assertRegex(self.js, r"function isAnyModalOpen\(\)[\s\S]{0,240}'exitQuizConfirmModal'")
        self.assertRegex(self.js, r"function closeAllModals\(\)[\s\S]{0,240}'exitQuizConfirmModal'")

        # Banner rendered on dashboard refresh/return and cleared on session finish
        self.assertRegex(self.js, r"function showSessionResult\(\)[\s\S]{0,400}clearInterruptedSession\(\)")
        self.assertRegex(self.js, r"function backToDashboard\(\)[\s\S]{0,1200}renderResumeSessionBanner\(\)")

        # XSS safety: dynamic text assigned via textContent, never innerHTML
        self.assertIn("progressEl.textContent =", self.js)
        self.assertIn("streakNoteEl.textContent =", self.js)
        self.assertIn("metaEl.textContent =", self.js)
        self.assertIn("escapeHtml(opt.label)", self.js)

    def test_smart_distractors_and_morphological_inflection_contract(self):
        for sym in (
            "function inflectWordToMatchForm(",
            "function scoreDistractorCandidate(",
            "function buildDistractorWords(",
            "score += 40",
            "score += 22",
            "score += 25",
            "score -= 35",
            "expectedAnswer",
        ):
            self.assertIn(sym, self.js, f"Missing smart-distractor JS symbol: {sym}")

        # Mode-aware scoring (meaning length for context_mcq/audio_to_meaning, word length & orthography otherwise)
        self.assertRegex(
            self.js,
            r"function scoreDistractorCandidate[\s\S]{0,1800}context_mcq[\s\S]{0,80}audio_to_meaning",
        )
        # Callers pass mode & apply inflection in context_word_mcq and word_bank
        self.assertIn("buildDistractorWords(wordObj, optCount - 1, { mode: exType })", self.js)
        self.assertIn("buildDistractorWords(wordObj, 3, { mode: 'word_bank' })", self.js)
        self.assertIn("inflectWordToMatchForm(baseW, matchedForm, wordObj.word)", self.js)
        self.assertIn("inflectWordToMatchForm(bw, matchedForm, wordObj.word)", self.js)
        self.assertIn("scoreDistractorCandidate(target, item, 'meaning_to_word_mcq')", self.js)

    def test_js_behavior_with_node_if_available(self):
        node_bin = shutil.which("node")
        if not node_bin:
            self.skipTest("Node.js not available in PATH")

        fn_block = re.search(
            r"(function inflectWordToMatchForm[\s\S]*?function buildDistractorWords[\s\S]*?\n        \})",
            self.js,
        )
        self.assertIsNotNone(fn_block, "Could not extract distractor/inflection functions from static/app.js")

        script = (
            "let vocabDeck = [];\n"
            + fn_block.group(1)
            + "\n"
            + """
            const assert = require('assert');

            // 1. Morphological inflection edge cases
            assert.strictEqual(inflectWordToMatchForm('study', 'carried', 'carry'), 'studied');
            assert.strictEqual(inflectWordToMatchForm('stop', 'running', 'run'), 'stopping');
            assert.strictEqual(inflectWordToMatchForm('make', 'taking', 'take'), 'making');
            assert.strictEqual(inflectWordToMatchForm('watch', 'fixes', 'fix'), 'watches');
            assert.strictEqual(inflectWordToMatchForm('study', 'Carried', 'carry'), 'Studied');
            assert.strictEqual(inflectWordToMatchForm('take off', 'Carried', 'carry'), 'Take off');

            // 2. Smart distractor ranking (deterministic Math.random = 0)
            const origRandom = Math.random;
            Math.random = () => 0;
            try {
                const target = { word: 'manage', pos: 'v', topic: 'Work', meaning: 'quản lý' };
                const good = { word: 'market', pos: 'v', topic: 'Work', meaning: 'tiếp thị' };
                const bad = { word: 'in the long run', pos: 'idiom', topic: 'General', meaning: 'về lâu dài trong tương lai xa' };

                const sGood = scoreDistractorCandidate(target, good, 'meaning_to_word_mcq');
                const sBad = scoreDistractorCandidate(target, bad, 'meaning_to_word_mcq');
                assert.ok(sGood > sBad + 50, `Expected good (${sGood}) >> bad (${sBad})`);

                const picked = buildDistractorWords(target, 1, { mode: 'meaning_to_word_mcq', pool: [bad, good] });
                assert.strictEqual(picked.length, 1);
                assert.strictEqual(picked[0].word, 'market');
            } finally {
                Math.random = origRandom;
            }
            console.log('NODE_BEHAVIOR_OK');
            """
        )

        proc = subprocess.run([node_bin, "-e", script], capture_output=True, text=True, check=False)
        self.assertEqual(proc.returncode, 0, f"Node behavior test failed:\nSTDOUT: {proc.stdout}\nSTDERR: {proc.stderr}")
        self.assertIn("NODE_BEHAVIOR_OK", proc.stdout)

    def test_six_learning_upgrades_contract(self):
        # 1. HTML hooks (Leech review button, Leech badge, Typo hint banner)
        for marker in (
            'id="btnReviewLeeches"',
            'onclick="startLeechReviewSession()"',
            'id="leechCountBadge"',
            'id="quizLeechBadge"',
            'id="typoHintBanner"',
        ):
            self.assertIn(marker, self.html, f"Missing learning-upgrade HTML marker: {marker}")

        # 2. CSS Light/Dark styles without conflicting display properties
        for css_cls in (
            ".leech-review-btn",
            ':root[data-theme="dark"] .leech-review-btn',
            ".quiz-leech-badge",
            ':root[data-theme="dark"] .quiz-leech-badge',
            ".typo-hint-banner",
            ':root[data-theme="dark"] .typo-hint-banner',
        ):
            self.assertIn(css_cls, self.css, f"Missing learning-upgrade CSS rule: {css_cls}")

        for cls_name in ("leech-review-btn", "quiz-leech-badge", "typo-hint-banner"):
            rule = re.search(rf"\.{re.escape(cls_name)}\s*\{{([^}}]*)\}}", self.css)
            self.assertIsNotNone(rule)
            self.assertNotIn("display:", rule.group(1))

        # 3. JS symbols for all 6 learning upgrades
        for sym in (
            "LEVEL5_SRS_STEPS_MS",
            "masteryStreak",
            "collocation_blank",
            "function extractCollocationWindow(",
            "function levenshteinDistance(",
            "currentQuestionTypoUsed",
            "function startLeechReviewSession(",
            "isForgot",
            "isLearnStep2",
            "learn_step2",
            "forcedType",
            "escapeHtml(collWin.before)",
            "escapeHtml(collWin.after)",
            "leechBadge.textContent =",
            "typoBanner.textContent =",
        ):
            self.assertIn(sym, self.js, f"Missing learning-upgrade JS symbol: {sym}")


if __name__ == "__main__":
    unittest.main()
