import os
import re
import unittest


class TestFrontendContract(unittest.TestCase):
    def setUp(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        parts = []
        for rel in ("vocab_quiz.html", "static/app.js", "static/app.css"):
            fp = os.path.join(root, *rel.split("/"))
            if os.path.exists(fp):
                with open(fp, encoding="utf-8") as f:
                    parts.append(f.read())
        self.html = "\n".join(parts)
        with open(os.path.join(root, "vocab_quiz.html"), encoding="utf-8") as f:
            self.shell = f.read()

    def test_no_hardcoded_api_key_or_shared_legacy_state(self):
        self.assertNotIn("AQ.Ab8RN6", self.html)
        self.assertIsNone(re.search(r'GEMINI_API_KEY\s*=\s*["\'][^"\']+["\']', self.html))
        self.assertNotIn("'/api/state'", self.html)
        self.assertNotIn('"/api/state"', self.html)
        self.assertNotIn("gemini-3-flash-preview", self.html)

    def test_has_auth_and_notebook_edit_export_import(self):
        required_markers = [
            "/api/config",
            "/api/ai",
            "/api/vocab/state",
            "/api/auth/login",
            "/api/auth/register",
            "/api/auth/google",
            "/api/auth/logout",
            'id="authModal"',
            'id="editWordModal"',
            'id="quizFocusToggleBtn"',
            'id="quizShortcutPopover"',
            'id="scannerQuotaBadge"',
            "is-focus-mode",
            "function toggleFocusMode(",
            "function toggleQuizShortcutPopover(",
            "function openEditWordModal(",
            "function saveEditedWord(",
            "function exportDeckJson(",
            "function importDeckJsonData(",
            "Tải dữ liệu người dùng",
        ]
        for marker in required_markers:
            self.assertIn(marker, self.html, f"Missing marker: {marker}")
        self.assertNotIn('id="aiQuotaBtn"', self.shell)
        self.assertNotIn('id="aiSettingsModal"', self.shell)
        self.assertNotIn('id="personalGeminiKeyInput"', self.shell)
        self.assertNotIn("Xuất file JSON", self.shell)

    def test_account_hub_dropdown_and_social_auth_markers(self):
        for marker in [
            'id="accountMenuDropdown"',
            'id="accountSideDrawer"',
            'id="accountHubModal"',
            'id="googleFallbackBtn"',
            'id="authConfirmPasswordInput"',
            'id="hubPanelSettings"',
            'id="hubPanelAchievements"',
            'id="settingSfxVolume"',
            'id="settingDarkModeToggle"',
            'id="achievementsList"',
            'id="studySubTabs"',
            'id="practiceSubTabs"',
            'id="themePrefGroup"',
            'id="btnPasteSamplePassage"',
            'id="scannerDragHint"',
            "/api/auth/profile",
            "function toggleAccountMenu(",
            "function openAccountHub(",
            "function computeAchievements(",
            "function renderGoogleSignInButton(",
            "function switchPrimaryTab(",
            "function setThemePreference(",
            "function pasteSamplePassage(",
            'id="tab-learn"',
            "function startLearnNewSession(",
            "function refreshLearnNewTab(",
            '<option value="0">Cấp 0 (Từ mới)</option>',
            'id="btnToggleAddWordForm"',
            'id="addWordFormPanel"',
            'id="learningProgressSection"',
            'id="yearHeatmapGrid"',
            'id="badgesGrid"',
            'id="supportCenterModal"',
            'id="supportCenterFabWrap"',
            "function renameTopicPrompt(",
            "function renderLearningProgressAndBadges(",
        ]:
            self.assertIn(marker, self.html, f"Missing account hub marker: {marker}")
        # Flashcard button removed from Review mode selector (moved to Học từ mới)
        self.assertNotIn('data-mode="flashcard"', self.shell)
        # Standalone register button removed from header (unified inside dropdown)
        self.assertNotIn('id="registerHeaderBtn"', self.shell)

    def test_import_validation_and_xss_escaping_present(self):
        m = re.search(
            r"function importDeckJsonData\s*\([^)]*\)\s*\{([\s\S]{80,6000}?)\n        \}",
            self.html,
        )
        self.assertIsNotNone(m, "importDeckJsonData body not found")
        body = m.group(1)
        self.assertIn("JSON.parse", body)
        self.assertIn("catch", body)
        self.assertIn("normalizeWordItem", body)
        self.assertIn("normalizeWritingEntry", body)

    def test_no_inline_string_onclick_xss_and_writing_history_normalized(self):
        self.assertNotIn(r'''.replace(/'/g, "\\'")''', self.html)
        self.assertIsNone(re.search(r'onclick="speakText\(\s*\'', self.html))
        self.assertIsNone(re.search(r'onclick="startQuizSession\(\'smart\',\s*\'', self.html))
        self.assertIsNone(re.search(r'onclick="boostWritingMastery\(\$\{', self.html))
        self.assertIn("function normalizeWritingEntry(", self.html)

    def test_theme_nav_and_icons(self):
        for marker in [
            "data-theme",
            "function toggleTheme(",
            "vocabdaily_theme",
            'id="bottomNav"',
            '<symbol id="i-',
            "Plus Jakarta Sans",
            "prefers-reduced-motion",
        ]:
            self.assertIn(marker, self.html, f"Missing marker: {marker}")
        self.assertNotIn("<style", self.shell)
        inline_scripts = re.findall(r"<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)</script>", self.shell)
        self.assertEqual([s for s in inline_scripts if s.strip()], [])

    def test_flashcard_and_choice_modes(self):
        for marker in [
            "vocabdaily_review_mode",
            "function buildChoiceOptions(",
            "function setReviewMode(",
            "function getReviewMode(",
            "function flipFlashcard(",
            "function gradeFlashcard(",
            "function pickChoice(",
            "function recordAnswer(",
            'id="reviewModeSelector"',
            'id="flashcardScreen"',
            'id="choiceScreen"',
        ]:
            self.assertIn(marker, self.html, f"Missing marker: {marker}")

    def test_daily_goal_and_7day_dashboard(self):
        for marker in [
            "function localDateKey(",
            "function bumpDailyLog(",
            "function getLastNDays(",
            "function computeDayStreak(",
            "function openGoalModal(",
            "function saveDailyGoal(",
            "function renderDashboardCards(",
            'id="goalRing"',
            'id="weekChart"',
            'id="goalModal"',
        ]:
            self.assertIn(marker, self.html, f"Missing marker: {marker}")

    def test_starter_library(self):
        for marker in [
            "/static/starter_decks.json",
            "function loadStarterDecks(",
            "function mergeStarterDeck(",
            "function addStarterDeckToNotebook(",
            "function renderStarterLibrary(",
            'id="starterLibrary"',
        ]:
            self.assertIn(marker, self.html, f"Missing marker: {marker}")

    def test_review_accessibility_and_theme_contrast_fixes(self):
        for line in self.html.splitlines():
            if "🆕" in line:
                self.assertIn("🆕 Từ mới", line)
        self.assertIn("#0D9488", self.html)
        self.assertIn("#D97706", self.html)
        self.assertIn("#15803D", self.html)
        self.assertIn('id="appThreeColShell"', self.html)
        self.assertIn("quiz-progress-mascot", self.html)
        self.assertIn("canUseChoiceMode", self.html)
        self.assertNotRegex(self.html, r"btn\.textContent\s*=\s*old")

    def test_pwa_manifest_and_audio_fallback_integration(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        for marker in (
            '<link rel="manifest" href="/static/manifest.json">',
            '<meta name="theme-color" content="#0D9488">',
            '<meta name="apple-mobile-web-app-capable" content="yes">',
            '<link rel="apple-touch-icon" href="/static/mascot/mascot_logo.png">',
            '<script src="/static/audio_fallback.js"></script>',
        ):
            self.assertIn(marker, self.shell, f"Missing PWA/audio marker in vocab_quiz.html: {marker}")

        # audio_fallback.js must load before app.js
        self.assertLess(
            self.shell.index('/static/audio_fallback.js'),
            self.shell.index('/static/app.js'),
        )

        # app.js integrates VocabAudioEngine and registers Service Worker
        self.assertIn("window.VocabAudioEngine", self.html)
        self.assertIn("navigator.serviceWorker.register('/static/sw.js', { scope: '/' })", self.html)

        # audio_fallback.js and sw.js exist and follow safety contracts
        with open(os.path.join(root, "static", "audio_fallback.js"), encoding="utf-8") as f:
            audio_js = f.read()
        self.assertIn("window.VocabAudioEngine", audio_js)
        self.assertNotIn("innerHTML", audio_js)

        with open(os.path.join(root, "static", "sw.js"), encoding="utf-8") as f:
            sw_js = f.read()
        self.assertIn("url.pathname.startsWith('/api/')", sw_js)

    def test_writing_practice_word_count_length_and_difficulty_controls(self):
        for marker in (
            'id="writingWordCountSelect"',
            'onchange="onWritingConfigChange(true)"',
            'id="writingLengthSelect"',
            'onchange="onWritingConfigChange(false)"',
            'id="writingDifficultySelect"',
            'id="writingPromptMeta"',
            'id="btnToggleWritingPicker"',
            'id="writingWordPickerPanel"',
            'id="writingWordPickerList"',
            'id="writingWordSearch"',
            '<option value="ALL">Tất cả chủ đề</option>',
            '<option value="3">3 từ</option>',
            '<option value="5" selected>5 từ</option>',
            '<option value="7">7 từ</option>',
            '<option value="10">10 từ</option>',
            '<option value="short">Ngắn</option>',
            '<option value="medium" selected>Trung bình</option>',
            '<option value="long">Dài</option>',
            '<option value="basic">Cơ bản</option>',
            '<option value="intermediate" selected>Trung cấp</option>',
            '<option value="advanced">Học thuật / IELTS</option>',
        ):
            self.assertIn(marker, self.shell, f"Missing writing selector marker in vocab_quiz.html: {marker}")

        for js_sym in (
            "WRITING_CONFIG_KEY = 'vocabdaily_writing_config_v1'",
            "function getWritingConfig(",
            "function restoreWritingConfig(",
            "function onWritingConfigChange(",
            "function toggleWritingWordPicker(",
            "function toggleWritingWordSelection(",
            "function renderWritingWordPicker(",
            "metaEl.textContent =",
        ):
            self.assertIn(js_sym, self.html, f"Missing writing config JS symbol: {js_sym}")

        self.assertIn(':root[data-theme="dark"] .bg-sky-100', self.html)


if __name__ == "__main__":
    unittest.main()
