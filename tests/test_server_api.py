import contextlib
import json
import os
import socket
import tempfile
import threading
import unittest
import urllib.error
import urllib.request


@contextlib.contextmanager
def _guard_default_port_during_import():
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    bound = False
    try:
        sock.bind(("127.0.0.1", 8080))
        sock.listen(1)
        bound = True
    except OSError:
        pass
    try:
        yield
    finally:
        if bound:
            sock.close()


with _guard_default_port_during_import():
    from server import AppConfig, create_http_server


class TestServerApi(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        cfg = AppConfig(
            host="127.0.0.1",
            port=0,
            data_dir=self.tmp.name,
            static_root=root,
            gemini_api_key="TEST_SERVER_KEY",
            gemini_model="gemini-3.5-flash-lite",
            daily_ai_limit=2,
            google_client_id="client-xyz.apps.googleusercontent.com",
            secret_salt="test-salt-123",
        )
        self.httpd = create_http_server(
            cfg,
            ai_transport=lambda u, h, b: (
                200,
                {"candidates": [{"content": {"parts": [{"text": '{"ok":true}'}]}}]},
            ),
            google_token_fetcher=lambda tok: {
                "iss": "https://accounts.google.com",
                "aud": "client-xyz.apps.googleusercontent.com",
                "sub": "gsub-42",
                "email": "guser@gmail.com",
                "email_verified": "true",
                "name": "Google Learner",
            },
        )
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.tmp.cleanup()

    def _req(self, method, path, body=None, headers=None):
        data = (
            json.dumps(body).encode("utf-8")
            if isinstance(body, (dict, list))
            else body
        )
        hdrs = {"Content-Type": "application/json"} if data is not None else {}
        if headers:
            hdrs.update(headers)
        req = urllib.request.Request(
            f"http://127.0.0.1:{self.port}{path}",
            data=data,
            headers=hdrs,
            method=method,
        )
        try:
            with urllib.request.urlopen(req) as resp:
                return resp.status, resp.headers, resp.read().decode("utf-8")
        except urllib.error.HTTPError as e:
            with e:
                return e.code, e.headers, e.read().decode("utf-8")

    def test_static_blocks_sensitive_files(self):
        st_home, hdrs, html = self._req("GET", "/")
        self.assertEqual(st_home, 200)
        self.assertIn("VOCAB", html)
        self.assertEqual(hdrs.get("X-Content-Type-Options"), "nosniff")

        st_health, _, hbody = self._req("GET", "/healthz")
        self.assertEqual(st_health, 200)
        self.assertTrue(json.loads(hbody)["ok"])

        for blocked in [
            "/.env",
            "/server.py",
            "/taskly_server_data.json",
            "/vocabdaily.db",
            "/data/vocabdaily.db",
            "/backend/db.py",
        ]:
            st, _, _ = self._req("GET", blocked)
            self.assertEqual(st, 404, f"Expected 404 for {blocked}")

    def test_static_assets_served_and_traversal_blocked(self):
        st_css, h_css, body_css = self._req("GET", "/static/app.css")
        self.assertEqual(st_css, 200)
        self.assertIn("text/css", h_css.get("Content-Type"))
        self.assertEqual(h_css.get("X-Content-Type-Options"), "nosniff")
        self.assertIn("--", body_css)

        st_js, h_js, _ = self._req("GET", "/static/app.js")
        self.assertEqual(st_js, 200)
        self.assertIn("application/javascript", h_js.get("Content-Type"))
        self.assertEqual(h_js.get("X-Content-Type-Options"), "nosniff")

        st_decks, h_decks, _ = self._req("GET", "/static/starter_decks.json")
        self.assertEqual(st_decks, 200)
        self.assertIn("application/json", h_decks.get("Content-Type"))
        self.assertEqual(h_decks.get("X-Content-Type-Options"), "nosniff")

        for blocked in [
            "/static/",
            "/static/x",
            "/static/../server.py",
            "/static/%2e%2e/server.py",
            "/static/app.js/x",
            "/static/app.js/../../server.py",
        ]:
            st, _, _ = self._req("GET", blocked)
            self.assertEqual(st, 404, f"Expected 404 for {blocked}")

    def test_config_never_leaks_api_key_and_sets_guest_cookie(self):
        st, hdrs, raw = self._req("GET", "/api/config")
        self.assertEqual(st, 200)
        self.assertNotIn("TEST_SERVER_KEY", raw)
        cfg = json.loads(raw)
        self.assertTrue(cfg["aiServerAvailable"])
        self.assertEqual(cfg["dailyAiLimit"], 2)
        self.assertIn("vd_guest=", hdrs.get("Set-Cookie") or "")

    def test_two_users_isolated_login_merge_and_logout(self):
        st, hdrs1, _ = self._req(
            "POST",
            "/api/auth/register",
            {
                "email": "u1@test.com",
                "password": "password123",
                "displayName": "User 1",
                "localState": {
                    "deck": [{"id": 1, "word": "apple", "meaning": "táo", "mastery": 3}],
                    "streakCount": 2,
                    "writingHistory": [],
                },
            },
        )
        self.assertEqual(st, 200)
        cookie1 = hdrs1.get("Set-Cookie").split(";")[0]

        st2, hdrs2, _ = self._req(
            "POST",
            "/api/auth/register",
            {"email": "u2@test.com", "password": "password123", "displayName": "User 2"},
        )
        self.assertEqual(st2, 200)
        cookie2 = hdrs2.get("Set-Cookie").split(";")[0]

        _, _, s2_raw = self._req("GET", "/api/vocab/state", headers={"Cookie": cookie2})
        self.assertEqual(json.loads(s2_raw)["state"]["deck"], [])

        # Login User 1 from a second device with a new local word -> merges with cloud
        st_login, hdrs_login, login_raw = self._req(
            "POST",
            "/api/auth/login",
            {
                "email": "u1@test.com",
                "password": "password123",
                "localState": {
                    "deck": [{"id": 9, "word": "banana", "meaning": "chuối", "mastery": 2}],
                    "streakCount": 5,
                    "writingHistory": [],
                },
            },
        )
        self.assertEqual(st_login, 200)
        merged_words = {w["word"] for w in json.loads(login_raw)["state"]["deck"]}
        self.assertEqual(merged_words, {"apple", "banana"})

        # Forged cookie rejected
        st_forged, _, _ = self._req(
            "GET", "/api/vocab/state", headers={"Cookie": "vd_session=forged_token"}
        )
        self.assertEqual(st_forged, 401)

        # Logout invalidates session1
        st_out, _, _ = self._req("POST", "/api/auth/logout", body={}, headers={"Cookie": cookie1})
        self.assertEqual(st_out, 200)
        st_after, _, _ = self._req("GET", "/api/vocab/state", headers={"Cookie": cookie1})
        self.assertEqual(st_after, 401)

    def test_google_login_endpoint(self):
        st, hdrs, raw = self._req(
            "POST",
            "/api/auth/google",
            {
                "credential": "fake-google-jwt",
                "localState": {
                    "deck": [{"id": 1, "word": "flourishing", "meaning": "thịnh vượng", "mastery": 4}],
                    "dailyGoal": 30,
                },
            },
        )
        self.assertEqual(st, 200)
        self.assertIn("vd_session=", hdrs.get("Set-Cookie") or "")
        body = json.loads(raw)
        self.assertEqual(body["user"]["email"], "guser@gmail.com")
        self.assertEqual(len(body["state"]["deck"]), 1)
        self.assertEqual(body["state"]["dailyGoal"], 30)

    def test_non_finite_json_infinity_rejected_with_400(self):
        _, hdrs, _ = self._req(
            "POST",
            "/api/auth/register",
            {"email": "inf@test.com", "password": "password123"},
        )
        cookie = hdrs.get("Set-Cookie").split(";")[0]
        st, _, raw = self._req(
            "PUT",
            "/api/vocab/state",
            body=b'{"deck": [], "dailyGoal": Infinity}',
            headers={"Content-Type": "application/json", "Cookie": cookie},
        )
        self.assertEqual(st, 400)
        self.assertEqual(json.loads(raw)["code"], "INVALID_JSON")

    def test_ai_generate_enforces_guest_quota(self):
        _, hdrs, _ = self._req("GET", "/api/config")
        guest_cookie = hdrs.get("Set-Cookie").split(";")[0]
        payload = {
            "userPrompt": "word: echo",
            "systemPrompt": "JSON",
            "responseSchema": {"type": "OBJECT"},
        }
        st1, _, _ = self._req("POST", "/api/ai/generate", payload, headers={"Cookie": guest_cookie})
        st2, _, _ = self._req("POST", "/api/ai/generate", payload, headers={"Cookie": guest_cookie})
        st3, _, err3 = self._req("POST", "/api/ai/generate", payload, headers={"Cookie": guest_cookie})
        self.assertEqual((st1, st2, st3), (200, 200, 429))
        self.assertEqual(json.loads(err3)["code"], "QUOTA_EXCEEDED")

    def test_oversized_body_returns_413(self):
        huge = b"x" * (524288 + 100)
        st, _, _ = self._req(
            "POST",
            "/api/ai/generate",
            body=huge,
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st, 413)

    def test_xff_spoofing_cannot_bypass_guest_ai_quota_when_trust_proxy_false(self):
        payload = {
            "userPrompt": "word: echo",
            "systemPrompt": "JSON",
            "responseSchema": {"type": "OBJECT"},
        }
        st1, _, _ = self._req("POST", "/api/ai/generate", payload, headers={"X-Forwarded-For": "1.1.1.1"})
        st2, _, _ = self._req("POST", "/api/ai/generate", payload, headers={"X-Forwarded-For": "2.2.2.2"})
        st3, _, _ = self._req("POST", "/api/ai/generate", payload, headers={"X-Forwarded-For": "3.3.3.3"})
        self.assertEqual((st1, st2, st3), (200, 200, 429))

    def test_put_vocab_state_requires_auth_validates_deck_list_and_isolates_users(self):
        st_unauth, _, _ = self._req("PUT", "/api/vocab/state", {"deck": []})
        self.assertEqual(st_unauth, 401)

        _, hdrs1, _ = self._req(
            "POST",
            "/api/auth/register",
            {
                "email": "p1@test.com",
                "password": "password123",
                "localState": {"deck": [{"id": 1, "word": "keepme", "meaning": "giữ"}]},
            },
        )
        c1 = hdrs1.get("Set-Cookie").split(";")[0]

        # Partial PUT omitting "deck" must be rejected with 400 and preserve existing deck
        st_bad, _, _ = self._req("PUT", "/api/vocab/state", {"streakCount": 9}, headers={"Cookie": c1})
        self.assertEqual(st_bad, 400)
        _, _, after_bad = self._req("GET", "/api/vocab/state", headers={"Cookie": c1})
        self.assertEqual(len(json.loads(after_bad)["state"]["deck"]), 1)

        # User 2 PUT only updates User 2, never User 1
        _, hdrs2, _ = self._req(
            "POST",
            "/api/auth/register",
            {"email": "p2@test.com", "password": "password123"},
        )
        c2 = hdrs2.get("Set-Cookie").split(";")[0]
        st_put2, _, _ = self._req(
            "PUT",
            "/api/vocab/state",
            {"deck": [{"id": 1, "word": "other", "meaning": "khác"}]},
            headers={"Cookie": c2},
        )
        self.assertEqual(st_put2, 200)
        _, _, u1_check = self._req("GET", "/api/vocab/state", headers={"Cookie": c1})
        self.assertEqual(json.loads(u1_check)["state"]["deck"][0]["word"], "keepme")

        # PUT dailyGoal and dailyLog persists and returns via GET
        st_daily, _, _ = self._req(
            "PUT",
            "/api/vocab/state",
            {
                "deck": [{"id": 1, "word": "other", "meaning": "khác"}],
                "dailyGoal": 30,
                "dailyLog": {"2026-12-16": {"reviewed": 12, "correct": 10}},
            },
            headers={"Cookie": c2},
        )
        self.assertEqual(st_daily, 200)
        _, _, u2_check = self._req("GET", "/api/vocab/state", headers={"Cookie": c2})
        u2_state = json.loads(u2_check)["state"]
        self.assertEqual(u2_state["dailyGoal"], 30)
        self.assertEqual(u2_state["dailyLog"]["2026-12-16"], {"reviewed": 12, "correct": 10})

    def test_google_login_blocks_silent_takeover_of_password_account(self):
        self._req(
            "POST",
            "/api/auth/register",
            {"email": "guser@gmail.com", "password": "attackerPassword"},
        )
        st, _, raw = self._req("POST", "/api/auth/google", {"credential": "fake-google-jwt"})
        self.assertEqual(st, 409)
        self.assertIn("mật khẩu", json.loads(raw)["error"].lower())

    def test_profile_update_requires_auth_and_persists_name_and_avatar(self):
        st_unauth, _, _ = self._req("PUT", "/api/auth/profile", {"displayName": "Hacker"})
        self.assertEqual(st_unauth, 401)

        st_reg, hdrs, raw_reg = self._req(
            "POST",
            "/api/auth/register",
            {"email": "prof@test.com", "password": "password123", "displayName": "Old Name"},
        )
        self.assertEqual(st_reg, 200)
        user_obj = json.loads(raw_reg)["user"]
        self.assertGreater(user_obj["createdAt"], 0)
        self.assertEqual(user_obj["plan"], "free")
        cookie = hdrs.get("Set-Cookie").split(";")[0]

        st_bad_name, _, _ = self._req("PUT", "/api/auth/profile", {"displayName": "   "}, headers={"Cookie": cookie})
        self.assertEqual(st_bad_name, 400)

        st_bad_av, _, _ = self._req(
            "PUT",
            "/api/auth/profile",
            {"avatarUrl": "javascript:alert(1)"},
            headers={"Cookie": cookie},
        )
        self.assertEqual(st_bad_av, 400)

        sample_img = "data:image/jpeg;base64,/9j/4AAQSkZJRg=="
        st_ok, _, raw_ok = self._req(
            "PUT",
            "/api/auth/profile",
            {"displayName": "Duc Anh", "avatarUrl": sample_img},
            headers={"Cookie": cookie},
        )
        self.assertEqual(st_ok, 200)
        updated = json.loads(raw_ok)["user"]
        self.assertEqual(updated["displayName"], "Duc Anh")
        self.assertEqual(updated["avatarUrl"], sample_img)

        _, _, cfg_raw = self._req("GET", "/api/config", headers={"Cookie": cookie})
        cfg_user = json.loads(cfg_raw)["user"]
        self.assertEqual(cfg_user["displayName"], "Duc Anh")
        self.assertEqual(cfg_user["avatarUrl"], sample_img)

    def test_support_tickets_and_admin_complaint_flow(self):
        # User submits a support ticket
        st_create, hdrs_create, raw_create = self._req(
            "POST",
            "/api/support/tickets",
            {
                "category": "bug",
                "contactEmail": "learner@example.com",
                "subject": "Lỗi không phát âm",
                "message": "Khi bấm vào đáp án bài nghe tôi chưa nghe thấy âm thanh.",
            },
        )
        self.assertEqual(st_create, 201)
        created = json.loads(raw_create)["ticket"]
        ticket_id = created["id"]
        self.assertEqual(created["status"], "open")
        guest_cookie = hdrs_create.get("Set-Cookie").split(";")[0]

        # User can see their own ticket
        st_list, _, raw_list = self._req("GET", "/api/support/tickets", headers={"Cookie": guest_cookie})
        self.assertEqual(st_list, 200)
        self.assertEqual(len(json.loads(raw_list)["tickets"]), 1)

        # Admin page is served
        st_page, _, raw_page = self._req("GET", "/admin/support")
        self.assertEqual(st_page, 200)
        self.assertIn("Trang quản lý khiếu nại", raw_page)

        # Admin API rejects missing/wrong key
        st_no_key, _, _ = self._req("GET", "/api/admin/support/tickets")
        self.assertEqual(st_no_key, 401)
        st_bad_key, _, _ = self._req("GET", "/api/admin/support/tickets", headers={"X-Admin-Key": "wrong-key"})
        self.assertEqual(st_bad_key, 401)

        # Admin API lists tickets and updates status + reply with valid key
        admin_key = self.httpd.config.admin_support_key
        st_admin_list, _, raw_admin = self._req("GET", "/api/admin/support/tickets", headers={"X-Admin-Key": admin_key})
        self.assertEqual(st_admin_list, 200)
        self.assertEqual(json.loads(raw_admin)["counts"]["open"], 1)

        st_upd, _, raw_upd = self._req(
            "POST",
            "/api/admin/support/tickets/update",
            {"id": ticket_id, "status": "resolved", "adminReply": "Đã kiểm tra và khắc phục âm thanh."},
            headers={"X-Admin-Key": admin_key},
        )
        self.assertEqual(st_upd, 200)
        self.assertEqual(json.loads(raw_upd)["ticket"]["status"], "resolved")

        # User sees admin reply and updated status
        _, _, raw_after = self._req("GET", "/api/support/tickets?status=resolved", headers={"Cookie": guest_cookie})
        resolved_tickets = json.loads(raw_after)["tickets"]
        self.assertEqual(len(resolved_tickets), 1)
        self.assertIn("khắc phục", resolved_tickets[0]["adminReply"])


if __name__ == "__main__":
    unittest.main()
