import json
import os
import shutil
import subprocess
import tempfile
import unittest

from backend.db import Database, merge_vocab_states, sanitize_vocab_state


class TestFsrsEngineAndDb(unittest.TestCase):
    def setUp(self):
        self.root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        self.js_path = os.path.join(self.root, "static", "fsrs_engine.js")

    def _run_node(self, script: str):
        node = shutil.which("node")
        if not node:
            self.skipTest("Node.js not available")
        res = subprocess.run(
            [node, "-e", script],
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=True,
        )
        return json.loads(res.stdout.strip())

    def test_db_preserves_fsrs_collocation_and_learning_prefs(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "fsrs.db"))
            try:
                user = db.create_user("fsrs@example.com", "hash", "FSRS User")
                db.save_vocab_state(
                    user["id"],
                    {
                        "deck": [
                            {
                                "id": 1,
                                "word": "mitigate",
                                "meaning": "giảm nhẹ",
                                "collocation": "mitigate urban heat",
                                "semanticCluster": "environment",
                                "frequencyBand": "awl",
                                "stressPattern": "MIT-i-gate",
                                "mastery": 3,
                                "lastReviewedAt": 1000,
                                "nextReviewAt": 5000,
                                "fsrs": {
                                    "state": 2,
                                    "stability": 4.2,
                                    "difficulty": 4.8,
                                    "reps": 3,
                                    "lapses": 0,
                                    "step": 0,
                                },
                            }
                        ],
                        "streakCount": 2,
                        "writingHistory": [],
                        "learningPrefs": {
                            "srsEngine": "fsrs",
                            "desiredRetention": 0.92,
                            "eveningAnchorEnabled": True,
                            "eveningStartHour": 21,
                            "eveningEndHour": 22,
                            "directionProfile": "productive",
                        },
                    },
                )
                loaded = db.get_vocab_state(user["id"])
                w = loaded["deck"][0]
                self.assertEqual(w["collocation"], "mitigate urban heat")
                self.assertEqual(w["semanticCluster"], "environment")
                self.assertEqual(w["frequencyBand"], "awl")
                self.assertEqual(w["stressPattern"], "MIT-i-gate")
                self.assertEqual(w["fsrs"]["state"], 2)
                self.assertAlmostEqual(w["fsrs"]["stability"], 4.2, places=3)
                self.assertEqual(loaded["learningPrefs"]["directionProfile"], "productive")
                self.assertEqual(loaded["learningPrefs"]["eveningStartHour"], 21)
                self.assertAlmostEqual(loaded["learningPrefs"]["desiredRetention"], 0.92, places=3)
            finally:
                db.close()

    def test_db_legacy_migration_and_merge_fsrs(self):
        legacy = sanitize_vocab_state(
            {
                "deck": [{"id": 1, "word": "viable", "mastery": 4, "masteryStreak": 0}],
            }
        )
        self.assertEqual(legacy["deck"][0]["fsrs"]["state"], 2)
        self.assertGreater(legacy["deck"][0]["fsrs"]["stability"], 0)
        self.assertEqual(legacy["learningPrefs"]["srsEngine"], "fsrs")

        merged = merge_vocab_states(
            {
                "deck": [
                    {
                        "id": 1,
                        "word": "viable",
                        "mastery": 3,
                        "lastReviewedAt": 1000,
                        "fsrs": {"state": 2, "stability": 3.0, "difficulty": 5.0, "reps": 3, "lapses": 0, "step": 0},
                    }
                ]
            },
            {
                "deck": [
                    {
                        "id": 2,
                        "word": "viable",
                        "mastery": 3,
                        "collocation": "viable alternative",
                        "frequencyBand": "awl",
                        "lastReviewedAt": 2000,
                        "fsrs": {"state": 2, "stability": 6.5, "difficulty": 4.4, "reps": 4, "lapses": 0, "step": 0},
                    }
                ]
            },
        )
        item = merged["deck"][0]
        self.assertAlmostEqual(item["fsrs"]["stability"], 6.5, places=3)
        self.assertEqual(item["collocation"], "viable alternative")
        self.assertEqual(item["frequencyBand"], "awl")

    def test_fsrs_review_and_evening_anchor(self):
        js = f"""
        const fsrs = require({json.dumps(self.js_path)});
        const now = new Date(2026, 11, 26, 10, 30, 0).getTime();
        const card = {{ id: 1, word: 'mitigate', mastery: 0, lastReviewedAt: 0 }};
        const good = fsrs.reviewCard(card, fsrs.RATING_GOOD, now, {{ eveningAnchorEnabled: true, eveningStartHour: 20 }});
        const easy = fsrs.reviewCard(card, fsrs.RATING_EASY, now, {{ eveningAnchorEnabled: true, eveningStartHour: 20 }});
        const again = fsrs.reviewCard({{ id: 2, word: 'viable', mastery: 4, lastReviewedAt: now - 5 * 86400000, fsrs: {{ state: 2, stability: 5, difficulty: 5, reps: 4, lapses: 0, step: 0 }} }}, fsrs.RATING_AGAIN, now);
        const dt = new Date(good.nextReviewAt);
        console.log(JSON.stringify({{
            goodDays: good.intervalDays,
            easyDays: easy.intervalDays,
            goodHour: dt.getHours(),
            goodState: good.fsrs.state,
            againState: again.fsrs.state,
            againLapses: again.fsrs.lapses,
            ratingForgot: fsrs.mapQuizOutcomeToRating({{ isCorrect: false, isForgot: true }}),
            ratingRetry: fsrs.mapQuizOutcomeToRating({{ isCorrect: true, isRetry: true }}),
            ratingEasy: fsrs.mapQuizOutcomeToRating({{ isCorrect: true, exerciseType: 'collocation_blank', responseMs: 3200 }})
        }}));
        """
        out = self._run_node(js)
        self.assertGreaterEqual(out["goodDays"], 1)
        self.assertGreater(out["easyDays"], out["goodDays"])
        self.assertEqual(out["goodHour"], 20)
        self.assertEqual(out["goodState"], 2)
        self.assertEqual(out["againState"], 3)
        self.assertEqual(out["againLapses"], 1)
        self.assertEqual(out["ratingForgot"], 1)
        self.assertEqual(out["ratingRetry"], 2)
        self.assertEqual(out["ratingEasy"], 4)

    def test_anti_interference_session_avoids_same_cluster_and_prioritizes_ngsl(self):
        js = f"""
        const fsrs = require({json.dumps(self.js_path)});
        const now = Date.now();
        const words = [
            {{ id: 1, word: 'apple', topic: 'Food', semanticCluster: 'fruit', frequencyBand: 'other', mastery: 0, lastReviewedAt: 0 }},
            {{ id: 2, word: 'banana', topic: 'Food', semanticCluster: 'fruit', frequencyBand: 'other', mastery: 0, lastReviewedAt: 0 }},
            {{ id: 3, word: 'cherry', topic: 'Food', semanticCluster: 'fruit', frequencyBand: 'other', mastery: 0, lastReviewedAt: 0 }},
            {{ id: 4, word: 'policy', topic: 'Society', semanticCluster: 'society', frequencyBand: 'ngsl', mastery: 0, lastReviewedAt: 0 }},
            {{ id: 5, word: 'budget', topic: 'Work', semanticCluster: 'finance', frequencyBand: 'ngsl', mastery: 0, lastReviewedAt: 0 }},
            {{ id: 6, word: 'bridge', topic: 'Travel', semanticCluster: 'infra', frequencyBand: 'bnc2000', mastery: 0, lastReviewedAt: 0 }}
        ];
        const session = fsrs.buildAntiInterferenceSession(words, 4, now);
        console.log(JSON.stringify({{
            ids: session.map(w => w.id),
            clusters: session.map(w => w.semanticCluster),
            bands: session.map(w => w.frequencyBand)
        }}));
        """
        out = self._run_node(js)
        self.assertEqual(len(out["ids"]), 4)
        # Only 1 fruit card should appear in a 4-card session of new words
        self.assertEqual(out["clusters"].count("fruit"), 1)
        # NGSL cards must come before non-NGSL cards
        self.assertEqual(out["bands"][:2], ["ngsl", "ngsl"])

    def test_fsrs_same_day_review_still_grows_stability_and_exposes_floor(self):
        js = f"""
        const fsrs = require({json.dumps(self.js_path)});
        const now = new Date(2026, 11, 26, 20, 0, 0).getTime();
        const card = {{
            id: 1,
            word: 'on-site',
            mastery: 3,
            lastReviewedAt: now - 5 * 60 * 1000,
            fsrs: {{ state: 2, stability: 3.173, difficulty: 5.0, reps: 3, lapses: 0, step: 0 }}
        }};
        const goodSameDay = fsrs.reviewCard(card, fsrs.RATING_GOOD, now);
        const goodZeroElapsed = fsrs.reviewCard({{ ...card, lastReviewedAt: now }}, fsrs.RATING_GOOD, now);
        console.log(JSON.stringify({{
            sameDayS: goodSameDay.fsrs.stability,
            zeroElapsedS: goodZeroElapsed.fsrs.stability,
            hasFloorFn: typeof fsrs.minStabilityForMastery === 'function',
            floor4: typeof fsrs.minStabilityForMastery === 'function' ? fsrs.minStabilityForMastery(4) : 0
        }}));
        """
        out = self._run_node(js)
        self.assertGreater(out["sameDayS"], 3.173)
        self.assertGreater(out["zeroElapsedS"], 3.173)
        self.assertTrue(out["hasFloorFn"])
        self.assertGreaterEqual(out["floor4"], 6.0)

    def test_record_answer_levels_up_reliably_and_reads_previous_last_reviewed_at(self):
        app_js_path = os.path.join(self.root, "static", "app.js")
        with open(app_js_path, encoding="utf-8") as f:
            app_js = f.read()
        # Extract recordAnswer function body and verify order-of-operations + behavior
        start = app_js.index("function recordAnswer(")
        end = app_js.index("function finalizeQuestion(", start)
        rec_body = app_js[start:end]

        # CRITICAL regression guard: reviewCard MUST run BEFORE deckWord.lastReviewedAt = now
        self.assertIn("FsrsEngine.reviewCard(", rec_body)
        self.assertIn("deckWord.lastReviewedAt = now", rec_body)
        self.assertLess(
            rec_body.index("FsrsEngine.reviewCard("),
            rec_body.index("deckWord.lastReviewedAt = now"),
            "deckWord.lastReviewedAt = now must happen AFTER FsrsEngine.reviewCard() so elapsedDays is not zeroed!",
        )

        # Execute extracted recordAnswer in Node against FsrsEngine across Cấp 0..5 transitions
        js = f"""
        const fsrs = require({json.dumps(self.js_path)});
        global.window = {{ FsrsEngine: fsrs }};
        global.document = {{ getElementById: () => null }};
        const SRS_INTERVALS_MS = {{ 1: 86400000, 2: 259200000, 3: 604800000, 4: 1209600000, 5: 2592000000 }};
        const LEVEL5_SRS_STEPS_MS = [2592000000, 5184000000];
        let correctCount = 0, streakCount = 0, wrongWordsList = [], questionStartedAt = 0, currentMode = 'meaning_ghost_hard';
        let currentWordObj = null, vocabDeck = [];
        function playSfx() {{}}
        function syncQuizFocusStreakUI() {{}}
        function getLearningPrefs() {{ return {{ srsEngine: 'fsrs', desiredRetention: 0.9, eveningAnchorEnabled: true, eveningStartHour: 20 }}; }}
        function bumpDailyLog() {{}}
        function saveDeckToStorage() {{}}
        function refreshDashboardChart() {{}}

        {rec_body}

        const now = Date.now();
        // Scenario 1: Cấp 3 word practiced early (5 min ago) with slow response (22s = Hard) -> MUST still level up 3 -> 4
        const w3 = {{
            id: 10, word: 'on-site', mastery: 3, masteryStreak: 0,
            lastReviewedAt: now - 5 * 60 * 1000,
            fsrs: {{ state: 2, stability: 3.173, difficulty: 5.0, reps: 3, lapses: 0, step: 0 }}
        }};
        vocabDeck = [w3];
        currentWordObj = w3;
        questionStartedAt = now - 22000;
        const r3 = recordAnswer(true, false, null, false);

        // Scenario 2: Same word now at Cấp 4 practiced again cleanly -> MUST level up 4 -> 5
        questionStartedAt = now - 4000;
        const r4 = recordAnswer(true, false, null, false);

        // Scenario 3: Retry answer at Cấp 3 -> MUST stay 3 -> 3 (isRetry = true)
        const wRetry = {{
            id: 11, word: 'viable', mastery: 3, masteryStreak: 0,
            lastReviewedAt: now - 2 * 86400000,
            fsrs: {{ state: 2, stability: 3.173, difficulty: 5.0, reps: 3, lapses: 0, step: 0 }}
        }};
        vocabDeck = [wRetry];
        currentWordObj = wRetry;
        const rRetry = recordAnswer(true, true, null, false);

        // Scenario 4: Brand new word (Cấp 0) in learn_level1 -> MUST graduate cleanly to Cấp 1 (not skip to Cấp 3)
        const wNew = {{ id: 12, word: 'resilient', mastery: 0, masteryStreak: 0, lastReviewedAt: 0 }};
        vocabDeck = [wNew];
        currentWordObj = wNew;
        const rLearn1 = recordAnswer(true, false, 'learn_level1', false);

        // Scenario 5: Cấp 1 word reviewed cleanly -> MUST level up 1 -> 2
        const w1 = {{
            id: 13, word: 'mitigate', mastery: 1, masteryStreak: 0,
            lastReviewedAt: now - 60000,
            fsrs: {{ state: 1, stability: 0.5, difficulty: 5.5, reps: 1, lapses: 0, step: 0 }}
        }};
        vocabDeck = [w1];
        currentWordObj = w1;
        const r1 = recordAnswer(true, false, null, false);

        console.log(JSON.stringify({{
            r3, w3Mastery: w3.mastery, w3Stability: w3.fsrs.stability,
            r4,
            rRetry,
            rLearn1, wNewMastery: wNew.mastery,
            r1, w1Mastery: w1.mastery
        }}));
        """
        out = self._run_node(js)
        self.assertEqual(out["r3"], {"oldMastery": 3, "newMastery": 4})
        self.assertEqual(out["r4"], {"oldMastery": 4, "newMastery": 5})
        self.assertEqual(out["w3Mastery"], 5)
        self.assertGreaterEqual(out["w3Stability"], 13.0)
        self.assertEqual(out["rRetry"], {"oldMastery": 3, "newMastery": 3})
        self.assertEqual(out["rLearn1"], {"oldMastery": 0, "newMastery": 1})
        self.assertEqual(out["wNewMastery"], 1)
        self.assertEqual(out["r1"], {"oldMastery": 1, "newMastery": 2})
        self.assertEqual(out["w1Mastery"], 2)


if __name__ == "__main__":
    unittest.main()
