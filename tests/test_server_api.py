import contextlib
import gzip
import http.client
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
    from backend.auth import hash_password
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
            admin_password_hash=hash_password("TestAdminPass!999"),
            admin_password_override=True,
            admin_support_key="test-support-key-xyz",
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

    def test_google_login_links_existing_email_for_passwordless_relogin(self):
        st_reg, _, raw_reg = self._req(
            "POST",
            "/api/auth/register",
            {"email": "guser@gmail.com", "password": "userPassword123"},
        )
        self.assertEqual(st_reg, 200)
        reg_uid = json.loads(raw_reg)["user"]["id"]

        st, hdrs, raw = self._req("POST", "/api/auth/google", {"credential": "fake-google-jwt"})
        self.assertEqual(st, 200)
        self.assertEqual(json.loads(raw)["user"]["id"], reg_uid)
        self.assertIn("vd_session=", hdrs.get("Set-Cookie") or "")

        # Signing in a second time via Google works without password
        st2, _, raw2 = self._req("POST", "/api/auth/google", {"credential": "fake-google-jwt"})
        self.assertEqual(st2, 200)
        self.assertEqual(json.loads(raw2)["user"]["id"], reg_uid)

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

    def test_admin_panel_rbac_pro_ban_and_delete_flow(self):
        # 1. /admin page is served with XSS-safe escaping
        st_page, _, raw_page = self._req("GET", "/admin")
        self.assertEqual(st_page, 200)
        self.assertIn("Bảng điều khiển Admin", raw_page)
        self.assertIn("function esc(", raw_page)

        # 2. Create a regular user with 2 saved words and 1 AI scan
        st_reg, hdrs_reg, raw_reg = self._req(
            "POST",
            "/api/auth/register",
            {
                "email": "learner_rbac@example.com",
                "password": "UserPass123!",
                "displayName": "Hoc Vien Test",
            },
        )
        self.assertEqual(st_reg, 200)
        reg_user = json.loads(raw_reg)["user"]
        user_id = reg_user["id"]
        user_cookie = hdrs_reg.get("Set-Cookie").split(";")[0]
        self.assertEqual(reg_user["role"], "user")
        self.assertEqual(reg_user["plan"], "free")
        self.assertFalse(reg_user["isBanned"])

        st_put, _, _ = self._req(
            "PUT",
            "/api/vocab/state",
            {
                "deck": [
                    {"id": 1, "word": "resilient", "meaning": "kiên cường"},
                    {"id": 2, "word": "catalyst", "meaning": "chất xúc tác"},
                ],
                "streakCount": 2,
                "writingHistory": [],
            },
            headers={"Cookie": user_cookie},
        )
        self.assertEqual(st_put, 200)

        st_ai, _, _ = self._req(
            "POST",
            "/api/ai/generate",
            {"userPrompt": "word: resilient", "systemPrompt": "JSON", "responseSchema": {"type": "OBJECT"}},
            headers={"Cookie": user_cookie},
        )
        self.assertEqual(st_ai, 200)

        # 3. Non-admin user is rejected from all admin endpoints
        st_non_admin_login, _, _ = self._req(
            "POST",
            "/api/admin/login",
            {"email": "learner_rbac@example.com", "password": "UserPass123!"},
        )
        self.assertEqual(st_non_admin_login, 403)

        st_non_admin_me, _, _ = self._req("GET", "/api/admin/me", headers={"Cookie": user_cookie})
        self.assertEqual(st_non_admin_me, 401)

        st_non_admin_ov, _, _ = self._req("GET", "/api/admin/overview", headers={"Cookie": user_cookie})
        self.assertEqual(st_non_admin_ov, 401)

        st_non_admin_plan, _, _ = self._req(
            "POST",
            "/api/admin/users/plan",
            {"userId": user_id, "plan": "pro"},
            headers={"Cookie": user_cookie},
        )
        self.assertEqual(st_non_admin_plan, 401)

        # 4. Seeded Admin logs in with test-injected credentials
        st_admin_login, hdrs_admin, raw_admin = self._req(
            "POST",
            "/api/admin/login",
            {"email": "thcsphqducanh28@gmail.com", "password": "TestAdminPass!999"},
        )
        self.assertEqual(st_admin_login, 200)
        admin_user = json.loads(raw_admin)["user"]
        admin_id = admin_user["id"]
        self.assertEqual(admin_user["role"], "admin")
        self.assertEqual(admin_user["plan"], "pro")
        admin_cookie = hdrs_admin.get("Set-Cookie").split(";")[0]

        st_me, _, raw_me = self._req("GET", "/api/admin/me", headers={"Cookie": admin_cookie})
        self.assertEqual(st_me, 200)
        self.assertEqual(json.loads(raw_me)["user"]["id"], admin_id)

        # Admin session cookie also grants access to support tickets API
        st_tix, _, _ = self._req("GET", "/api/admin/support/tickets", headers={"Cookie": admin_cookie})
        self.assertEqual(st_tix, 200)

        # 5. Overview reports accurate KPIs, wordCount, and aiUsedToday
        st_ov, _, raw_ov = self._req("GET", "/api/admin/overview", headers={"Cookie": admin_cookie})
        self.assertEqual(st_ov, 200)
        ov = json.loads(raw_ov)
        self.assertEqual(ov["dailyLimits"]["pro"], 50)
        self.assertEqual(ov["dailyLimits"]["admin"], 500)
        self.assertEqual(ov["summary"]["totalUsers"], 2)
        self.assertEqual(ov["summary"]["proUsers"], 1)
        self.assertEqual(ov["summary"]["totalWords"], 2)
        self.assertEqual(ov["summary"]["totalAiUsedToday"], 1)
        learner_row = next(u for u in ov["users"] if u["id"] == user_id)
        self.assertEqual(learner_row["wordCount"], 2)
        self.assertEqual(learner_row["aiUsedToday"], 1)

        # Search filter works
        st_search, _, raw_search = self._req(
            "GET",
            "/api/admin/overview?search=learner_rbac&plan=free&status=active",
            headers={"Cookie": admin_cookie},
        )
        self.assertEqual(st_search, 200)
        self.assertEqual(len(json.loads(raw_search)["users"]), 1)

        # 6. Grant Pro -> AI limit upgrades to 50; Revoke Pro -> back to free limit
        st_pro, _, raw_pro = self._req(
            "POST",
            "/api/admin/users/plan",
            {"userId": user_id, "plan": "pro"},
            headers={"Cookie": admin_cookie},
        )
        self.assertEqual(st_pro, 200)
        self.assertEqual(json.loads(raw_pro)["user"]["plan"], "pro")

        _, _, raw_cfg_pro = self._req("GET", "/api/config", headers={"Cookie": user_cookie})
        cfg_pro = json.loads(raw_cfg_pro)
        self.assertEqual(cfg_pro["user"]["plan"], "pro")
        self.assertEqual(cfg_pro["dailyAiLimit"], 50)
        self.assertEqual(cfg_pro["quota"]["limit"], 50)

        st_free, _, raw_free = self._req(
            "POST",
            "/api/admin/users/plan",
            {"userId": user_id, "plan": "free"},
            headers={"Cookie": admin_cookie},
        )
        self.assertEqual(st_free, 200)
        self.assertEqual(json.loads(raw_free)["user"]["plan"], "free")
        _, _, raw_cfg_free = self._req("GET", "/api/config", headers={"Cookie": user_cookie})
        self.assertEqual(json.loads(raw_cfg_free)["dailyAiLimit"], self.httpd.config.daily_ai_limit)

        # 7. Self-ban & self-delete are rejected with 400 CANNOT_MODIFY_SELF
        st_self_ban, _, raw_self_ban = self._req(
            "POST",
            "/api/admin/users/ban",
            {"userId": admin_id, "isBanned": True},
            headers={"Cookie": admin_cookie},
        )
        self.assertEqual(st_self_ban, 400)
        self.assertEqual(json.loads(raw_self_ban)["code"], "CANNOT_MODIFY_SELF")

        st_self_del, _, raw_self_del = self._req(
            "POST",
            "/api/admin/users/delete",
            {"userId": admin_id},
            headers={"Cookie": admin_cookie},
        )
        self.assertEqual(st_self_del, 400)
        self.assertEqual(json.loads(raw_self_del)["code"], "CANNOT_MODIFY_SELF")

        # 8. Ban user -> existing session invalidated immediately & login returns 403 ACCOUNT_BANNED
        st_ban, _, raw_ban = self._req(
            "POST",
            "/api/admin/users/ban",
            {"userId": user_id, "isBanned": True},
            headers={"Cookie": admin_cookie},
        )
        self.assertEqual(st_ban, 200)
        self.assertTrue(json.loads(raw_ban)["user"]["isBanned"])

        st_state_banned, _, _ = self._req("GET", "/api/vocab/state", headers={"Cookie": user_cookie})
        self.assertEqual(st_state_banned, 401)

        st_login_banned, _, raw_login_banned = self._req(
            "POST",
            "/api/auth/login",
            {"email": "learner_rbac@example.com", "password": "UserPass123!"},
        )
        self.assertEqual(st_login_banned, 403)
        self.assertEqual(json.loads(raw_login_banned)["code"], "ACCOUNT_BANNED")

        # 9. Unban user -> login works again
        st_unban, _, raw_unban = self._req(
            "POST",
            "/api/admin/users/ban",
            {"userId": user_id, "isBanned": False},
            headers={"Cookie": admin_cookie},
        )
        self.assertEqual(st_unban, 200)
        self.assertFalse(json.loads(raw_unban)["user"]["isBanned"])

        st_login_ok, _, _ = self._req(
            "POST",
            "/api/auth/login",
            {"email": "learner_rbac@example.com", "password": "UserPass123!"},
        )
        self.assertEqual(st_login_ok, 200)

        # 10. Delete user -> removed from DB & login fails
        st_del, _, raw_del = self._req(
            "POST",
            "/api/admin/users/delete",
            {"userId": user_id},
            headers={"Cookie": admin_cookie},
        )
        self.assertEqual(st_del, 200)
        self.assertTrue(json.loads(raw_del)["ok"])

        st_login_gone, _, _ = self._req(
            "POST",
            "/api/auth/login",
            {"email": "learner_rbac@example.com", "password": "UserPass123!"},
        )
        self.assertEqual(st_login_gone, 401)

    def test_gzip_cache_busting_pwa_routes_and_mascot_budget(self):
        # 1. Gzip compression with raw byte decompression
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        try:
            conn.request("GET", "/static/app.js", headers={"Accept-Encoding": "gzip"})
            resp = conn.getresponse()
            raw_gz = resp.read()
            self.assertEqual(resp.status, 200)
            self.assertEqual(resp.getheader("Content-Encoding"), "gzip")
            self.assertIn("Accept-Encoding", resp.getheader("Vary") or "")
            decompressed = gzip.decompress(raw_gz).decode("utf-8")
            self.assertIn("VocabAudioEngine", decompressed)
        finally:
            conn.close()

        # 2. Index HTML injects ?v=<hash> cache-busting params
        st_idx, _, html_idx = self._req("GET", "/")
        self.assertEqual(st_idx, 200)
        self.assertRegex(html_idx, r'/static/app\.css\?v=[0-9a-f]{8}')
        self.assertRegex(html_idx, r'/static/app\.js\?v=[0-9a-f]{8}')
        self.assertRegex(html_idx, r'/static/audio_fallback\.js\?v=[0-9a-f]{8}')

        # 3. PWA static routes (/static/manifest.json, /static/sw.js, /static/audio_fallback.js)
        st_man, h_man, raw_man = self._req("GET", "/static/manifest.json")
        self.assertEqual(st_man, 200)
        self.assertIn("manifest+json", h_man.get("Content-Type") or "")
        self.assertEqual(json.loads(raw_man)["short_name"], "VocabDaily")

        st_sw, h_sw, raw_sw = self._req("GET", "/static/sw.js")
        self.assertEqual(st_sw, 200)
        self.assertEqual(h_sw.get("Service-Worker-Allowed"), "/")
        self.assertEqual(h_sw.get("Cache-Control"), "no-cache")
        self.assertIn("vocabdaily-shell-v1", raw_sw)

        st_aud, _, raw_aud = self._req("GET", "/static/audio_fallback.js")
        self.assertEqual(st_aud, 200)
        self.assertIn("VocabAudioEngine", raw_aud)

        # 4. Versioned static asset gets immutable Cache-Control
        st_ver, h_ver, _ = self._req("GET", "/static/app.js?v=test123")
        self.assertEqual(st_ver, 200)
        cc_ver = h_ver.get("Cache-Control") or ""
        self.assertIn("immutable", cc_ver)
        self.assertIn("max-age=31536000", cc_ver)

        # 5. Optimized mascot images total size < 250 KB
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        mascot_dir = os.path.join(root, "static", "mascot")
        total_mascot_bytes = sum(
            os.path.getsize(os.path.join(mascot_dir, fn))
            for fn in os.listdir(mascot_dir)
            if os.path.isfile(os.path.join(mascot_dir, fn))
        )
        self.assertLess(total_mascot_bytes, 250 * 1024, f"Mascot assets too large: {total_mascot_bytes} bytes")


if __name__ == "__main__":
    unittest.main()
