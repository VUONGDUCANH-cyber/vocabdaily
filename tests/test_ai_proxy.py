import os
import tempfile
import unittest

from backend.db import Database
from backend.ai_proxy import (
    FreePoolConfig,
    InMemoryQuotaStore,
    MAX_PROMPT_CHARS,
    ProxyError,
    execute_free_pool_ai,
    execute_proxied_ai,
)


class TestAiProxy(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self.tmp.name, "ai.db"))

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_quota_enforced_and_headers_use_x_goog_api_key(self):
        seen = {}

        def fake_transport(url, headers, body_bytes):
            seen["url"] = url
            seen["headers"] = headers
            return 200, {
                "candidates": [
                    {"content": {"parts": [{"text": '{"meaning":"thuật toán"}'}]}}
                ]
            }

        payload = {
            "userPrompt": "word: algorithm",
            "systemPrompt": "Return JSON",
            "responseSchema": {
                "type": "OBJECT",
                "properties": {"meaning": {"type": "STRING"}},
            },
        }
        out = execute_proxied_ai(
            self.db,
            "guest:abc",
            "SERVER_SECRET_KEY",
            "gemini-3.5-flash-lite",
            1,
            payload,
            day_utc="2026-12-16",
            transport=fake_transport,
        )
        self.assertNotIn("SERVER_SECRET_KEY", seen["url"])
        self.assertEqual(seen["headers"]["x-goog-api-key"], "SERVER_SECRET_KEY")
        self.assertEqual(out["result"]["meaning"], "thuật toán")
        self.assertEqual(out["quota"], {"used": 1, "limit": 1, "remaining": 0})

        with self.assertRaises(ProxyError) as ctx:
            execute_proxied_ai(
                self.db,
                "guest:abc",
                "SERVER_SECRET_KEY",
                "gemini-3.5-flash-lite",
                1,
                payload,
                day_utc="2026-12-16",
                transport=fake_transport,
            )
        self.assertEqual(ctx.exception.status_code, 429)

    def test_failed_upstream_does_not_burn_quota(self):
        def failing_transport(url, headers, body_bytes):
            return 503, {"error": {"message": "Upstream unavailable"}}

        payload = {
            "userPrompt": "hi",
            "systemPrompt": "sys",
            "responseSchema": {"type": "OBJECT"},
        }
        with self.assertRaises(ProxyError) as ctx:
            execute_proxied_ai(
                self.db,
                "user:7",
                "KEY",
                "gemini-3.5-flash-lite",
                2,
                payload,
                day_utc="2026-12-16",
                transport=failing_transport,
            )
        self.assertEqual(ctx.exception.status_code, 502)
        self.assertEqual(self.db.get_ai_usage("user:7", "2026-12-16"), 0)

    def test_oversized_prompt_and_unconfigured_key_rejected(self):
        payload = {
            "userPrompt": "x" * (MAX_PROMPT_CHARS + 1),
            "systemPrompt": "sys",
            "responseSchema": {"type": "OBJECT"},
        }
        with self.assertRaises(ProxyError) as ctx:
            execute_proxied_ai(
                self.db,
                "user:7",
                "KEY",
                "gemini-3.5-flash-lite",
                5,
                payload,
                day_utc="2026-12-16",
            )
        self.assertEqual(ctx.exception.status_code, 400)

        small_payload = {
            "userPrompt": "hello",
            "systemPrompt": "sys",
            "responseSchema": {"type": "OBJECT"},
        }
        with self.assertRaises(ProxyError) as ctx2:
            execute_proxied_ai(
                self.db,
                "user:7",
                "",
                "gemini-3.5-flash-lite",
                5,
                small_payload,
                day_utc="2026-12-16",
            )
        self.assertEqual(ctx2.exception.status_code, 503)

    def test_network_error_malformed_json_and_deprecated_model(self):
        payload = {
            "userPrompt": "hello",
            "systemPrompt": "sys",
            "responseSchema": {"type": "OBJECT"},
        }
        with self.assertRaises(ProxyError) as dep_ctx:
            execute_proxied_ai(
                self.db,
                "user:9",
                "KEY",
                "gemini-2.5-flash",
                5,
                payload,
                day_utc="2026-12-16",
            )
        self.assertEqual(dep_ctx.exception.code, "DEPRECATED_MODEL")
        self.assertEqual(self.db.get_ai_usage("user:9", "2026-12-16"), 0)

        def net_fail(url, headers, body_bytes):
            raise ProxyError("Network down", status_code=502, code="UPSTREAM_NETWORK_ERROR")

        with self.assertRaises(ProxyError):
            execute_proxied_ai(
                self.db,
                "user:9",
                "KEY",
                "gemini-3.5-flash-lite",
                5,
                payload,
                day_utc="2026-12-16",
                transport=net_fail,
            )
        self.assertEqual(self.db.get_ai_usage("user:9", "2026-12-16"), 0)

        def bad_json_transport(url, headers, body_bytes):
            return 200, {"candidates": [{"content": {"parts": [{"text": "not-valid-json"}]}}]}

        with self.assertRaises(ProxyError) as bad_ctx:
            execute_proxied_ai(
                self.db,
                "user:9",
                "KEY",
                "gemini-3.5-flash-lite",
                5,
                payload,
                day_utc="2026-12-16",
                transport=bad_json_transport,
            )
        self.assertEqual(bad_ctx.exception.code, "INVALID_MODEL_JSON")
        self.assertEqual(self.db.get_ai_usage("user:9", "2026-12-16"), 0)

    def test_free_pool_3tier_failover_and_quota_release_on_total_failure(self):
        store = InMemoryQuotaStore()
        calls = []

        def failover_transport(url, headers, body_bytes):
            calls.append(url)
            if "generativelanguage.googleapis.com" in url:
                return 429, {"error": {"message": "Gemini rate limit"}}
            if "api.groq.com" in url:
                if len(calls) == 2:
                    return 429, {"error": {"message": "Groq model 1 429"}}
                return 200, {"choices": [{"message": {"content": '{"meaning": "xoay vòng"}'}}]}
            return 500, {}

        pool = FreePoolConfig(
            gemini_api_key="GKEY",
            gemini_models=("gemini-3.5-flash-lite",),
            groq_api_key="QKEY",
            groq_models=("openai/gpt-oss-120b", "qwen/qwen3.8-27b"),
            cf_account_id="CFACC",
            cf_ai_token="CFTOK",
            cf_ai_models=("@cf/google/gemma-4-26b-a4b-it",),
        )
        req_body = {
            "task": "scan",
            "payload": {
                "userPrompt": "word: rotation",
                "systemPrompt": "Return JSON",
                "responseSchema": {"type": "OBJECT", "properties": {"meaning": {"type": "STRING"}}},
            },
        }
        out = execute_free_pool_ai(
            store,
            "user:42",
            pool,
            daily_limit=5,
            payload=req_body,
            day_key="2026-12-17",
            transport=failover_transport,
        )
        self.assertEqual(out["result"]["meaning"], "xoay vòng")
        self.assertEqual(out["quota"], {"used": 1, "limit": 5, "remaining": 4})
        self.assertEqual(len(calls), 3)  # Gemini -> Groq model 1 -> Groq model 2

        # When ALL tiers fail (including Cloudflare Workers AI), quota must NOT be burned
        def all_fail(url, headers, body_bytes):
            return 503, {"error": "down"}

        with self.assertRaises(ProxyError) as ctx:
            execute_free_pool_ai(
                store,
                "user:42",
                pool,
                daily_limit=5,
                payload=req_body,
                day_key="2026-12-17",
                transport=all_fail,
            )
        self.assertEqual(ctx.exception.status_code, 503)
        self.assertEqual(store.get_usage("user:42", "2026-12-17"), 1)

    def test_admin_dedicated_ai_key_only_used_for_admin(self):
        store = InMemoryQuotaStore()
        calls = []

        def fake_transport(url, headers, body_bytes):
            calls.append((url, headers.get("Authorization", "")))
            if "api.deepseek.com" in url:
                return 200, {"choices": [{"message": {"content": '{"meaning": "quản trị"}'}}]}
            return 200, {"candidates": [{"content": {"parts": [{"text": '{"meaning": "người dùng"}'}]}}]}

        req_body = {
            "task": "scan",
            "payload": {
                "userPrompt": "word: admin",
                "systemPrompt": "Return JSON",
                "responseSchema": {"type": "OBJECT", "properties": {"meaning": {"type": "STRING"}}},
            },
        }
        admin_pool = FreePoolConfig(
            gemini_api_key="GKEY",
            admin_ai_api_key="sk-admin-secret",
            use_admin_priority=True,
        )
        out_admin = execute_free_pool_ai(
            store, "user:1", admin_pool, daily_limit=500, payload=req_body, day_key="2026-12-18", transport=fake_transport
        )
        self.assertEqual(out_admin["result"]["meaning"], "quản trị")
        self.assertIn("api.deepseek.com", calls[0][0])
        self.assertEqual(calls[0][1], "Bearer sk-admin-secret")

        # Non-admin pool must NEVER touch admin_ai_api_key even if set on config
        calls.clear()
        user_pool = FreePoolConfig(
            gemini_api_key="GKEY",
            admin_ai_api_key="sk-admin-secret",
            use_admin_priority=False,
        )
        out_user = execute_free_pool_ai(
            store, "user:2", user_pool, daily_limit=5, payload=req_body, day_key="2026-12-18", transport=fake_transport
        )
        self.assertEqual(out_user["result"]["meaning"], "người dùng")
        self.assertTrue(all("api.deepseek.com" not in u for u, _ in calls))

    def test_circuit_breaker_skips_429_provider_and_admin_rpm_guardrail(self):
        from backend.ai_proxy import ProviderCircuitBreaker, SlidingWindowRateLimiter

        store = InMemoryQuotaStore()
        cb = ProviderCircuitBreaker(fail_threshold=2, cooldown_seconds=120.0)
        rpm = SlidingWindowRateLimiter(max_requests=1, window_seconds=60.0)
        calls = []

        def transport(url, headers, body_bytes):
            calls.append(url)
            if "generativelanguage.googleapis.com" in url:
                return 429, {"error": {"message": "rate limited"}}
            if "api.deepseek.com" in url:
                return 200, {"choices": [{"message": {"content": '{"meaning": "admin"}'}}]}
            return 200, {"choices": [{"message": {"content": '{"meaning": "groq"}'}}]}

        req_body = {
            "task": "scan",
            "payload": {
                "userPrompt": "word: circuit",
                "systemPrompt": "Return JSON",
                "responseSchema": {"type": "OBJECT", "properties": {"meaning": {"type": "STRING"}}},
            },
        }
        pool = FreePoolConfig(
            gemini_api_key="GKEY",
            gemini_models=("gemini-3.5-flash-lite",),
            groq_api_key="QKEY",
            groq_models=("openai/gpt-oss-120b",),
        )
        # Call 1: Gemini returns 429 -> immediately trips circuit breaker, falls back to Groq
        out1 = execute_free_pool_ai(store, "u1", pool, 5, req_body, day_key="2026-12-24", transport=transport, circuit_breaker=cb)
        self.assertEqual(out1["result"]["meaning"], "groq")
        self.assertEqual(len(calls), 2)

        # Call 2: Gemini is skipped in 0ms (circuit open) -> goes straight to Groq!
        calls.clear()
        out2 = execute_free_pool_ai(store, "u1", pool, 5, req_body, day_key="2026-12-24", transport=transport, circuit_breaker=cb)
        self.assertEqual(out2["result"]["meaning"], "groq")
        self.assertEqual(len(calls), 1)
        self.assertIn("api.groq.com", calls[0])

        # Admin RPM limiter: 1st call hits admin_ai, 2nd burst call falls back to free pool
        calls.clear()
        admin_pool = FreePoolConfig(
            groq_api_key="QKEY",
            groq_models=("openai/gpt-oss-120b",),
            admin_ai_api_key="sk-admin",
            use_admin_priority=True,
        )
        a1 = execute_free_pool_ai(store, "admin:1", admin_pool, 500, req_body, day_key="2026-12-24", transport=transport, circuit_breaker=cb, admin_rpm_limiter=rpm)
        a2 = execute_free_pool_ai(store, "admin:1", admin_pool, 500, req_body, day_key="2026-12-24", transport=transport, circuit_breaker=cb, admin_rpm_limiter=rpm)
        self.assertEqual(a1["result"]["meaning"], "admin")
        self.assertEqual(a2["result"]["meaning"], "groq")


if __name__ == "__main__":
    unittest.main()
