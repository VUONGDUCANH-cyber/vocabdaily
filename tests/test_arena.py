import json
import os
import tempfile
import threading
import unittest
import urllib.error
import urllib.request

from backend.arena import (
    MATCH_TIME_LIMIT_SEC,
    compute_match_outcome_and_rp,
    compute_rank_tier,
    get_exam_by_id,
    grade_exam_submission,
    load_reading_bank,
    strip_answers_for_client,
)
from server import AppConfig, create_http_server


class TestIeltsArena(unittest.TestCase):
    def test_reading_bank_has_36_exams_across_all_8_ranks_and_strips_answers(self):
        bank = load_reading_bank()
        exams = bank.get("exams", [])
        self.assertEqual(len(exams), 36)
        rank_keys = {e["rankKey"] for e in exams}
        self.assertEqual(
            rank_keys,
            {"bronze", "silver", "gold", "platinum", "diamond", "master", "grandmaster", "immortal"},
        )
        for ex in exams:
            self.assertEqual(ex["totalQuestions"], 13)
            self.assertEqual(ex["timeLimitSec"], MATCH_TIME_LIMIT_SEC)
            self.assertEqual(len(ex["answers"]), 13)
            client_copy = strip_answers_for_client(ex)
            self.assertNotIn("answers", client_copy)

    def test_immortal_tier_requires_2000_rp_and_top_100(self):
        b3 = compute_rank_tier(0, 1)
        b2 = compute_rank_tier(70, 1)
        b1 = compute_rank_tier(150, 1)
        self.assertEqual((b3["key"], b3["division"]), ("bronze", "III"))
        self.assertEqual((b2["key"], b2["division"]), ("bronze", "II"))
        self.assertEqual((b1["key"], b1["division"]), ("bronze", "I"))
        self.assertEqual(compute_rank_tier(1999, 1)["key"], "master")
        self.assertEqual(compute_rank_tier(1999, 1)["division"], "I")
        self.assertEqual(compute_rank_tier(2000, 100)["key"], "immortal")
        self.assertEqual(compute_rank_tier(2500, 1)["key"], "immortal")
        self.assertEqual(compute_rank_tier(2000, 101)["key"], "grandmaster")
        self.assertEqual(compute_rank_tier(2200, None)["key"], "grandmaster")

    def test_rp_rules_win_speed_bonus_tie_breaker_and_anti_cheat(self):
        # Clean win with early finish (12 min = 8 min remaining -> +4 speed bonus)
        win = compute_match_outcome_and_rp(
            correct_count=11,
            total_questions=13,
            duration_sec=720,
            ghost_correct=9,
            ghost_duration_sec=900,
            exam_tier=3,
            player_tier=3,
            current_win_streak=2,
            is_ranked=True,
        )
        self.assertEqual(win["outcome"], "win")
        self.assertEqual(win["speedBonus"], 4)
        self.assertEqual(win["streakBonus"], 6)
        self.assertGreater(win["rpDelta"], 30)

        # Tie on score: faster wins tie-break with LESS RP than a clean win and NO extra speed bonus
        tie_win = compute_match_outcome_and_rp(
            correct_count=10,
            total_questions=13,
            duration_sec=700,
            ghost_correct=10,
            ghost_duration_sec=850,
            exam_tier=3,
            player_tier=3,
            current_win_streak=2,
            is_ranked=True,
        )
        self.assertEqual(tie_win["outcome"], "tie_win")
        self.assertEqual(tie_win["speedBonus"], 0)
        self.assertLess(tie_win["rpDelta"], win["rpDelta"])
        self.assertGreaterEqual(tie_win["rpDelta"], 8)

        # Loss even if submitted super early: negative RP, 0 speed bonus
        loss = compute_match_outcome_and_rp(
            correct_count=6,
            total_questions=13,
            duration_sec=400,
            ghost_correct=10,
            ghost_duration_sec=1100,
            exam_tier=3,
            player_tier=3,
            current_win_streak=0,
            is_ranked=True,
        )
        self.assertEqual(loss["outcome"], "loss")
        self.assertEqual(loss["speedBonus"], 0)
        self.assertLess(loss["rpDelta"], 0)

        # Anti-farm cap: Diamond (tier 5) playing Bronze (tier 1) capped at +8 RP
        farm = compute_match_outcome_and_rp(
            correct_count=13,
            total_questions=13,
            duration_sec=600,
            ghost_correct=8,
            ghost_duration_sec=900,
            exam_tier=1,
            player_tier=5,
            current_win_streak=3,
            is_ranked=True,
        )
        self.assertTrue(farm["antiFarmCapped"])
        self.assertEqual(farm["rpDelta"], 8)

        # Tab switch penalty (>3 switches halves positive RP)
        tab_pen = compute_match_outcome_and_rp(
            correct_count=12,
            total_questions=13,
            duration_sec=900,
            ghost_correct=9,
            ghost_duration_sec=900,
            exam_tier=3,
            player_tier=3,
            current_win_streak=0,
            is_ranked=True,
            tab_switches=4,
        )
        self.assertTrue(tab_pen["tabPenaltyApplied"])
        self.assertLess(tab_pen["rpDelta"], 20)

    def test_arena_http_api_start_submit_replay_and_leaderboard(self):
        tmp = tempfile.TemporaryDirectory()
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        cfg = AppConfig(host="127.0.0.1", port=0, data_dir=tmp.name, static_root=root, secret_salt="arena-test-salt")
        httpd = create_http_server(cfg)
        port = httpd.server_address[1]
        t = threading.Thread(target=httpd.serve_forever, daemon=True)
        t.start()
        try:
            def req(method, path, payload=None, cookie=None):
                data = json.dumps(payload).encode("utf-8") if payload is not None else None
                headers = {"Content-Type": "application/json"}
                if cookie:
                    headers["Cookie"] = cookie
                r = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data, headers=headers, method=method)
                try:
                    with urllib.request.urlopen(r, timeout=5) as resp:
                        return resp.status, resp.headers, json.loads(resp.read().decode("utf-8"))
                except urllib.error.HTTPError as exc:
                    return exc.code, exc.headers, json.loads(exc.read().decode("utf-8"))

            # Register a player
            st, hdrs, _ = req("POST", "/api/auth/register", {"email": "arena@test.com", "password": "password123", "displayName": "Arena Player"})
            self.assertEqual(st, 200)
            cookie = hdrs.get("Set-Cookie").split(";")[0]

            # Start Ranked match on de-01
            st_start, _, start_data = req("POST", "/api/arena/start", {"examId": "de-01", "mode": "ranked"}, cookie=cookie)
            self.assertEqual(st_start, 200)
            self.assertTrue(start_data["isRanked"])
            self.assertNotIn("answers", start_data["exam"])
            match_id = start_data["matchId"]

            # Submit all 13 correct answers from server bank
            ex = get_exam_by_id("de-01", base_dir=root)
            perfect_answers = {k: v["answer"] for k, v in ex["answers"].items()}
            st_sub, _, sub_data = req("POST", "/api/arena/submit", {"matchId": match_id, "answers": perfect_answers, "tabSwitches": 0}, cookie=cookie)
            self.assertEqual(st_sub, 200)
            self.assertEqual(sub_data["grading"]["correctCount"], 13)
            self.assertEqual(sub_data["outcome"]["outcome"], "win")
            self.assertGreater(sub_data["outcome"]["rpDelta"], 0)

            # Double submit blocked with 409
            st_dup, _, _ = req("POST", "/api/arena/submit", {"matchId": match_id, "answers": perfect_answers}, cookie=cookie)
            self.assertEqual(st_dup, 409)

            # Replaying de-01 automatically switches to Practice (0 RP)
            st_re, _, re_data = req("POST", "/api/arena/start", {"examId": "de-01", "mode": "ranked"}, cookie=cookie)
            self.assertEqual(st_re, 200)
            self.assertFalse(re_data["isRanked"])

            # Leaderboard returns both global and tier-filtered lists
            st_lb, _, lb_data = req("GET", "/api/arena/leaderboard", cookie=cookie)
            self.assertEqual(st_lb, 200)
            self.assertEqual(len(lb_data["leaderboard"]), 1)
            self.assertEqual(lb_data["leaderboard"][0]["displayName"], "Arena Player")
            self.assertIn("tierLeaderboard", lb_data)

            # Friends by ID flow: register second user, add by ID, accept, list, remove
            st2, hdrs2, reg2 = req("POST", "/api/auth/register", {"email": "friend@test.com", "password": "password123", "displayName": "Friend Two"})
            self.assertEqual(st2, 200)
            cookie2 = hdrs2.get("Set-Cookie").split(";")[0]
            uid2 = reg2["user"]["id"]
            st_req, _, _ = req("POST", "/api/arena/friends/request", {"targetUserId": f"#{uid2}"}, cookie=cookie)
            self.assertEqual(st_req, 200)
            st_f2, _, f2_data = req("GET", "/api/arena/friends", cookie=cookie2)
            self.assertEqual(st_f2, 200)
            self.assertEqual(len(f2_data["incoming"]), 1)
            uid1 = f2_data["incoming"][0]["userId"]
            st_acc, _, _ = req("POST", "/api/arena/friends/respond", {"requesterId": uid1, "accept": True}, cookie=cookie2)
            self.assertEqual(st_acc, 200)
            st_f1, _, f1_data = req("GET", "/api/arena/friends", cookie=cookie)
            self.assertEqual(len(f1_data["friends"]), 1)

            # Match history review endpoint returns full passage, detailed explanations & evidence, and blocks other users
            st_hist, _, hist_data = req("GET", f"/api/arena/history/{match_id}", cookie=cookie)
            self.assertEqual(st_hist, 200)
            self.assertTrue(hist_data["ok"])
            self.assertGreater(len(hist_data["exam"]["paragraphs"]), 0)
            self.assertEqual(len(hist_data["grading"]["details"]), 13)
            first_q = hist_data["grading"]["details"][0]
            self.assertTrue(first_q["explanationVi"])
            self.assertTrue(first_q["evidenceQuote"])
            self.assertIsNotNone(first_q["evidenceParagraphIndex"])
            st_hist_forbid, _, _ = req("GET", f"/api/arena/history/{match_id}", cookie=cookie2)
            self.assertEqual(st_hist_forbid, 403)

            # Admin exam manager is strictly forbidden (403) for non-admin users
            st_adm_forbid, _, _ = req("GET", "/api/admin/arena/exams", cookie=cookie)
            self.assertEqual(st_adm_forbid, 403)

            # Dedicated /arena game page & assets serve cleanly
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/arena", timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                arena_html = resp.read().decode("utf-8")
                self.assertIn("arenaHeroEmblem", arena_html)
                self.assertIn("arenaFriendsBody", arena_html)
                self.assertIn("arenaLeaderboardList", arena_html)
                self.assertIn("/static/rank_emblems.js?v=", arena_html)
                self.assertIn("/static/arena.css?v=", arena_html)
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/static/rank_emblems.js", timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                self.assertIn("window.RankEmblems", resp.read().decode("utf-8"))
        finally:
            httpd.shutdown()
            httpd.server_close()
            tmp.cleanup()


if __name__ == "__main__":
    unittest.main()
