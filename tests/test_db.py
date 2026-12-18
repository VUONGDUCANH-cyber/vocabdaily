import os
import sqlite3
import tempfile
import unittest

from backend.db import AccountConflictError, Database, merge_vocab_states, sanitize_vocab_state


class TestDatabase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "test.db"))

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_user_session_and_isolated_state(self):
        u1 = self.db.create_user("a@example.com", "hash1", "Alice")
        u2 = self.db.create_user("b@example.com", "hash2", "Bob")
        self.db.create_session(u1["id"], "tok1", expires_at=2000)
        self.assertEqual(
            self.db.get_user_by_session_hash("tok1", now_ts=1500)["email"],
            "a@example.com",
        )
        self.assertIsNone(self.db.get_user_by_session_hash("tok1", now_ts=2500))

        self.db.save_vocab_state(
            u1["id"],
            {
                "deck": [
                    {
                        "id": 1,
                        "word": "resilient",
                        "meaning": "kiên cường",
                        "mastery": 4,
                    }
                ],
                "streakCount": 5,
                "writingHistory": [],
            },
        )
        self.assertEqual(len(self.db.get_vocab_state(u1["id"])["deck"]), 1)
        self.assertEqual(self.db.get_vocab_state(u2["id"])["deck"], [])

        self.db.delete_session("tok1")
        self.assertIsNone(self.db.get_user_by_session_hash("tok1", now_ts=1500))

    def test_google_user_upsert_links_existing_email_and_blocks_mismatched_sub(self):
        existing = self.db.create_user("Learner@Gmail.com", "hash1", "Learner")
        linked = self.db.upsert_google_user("google-sub-1", "learner@gmail.com", "Learner Google")
        self.assertEqual(linked["id"], existing["id"])
        self.assertEqual(linked["googleSub"], "google-sub-1")

        # Subsequent Google sign-ins with the same sub succeed seamlessly
        again_linked = self.db.upsert_google_user("google-sub-1", "learner@gmail.com", "Learner Google")
        self.assertEqual(again_linked["id"], existing["id"])

        # A different google_sub claiming the already-linked email is rejected
        with self.assertRaises(AccountConflictError):
            self.db.upsert_google_user("google-sub-hijack", "learner@gmail.com", "Hijacker")

        created = self.db.upsert_google_user("google-sub-2", "new@gmail.com", "New User")
        again = self.db.upsert_google_user("google-sub-2", "new@gmail.com", "New User")
        self.assertEqual(created["id"], again["id"])
        self.assertEqual(created["email"], "new@gmail.com")

    def test_merge_vocab_states_deduplicates_and_keeps_higher_mastery(self):
        cloud = {
            "deck": [
                {
                    "id": 1,
                    "word": "Algorithm",
                    "meaning": "thuật toán",
                    "mastery": 4,
                    "lastReviewedAt": 500,
                    "nextReviewAt": 900,
                    "reviewCount": 3,
                    "wrongCount": 1,
                }
            ],
            "streakCount": 4,
            "writingHistory": [
                {"id": 10, "createdAt": 100, "score": 80, "viText": "A"}
            ],
        }
        local = {
            "deck": [
                {
                    "id": 2,
                    "word": "  algorithm ",
                    "meaning": "thuật toán",
                    "mastery": 2,
                    "lastReviewedAt": 300,
                    "nextReviewAt": 400,
                    "reviewCount": 1,
                    "wrongCount": 0,
                },
                {
                    "id": 3,
                    "word": "dearth",
                    "meaning": "sự khan hiếm",
                    "mastery": 3,
                },
            ],
            "streakCount": 7,
            "writingHistory": [
                {"id": 10, "createdAt": 100, "score": 80, "viText": "A"},
                {"id": 11, "createdAt": 200, "score": 90, "viText": "B"},
            ],
        }
        merged = merge_vocab_states(cloud, local)
        self.assertEqual(len(merged["deck"]), 2)
        alg = next(w for w in merged["deck"] if w["word"].lower() == "algorithm")
        self.assertEqual(alg["mastery"], 4)
        self.assertEqual(alg["lastReviewedAt"], 500)
        self.assertEqual(merged["streakCount"], 7)
        self.assertEqual([h["id"] for h in merged["writingHistory"]], [11, 10])

    def test_atomic_ai_quota_reserve_and_release(self):
        ok1, used1 = self.db.try_reserve_ai_quota("user:1", "2026-12-16", limit=2)
        ok2, used2 = self.db.try_reserve_ai_quota("user:1", "2026-12-16", limit=2)
        ok3, used3 = self.db.try_reserve_ai_quota("user:1", "2026-12-16", limit=2)
        self.assertEqual((ok1, used1, ok2, used2, ok3, used3), (True, 1, True, 2, False, 2))
        rem = self.db.release_ai_quota("user:1", "2026-12-16")
        self.assertEqual(rem, 1)
        self.assertEqual(self.db.get_ai_usage("user:1", "2026-12-16"), 1)

    def test_sanitize_daily_log_drops_bad_keys_and_values(self):
        raw_log = {
            "not-a-date": {"reviewed": 5, "correct": 3},
            "2026-12-16": {"reviewed": 10, "correct": 15},  # correct > reviewed -> clamped
            "2026-12-15": {"reviewed": -4, "correct": "abc"},
            "2026-12-14": "bad",
        }
        # Add 125 valid days to verify 120-day cap keeps latest
        for i in range(1, 126):
            m = (i - 1) // 28 + 1
            d = (i - 1) % 28 + 1
            raw_log[f"2025-{m:02d}-{d:02d}"] = {"reviewed": 2, "correct": 1}

        s = sanitize_vocab_state({"deck": [], "dailyGoal": 999, "dailyLog": raw_log})
        self.assertEqual(s["dailyGoal"], 15)
        self.assertNotIn("not-a-date", s["dailyLog"])
        self.assertNotIn("2026-12-14", s["dailyLog"])
        self.assertEqual(s["dailyLog"]["2026-12-16"], {"reviewed": 10, "correct": 10})
        self.assertEqual(s["dailyLog"]["2026-12-15"], {"reviewed": 0, "correct": 0})
        self.assertLessEqual(len(s["dailyLog"]), 120)
        self.assertIn("2026-12-16", s["dailyLog"])

    def test_hostile_infinity_nan_bool_and_invalid_calendar_dates(self):
        s = sanitize_vocab_state(
            {
                "deck": [],
                "streakCount": float("inf"),
                "dailyGoal": True,
                "dailyLog": {
                    "9999-99-99": {"reviewed": 5, "correct": 5},
                    "2026-02-30": {"reviewed": 5, "correct": 5},
                    "2026-12-16": {"reviewed": float("nan"), "correct": float("inf")},
                },
            }
        )
        self.assertEqual(s["streakCount"], 0)
        self.assertEqual(s["dailyGoal"], 15)
        self.assertNotIn("9999-99-99", s["dailyLog"])
        self.assertNotIn("2026-02-30", s["dailyLog"])
        self.assertEqual(s["dailyLog"]["2026-12-16"], {"reviewed": 0, "correct": 0})

        # Uninitialized cloud state (updatedAt=None) must preserve guest dailyGoal
        cloud_empty = {"deck": [], "dailyGoal": 15, "dailyLog": {}, "updatedAt": None}
        local_custom = {"deck": [], "dailyGoal": 30, "dailyLog": {"2026-12-16": {"reviewed": 3, "correct": 3}}}
        merged = merge_vocab_states(cloud_empty, local_custom)
        self.assertEqual(merged["dailyGoal"], 30)

    def test_old_state_without_daily_fields_loads_defaults(self):
        u = self.db.create_user("old@example.com", "h", "Old")
        self.db.save_vocab_state(u["id"], {"deck": [{"id": 1, "word": "echo", "meaning": "vang"}]})
        loaded = self.db.get_vocab_state(u["id"])
        self.assertEqual(loaded["dailyGoal"], 15)
        self.assertEqual(loaded["dailyLog"], {})

    def test_merge_daily_log_per_day_max(self):
        cloud = {
            "deck": [],
            "dailyGoal": 20,
            "updatedAt": "2026-12-15T00:00:00Z",
            "dailyLog": {
                "2026-12-15": {"reviewed": 10, "correct": 8},
                "2026-12-16": {"reviewed": 4, "correct": 3},
            },
        }
        local = {
            "deck": [],
            "dailyGoal": 30,
            "dailyLog": {
                "2026-12-15": {"reviewed": 9, "correct": 9},
                "2026-12-16": {"reviewed": 12, "correct": 10},
                "2026-12-14": {"reviewed": 5, "correct": 5},
            },
        }
        merged = merge_vocab_states(cloud, local)
        self.assertEqual(merged["dailyGoal"], 20)
        self.assertEqual(merged["dailyLog"]["2026-12-15"], {"reviewed": 10, "correct": 9})
        self.assertEqual(merged["dailyLog"]["2026-12-16"], {"reviewed": 12, "correct": 10})
        self.assertEqual(merged["dailyLog"]["2026-12-14"], {"reviewed": 5, "correct": 5})

    def test_existing_database_migrates(self):
        old_path = os.path.join(self.tmp.name, "legacy.db")
        conn = sqlite3.connect(old_path)
        conn.executescript(
            """
            CREATE TABLE users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT,
                display_name TEXT NOT NULL,
                google_sub TEXT UNIQUE,
                created_at INTEGER NOT NULL
            );
            CREATE TABLE user_states (
                user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                deck_json TEXT NOT NULL,
                streak_count INTEGER NOT NULL DEFAULT 0,
                writing_history_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            INSERT INTO users (id, email, password_hash, display_name, created_at)
            VALUES (1, 'legacy@test.com', 'h', 'Legacy', 1000);
            INSERT INTO user_states (user_id, deck_json, streak_count, writing_history_json, updated_at)
            VALUES (1, '[{"id":1,"word":"echo","meaning":"vang"}]', 3, '[]', '2026-12-10T00:00:00Z');
            """
        )
        conn.close()

        migrated = Database(old_path)
        try:
            st = migrated.get_vocab_state(1)
            self.assertEqual(len(st["deck"]), 1)
            self.assertEqual(st["dailyGoal"], 15)
            self.assertEqual(st["dailyLog"], {})
            migrated.save_vocab_state(1, {"deck": st["deck"], "dailyGoal": 25, "dailyLog": {"2026-12-16": {"reviewed": 6, "correct": 5}}})
            st2 = migrated.get_vocab_state(1)
            self.assertEqual(st2["dailyGoal"], 25)
            self.assertEqual(st2["dailyLog"]["2026-12-16"]["reviewed"], 6)
        finally:
            migrated.close()

    def test_mastery_streak_normalization_persistence_and_merge(self):
        u = self.db.create_user("streak@test.com", "h", "Streak User")
        self.db.save_vocab_state(
            u["id"],
            {
                "deck": [
                    {"id": 1, "word": "alpha", "meaning": "a", "mastery": 5, "masteryStreak": 3},
                    {"id": 2, "word": "beta", "meaning": "b", "mastery": 5, "masteryStreak": 250},
                    {"id": 3, "word": "gamma", "meaning": "g", "mastery": 2, "masteryStreak": -4},
                    {"id": 4, "word": "delta", "meaning": "d", "mastery": 1},
                ],
                "streakCount": 1,
                "writingHistory": [],
            },
        )
        loaded = self.db.get_vocab_state(u["id"])
        by_word = {w["word"]: w for w in loaded["deck"]}
        self.assertEqual(by_word["alpha"]["masteryStreak"], 3)
        self.assertEqual(by_word["beta"]["masteryStreak"], 100)
        self.assertEqual(by_word["gamma"]["masteryStreak"], 0)
        self.assertEqual(by_word["delta"]["masteryStreak"], 0)

        # Merge rules: same mastery -> max streak; higher mastery side wins streak
        cloud = {
            "deck": [
                {"id": 1, "word": "same_lvl", "meaning": "m", "mastery": 5, "masteryStreak": 2},
                {"id": 2, "word": "cloud_higher", "meaning": "m", "mastery": 5, "masteryStreak": 1},
                {"id": 3, "word": "local_higher", "meaning": "m", "mastery": 3, "masteryStreak": 4},
            ],
            "streakCount": 0,
            "writingHistory": [],
        }
        local = {
            "deck": [
                {"id": 1, "word": "same_lvl", "meaning": "m", "mastery": 5, "masteryStreak": 4},
                {"id": 2, "word": "cloud_higher", "meaning": "m", "mastery": 3, "masteryStreak": 9},
                {"id": 3, "word": "local_higher", "meaning": "m", "mastery": 5, "masteryStreak": 2},
            ],
            "streakCount": 0,
            "writingHistory": [],
        }
        merged = merge_vocab_states(cloud, local)
        m_by_word = {w["word"]: w for w in merged["deck"]}
        self.assertEqual(m_by_word["same_lvl"]["masteryStreak"], 4)
        self.assertEqual(m_by_word["cloud_higher"]["mastery"], 5)
        self.assertEqual(m_by_word["cloud_higher"]["masteryStreak"], 1)
        self.assertEqual(m_by_word["local_higher"]["mastery"], 5)
        self.assertEqual(m_by_word["local_higher"]["masteryStreak"], 2)


if __name__ == "__main__":
    unittest.main()
