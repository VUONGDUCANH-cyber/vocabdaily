import json
import os
import random
import tempfile
import threading
import unittest
import urllib.error
import urllib.request

from backend.matchmaking import MatchmakingManager, STEALTH_BOT_NAMES, generate_stealth_bot
from server import AppConfig, create_http_server


class FakeClock:
    def __init__(self, start: float = 1000.0):
        self.t = start

    def __call__(self) -> float:
        return self.t

    def advance(self, sec: float) -> None:
        self.t += sec


class TestMatchmaking(unittest.TestCase):
    def test_stealth_bot_names_clean_and_tier_win_curve(self):
        for name in STEALTH_BOT_NAMES:
            low = name.lower()
            self.assertNotIn("bot", low)
            self.assertNotIn("ghost", low)

        rng = random.Random(42)
        t1_soft = sum(1 for _ in range(200) if generate_stealth_bot(1, 13, rng=rng)["mode"] == "soft")
        t7_soft = sum(1 for _ in range(200) if generate_stealth_bot(7, 13, rng=rng)["mode"] == "soft")
        # Tier 1 (~78% soft) must be noticeably friendlier than Tier 7 (~50% soft)
        self.assertGreater(t1_soft, 130)
        self.assertLess(t7_soft, 125)

    def test_60s_timeout_pairs_stealth_bot_and_ready_check_launches(self):
        clk = FakeClock(5000.0)
        mm = MatchmakingManager(bot_fallback_sec=60.0, ready_timeout_sec=15.0, clock=clk)
        mm.join_queue(actor_key="user:1", user_id=1, guest_key="g1", display_name="Player A", tier=1, rp=0)

        fake_exam = {"id": "de-01", "rankTier": 1, "totalQuestions": 13}
        picker = lambda t, uid: fake_exam

        # Before 60s -> still queued
        clk.advance(20.0)
        st1 = mm.poll_status("user:1", exam_picker=picker)
        self.assertEqual(st1["state"], "queued")
        self.assertEqual(st1["waitSec"], 20)

        # Keep alive at 40s, then hit 60s -> ready_check with Stealth Bot
        clk.advance(20.0)
        mm.poll_status("user:1", exam_picker=picker)
        clk.advance(21.0)
        st2 = mm.poll_status("user:1", exam_picker=picker)
        self.assertEqual(st2["state"], "ready_check")
        room_id = st2["roomId"]

        launched_payload = {"matchId": 99, "exam": fake_exam}
        # Player clicks Ready immediately; bot hasn't clicked yet (2-5.8s delay)
        r_acc = mm.respond_ready("user:1", room_id=room_id, accept=True, launch_callback=lambda rm: {"user:1": launched_payload})
        self.assertEqual(r_acc["state"], "ready_check")
        self.assertTrue(r_acc["myReady"])

        # Advance 6s -> Stealth Bot is now ready -> launches seamlessly
        clk.advance(6.5)
        r_launch = mm.maybe_launch_on_poll("user:1", launch_callback=lambda rm: {"user:1": launched_payload})
        self.assertIsNotNone(r_launch)
        self.assertEqual(r_launch["state"], "matched")
        self.assertEqual(r_launch["matchPayload"]["matchId"], 99)

    def test_human_decline_requeues_other_player(self):
        clk = FakeClock(9000.0)
        mm = MatchmakingManager(bot_fallback_sec=60.0, ready_timeout_sec=15.0, clock=clk)
        mm.join_queue(actor_key="user:1", user_id=1, guest_key="g1", display_name="P1", tier=2, rp=250)
        mm.join_queue(actor_key="user:2", user_id=2, guest_key="g2", display_name="P2", tier=2, rp=260)

        fake_exam = {"id": "de-05", "rankTier": 2, "totalQuestions": 13}
        st1 = mm.poll_status("user:1", exam_picker=lambda t, u: fake_exam)
        self.assertEqual(st1["state"], "ready_check")
        room_id = st1["roomId"]

        # P2 declines -> P1 returns to queued state cleanly
        mm.respond_ready("user:2", room_id=room_id, accept=False, launch_callback=lambda rm: {})
        st1_after = mm.poll_status("user:1", exam_picker=lambda t, u: fake_exam)
        self.assertEqual(st1_after["state"], "queued")

    def test_http_pvp_queue_ready_progress_and_dual_submission(self):
        tmp = tempfile.TemporaryDirectory()
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        cfg = AppConfig(host="127.0.0.1", port=0, data_dir=tmp.name, static_root=root, quiet_logs=True)
        httpd = create_http_server(cfg)
        port = httpd.server_address[1]
        t = threading.Thread(target=httpd.serve_forever, daemon=True)
        t.start()

        def req(method, path, body=None, cookie=None):
            data = json.dumps(body).encode("utf-8") if body is not None else None
            headers = {"Content-Type": "application/json"}
            if cookie:
                headers["Cookie"] = cookie
            r = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data, headers=headers, method=method)
            try:
                with urllib.request.urlopen(r, timeout=8) as resp:
                    return resp.status, resp.headers, json.loads(resp.read().decode("utf-8"))
            except urllib.error.HTTPError as e:
                return e.code, e.headers, json.loads(e.read().decode("utf-8"))

        try:
            _, h1, _ = req("POST", "/api/auth/register", {"email": "pvp1@test.com", "password": "password123", "displayName": "Minh Anh"})
            _, h2, _ = req("POST", "/api/auth/register", {"email": "pvp2@test.com", "password": "password123", "displayName": "Quoc Huy"})
            c1 = h1.get("Set-Cookie").split(";")[0]
            c2 = h2.get("Set-Cookie").split(";")[0]

            # Both join ranked queue
            s1, _, _ = req("POST", "/api/arena/queue/join", {"mode": "ranked"}, cookie=c1)
            s2, _, _ = req("POST", "/api/arena/queue/join", {"mode": "ranked"}, cookie=c2)
            self.assertEqual(s1, 200)
            self.assertEqual(s2, 200)

            # Poll -> paired into same Ready Check room
            _, _, q1 = req("GET", "/api/arena/queue/status", cookie=c1)
            self.assertEqual(q1["state"], "ready_check")
            room_id = q1["roomId"]

            # P1 accepts -> waiting for P2
            _, _, r1 = req("POST", "/api/arena/ready", {"roomId": room_id, "accept": True}, cookie=c1)
            self.assertEqual(r1["state"], "ready_check")
            self.assertTrue(r1["myReady"])

            # P2 accepts -> launches BOTH into same exam!
            _, _, r2 = req("POST", "/api/arena/ready", {"roomId": room_id, "accept": True}, cookie=c2)
            self.assertEqual(r2["state"], "matched")
            m2 = r2["matchPayload"]

            _, _, q1_matched = req("GET", "/api/arena/queue/status", cookie=c1)
            self.assertEqual(q1_matched["state"], "matched")
            m1 = q1_matched["matchPayload"]
            self.assertEqual(m1["exam"]["id"], m2["exam"]["id"])
            self.assertTrue(m1["isLivePvp"])

            # Live progress sync
            req("POST", "/api/arena/match/progress", {"matchId": m2["matchId"], "answeredCount": 7}, cookie=c2)
            _, _, p1 = req("POST", "/api/arena/match/progress", {"matchId": m1["matchId"], "answeredCount": 10}, cookie=c1)
            self.assertTrue(p1["tracked"])
            self.assertEqual(p1["opponentAnswered"], 7)

            # P1 submits early -> pendingOpponent = True, still receives own grading + exam
            _, _, sub1 = req("POST", "/api/arena/submit", {"matchId": m1["matchId"], "answers": {"1": "wrong"}}, cookie=c1)
            self.assertTrue(sub1["ok"])
            self.assertTrue(sub1["pendingOpponent"])
            self.assertIn("grading", sub1)

            # P2 submits -> finalizes BOTH matches head-to-head
            _, _, sub2 = req("POST", "/api/arena/submit", {"matchId": m2["matchId"], "answers": {"1": "wrong"}}, cookie=c2)
            self.assertTrue(sub2["ok"])
            self.assertFalse(sub2.get("pendingOpponent"))

            # P1 polls progress -> receives finalized result automatically!
            _, _, p1_done = req("POST", "/api/arena/match/progress", {"matchId": m1["matchId"], "answeredCount": 13}, cookie=c1)
            self.assertTrue(p1_done["finalized"])
            self.assertIsNotNone(p1_done["finalResult"])
            self.assertIn(p1_done["finalResult"]["outcome"]["outcome"], ("win", "tie_win", "draw", "tie_loss", "loss"))
        finally:
            httpd.shutdown()
            httpd.server_close()
            tmp.cleanup()

    def test_pvp_disconnect_and_match_timeout_auto_forfeit(self):
        clk = FakeClock(20000.0)
        mm = MatchmakingManager(bot_fallback_sec=60.0, ready_timeout_sec=15.0, clock=clk)
        mm.join_queue(actor_key="user:1", user_id=1, guest_key="g1", display_name="P1", tier=2, rp=250)
        mm.join_queue(actor_key="user:2", user_id=2, guest_key="g2", display_name="P2", tier=2, rp=250)

        fake_exam = {"id": "de-05", "rankTier": 2, "totalQuestions": 13}
        st = mm.poll_status("user:1", exam_picker=lambda t, u: fake_exam)
        room_id = st["roomId"]
        launch_cb = lambda rm: {
            "user:1": {"matchId": 101, "exam": fake_exam},
            "user:2": {"matchId": 102, "exam": fake_exam},
        }
        mm.respond_ready("user:1", room_id=room_id, accept=True, launch_callback=launch_cb)
        mm.respond_ready("user:2", room_id=room_id, accept=True, launch_callback=launch_cb)

        # Neither submitted yet -> False even after 200s
        clk.advance(200.0)
        self.assertFalse(mm.should_forfeit_opponent(101, "user:1"))

        # P2 polls (refreshes lastSeen), P1 submits
        mm.update_progress(102, "user:2", 5)
        mm.record_pvp_submission(
            101, "user:1", correct_count=10, duration_sec=200,
            answers={}, tab_switches=0, graded={"correctCount": 10, "scorePct": 76.9}, match_band=6.5,
        )
        clk.advance(100.0)
        self.assertFalse(mm.should_forfeit_opponent(101, "user:1"))

        # After 180s without P2 polling -> True for waiting P1, False for unsubmitted P2
        clk.advance(85.0)
        self.assertTrue(mm.should_forfeit_opponent(101, "user:1"))
        self.assertFalse(mm.should_forfeit_opponent(102, "user:2"))

        # If P2 polls again, disconnect timer resets -> False until total match >= 1200s
        mm.update_progress(102, "user:2", 7)
        self.assertFalse(mm.should_forfeit_opponent(101, "user:1"))
        clk.advance(900.0)  # total elapsed >= 1200s
        mm.update_progress(102, "user:2", 8)
        self.assertTrue(mm.should_forfeit_opponent(101, "user:1"))

    def test_http_pvp_progress_auto_forfeits_disconnected_opponent(self):
        tmp = tempfile.TemporaryDirectory()
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        cfg = AppConfig(host="127.0.0.1", port=0, data_dir=tmp.name, static_root=root, quiet_logs=True)
        httpd = create_http_server(cfg)
        port = httpd.server_address[1]
        t = threading.Thread(target=httpd.serve_forever, daemon=True)
        t.start()

        def req(method, path, body=None, cookie=None):
            data = json.dumps(body).encode("utf-8") if body is not None else None
            headers = {"Content-Type": "application/json"}
            if cookie:
                headers["Cookie"] = cookie
            r = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data, headers=headers, method=method)
            try:
                with urllib.request.urlopen(r, timeout=8) as resp:
                    return resp.status, resp.headers, json.loads(resp.read().decode("utf-8"))
            except urllib.error.HTTPError as e:
                return e.code, e.headers, json.loads(e.read().decode("utf-8"))

        try:
            _, h1, _ = req("POST", "/api/auth/register", {"email": "forf1@test.com", "password": "password123", "displayName": "Waiter"})
            _, h2, _ = req("POST", "/api/auth/register", {"email": "forf2@test.com", "password": "password123", "displayName": "Leaver"})
            c1 = h1.get("Set-Cookie").split(";")[0]
            c2 = h2.get("Set-Cookie").split(";")[0]

            req("POST", "/api/arena/queue/join", {"mode": "ranked"}, cookie=c1)
            req("POST", "/api/arena/queue/join", {"mode": "ranked"}, cookie=c2)
            _, _, q1 = req("GET", "/api/arena/queue/status", cookie=c1)
            room_id = q1["roomId"]
            req("POST", "/api/arena/ready", {"roomId": room_id, "accept": True}, cookie=c1)
            req("POST", "/api/arena/ready", {"roomId": room_id, "accept": True}, cookie=c2)
            _, _, q1_m = req("GET", "/api/arena/queue/status", cookie=c1)
            m1 = q1_m["matchPayload"]

            # P1 submits -> waiting for P2
            _, _, sub1 = req("POST", "/api/arena/submit", {"matchId": m1["matchId"], "answers": {"1": "wrong"}}, cookie=c1)
            self.assertTrue(sub1["pendingOpponent"])

            # Simulate P2 disconnecting > 180s ago
            lroom = httpd.matchmaker.get_live_room_for_match(m1["matchId"])
            for k, p in lroom.players.items():
                if not p["submitted"]:
                    p["lastSeen"] -= 200.0

            # P1 polls progress -> auto-forfeit finalizes cleanly!
            _, _, prog = req("POST", "/api/arena/match/progress", {"matchId": m1["matchId"], "answeredCount": 13}, cookie=c1)
            self.assertTrue(prog["finalized"])
            self.assertIsNotNone(prog["finalResult"])
            self.assertTrue(prog["finalResult"]["opponent"]["forfeited"])
            self.assertEqual(prog["finalResult"]["opponent"]["durationSec"], 1200)
            self.assertEqual(prog["finalResult"]["opponent"]["correctCount"], 0)
        finally:
            httpd.shutdown()
            httpd.server_close()
            tmp.cleanup()

    def test_course_progress_state_sync_and_merge(self):
        from backend.db import merge_vocab_states, sanitize_vocab_state

        # Backward compatibility when absent
        s0 = sanitize_vocab_state({"deck": []})
        self.assertEqual(s0["courseProgress"], {})

        # Merge keeps higher currentDay, or newer updatedAt on tie, and unions completedDays
        cloud = {
            "deck": [],
            "courseProgress": {
                "b45": {"mode": "full", "topics": [], "totalDays": 120, "currentDay": 5, "completedDays": [1, 2, 3, 4], "updatedAt": 1000},
                "b6": {"mode": "topics", "topics": ["Health"], "totalDays": 40, "currentDay": 3, "completedDays": [1, 2], "updatedAt": 2000},
            },
        }
        local = {
            "deck": [],
            "courseProgress": {
                "b45": {"mode": "full", "topics": [], "totalDays": 120, "currentDay": 8, "completedDays": [5, 6, 7], "updatedAt": 900},
                "b6": {"mode": "topics", "topics": ["Health", "Work"], "totalDays": 40, "currentDay": 3, "completedDays": [2], "updatedAt": 3000},
            },
        }
        merged = merge_vocab_states(cloud, local)
        self.assertEqual(merged["courseProgress"]["b45"]["currentDay"], 8)
        self.assertEqual(merged["courseProgress"]["b45"]["completedDays"], [1, 2, 3, 4, 5, 6, 7])
        self.assertEqual(merged["courseProgress"]["b6"]["topics"], ["Health", "Work"])
        self.assertEqual(merged["courseProgress"]["b6"]["updatedAt"], 3000)


if __name__ == "__main__":
    unittest.main()
