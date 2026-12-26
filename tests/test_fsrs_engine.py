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


if __name__ == "__main__":
    unittest.main()
