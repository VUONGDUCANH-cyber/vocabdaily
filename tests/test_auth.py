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


if __name__ == "__main__":
    unittest.main()
