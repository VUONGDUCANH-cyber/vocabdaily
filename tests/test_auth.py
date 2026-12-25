import os
import tempfile
import unittest

from backend.db import Database
from backend.auth import (
    AuthError,
    format_cookie,
    hash_password,
    hash_token,
    issue_session,
    parse_cookies,
    verify_google_id_token,
    verify_password,
)


class TestAuth(unittest.TestCase):
    def test_password_hash_roundtrip(self):
        h = hash_password("Secret123!")
        self.assertTrue(verify_password("Secret123!", h))
        self.assertFalse(verify_password("wrong", h))
        self.assertFalse(verify_password("Secret123!", "malformed"))

    def test_cookie_helpers(self):
        c = format_cookie("vd_session", "abc", max_age=3600, secure=True)
        self.assertIn("HttpOnly", c)
        self.assertIn("SameSite=Lax", c)
        self.assertIn("Secure", c)
        parsed = parse_cookies("foo=1; vd_session=abc; theme=mochi")
        self.assertEqual(parsed["vd_session"], "abc")
        self.assertEqual(parse_cookies(None), {})

    def test_issue_session_persists_hashed_token(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "auth.db"))
            try:
                user = db.create_user("u@test.com", hash_password("123456"), "User")
                raw = issue_session(db, user["id"], ttl_seconds=600)
                self.assertGreaterEqual(len(raw), 32)
                found = db.get_user_by_session_hash(hash_token(raw))
                self.assertEqual(found["id"], user["id"])
            finally:
                db.close()

    def test_google_token_verification_checks_aud_iss_and_verified(self):
        valid_payload = {
            "iss": "https://accounts.google.com",
            "aud": "client-123.apps.googleusercontent.com",
            "sub": "google-uid-99",
            "email": "Learner@Gmail.com",
            "email_verified": "true",
            "name": "Minh",
        }
        info = verify_google_id_token(
            "tok",
            "client-123.apps.googleusercontent.com",
            fetcher=lambda _: valid_payload,
        )
        self.assertEqual(info["email"], "learner@gmail.com")
        self.assertEqual(info["sub"], "google-uid-99")
        self.assertEqual(info["name"], "Minh")

        with self.assertRaises(AuthError):
            verify_google_id_token("tok", "wrong-client", fetcher=lambda _: valid_payload)

        unverified = dict(valid_payload, email_verified="false")
        with self.assertRaises(AuthError):
            verify_google_id_token(
                "tok",
                "client-123.apps.googleusercontent.com",
                fetcher=lambda _: unverified,
            )

    def test_google_token_rejects_expired_exp_and_invalid_issuer(self):
        expired = {
            "iss": "https://accounts.google.com",
            "aud": "client-123",
            "sub": "g-1",
            "email": "a@gmail.com",
            "email_verified": "true",
            "exp": "100",
        }
        with self.assertRaises(AuthError):
            verify_google_id_token("tok", "client-123", fetcher=lambda _: expired)

        bad_iss = dict(expired, iss="https://evil.example.com", exp="9999999999")
        with self.assertRaises(AuthError):
            verify_google_id_token("tok", "client-123", fetcher=lambda _: bad_iss)

    def test_password_reset_code_roundtrip_and_single_use(self):
        tmp = tempfile.TemporaryDirectory()
        db = None
        try:
            db = Database(os.path.join(tmp.name, "test.db"))
            u = db.create_user("reset@test.com", hash_password("oldpass123"), "Reset User")
            code_h = hash_token("654321")
            db.create_password_reset_code(u["id"], code_h, ttl_sec=900)
            # Wrong code rejected
            self.assertFalse(db.consume_password_reset_code("reset@test.com", hash_token("000000"), hash_password("newpass123")))
            # Correct code succeeds and updates password
            self.assertTrue(db.consume_password_reset_code("reset@test.com", code_h, hash_password("newpass123")))
            # Single-use: replay fails
            self.assertFalse(db.consume_password_reset_code("reset@test.com", code_h, hash_password("another123")))
            u_after = db.get_user_by_email("reset@test.com")
            self.assertTrue(verify_password("newpass123", u_after["passwordHash"]))
        finally:
            db.close()
            tmp.cleanup()


if __name__ == "__main__":
    unittest.main()
