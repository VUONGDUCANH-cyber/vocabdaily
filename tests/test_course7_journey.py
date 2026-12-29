import json
import os
import shutil
import subprocess
import tempfile
import time
import unittest

import server
from backend.courses import get_course_batch
from backend.db import Database, MAX_DECK_WORDS, merge_vocab_states


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B7_PATH = os.path.join(ROOT, "backend", "courses", "b7.json")


def _load_b7():
    with open(B7_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


class TestCourse7Journey(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b7_words = _load_b7()

    def test_b7_data_integrity_and_zero_untranslated_exvi(self):
        self.assertEqual(len(self.b7_words), 12971)
        seen = set()
        required = ("w", "p", "t", "ipa", "m", "ex", "exVi", "pat", "note")
        untranslated = []
        meaning_leaks = []
        for idx, item in enumerate(self.b7_words):
            for key in required:
                self.assertIn(key, item, f"Missing key {key!r} at index {idx}")
                self.assertIsInstance(item[key], str, f"Non-string {key!r} at index {idx}")
                self.assertTrue(item[key].strip(), f"Empty {key!r} at index {idx}")
            wl = item["w"].strip().lower()
            self.assertNotIn(wl, seen, f"Duplicate word {item['w']!r} at index {idx}")
            seen.add(wl)
            if item["exVi"].strip().lower() == item["ex"].strip().lower():
                untranslated.append((idx, item["w"]))
            m = item["m"]
            if "Pattern:" in m or "Band 7" in m or "|" in m:
                meaning_leaks.append((idx, item["w"], m))

        self.assertEqual(untranslated, [], f"Untranslated exVi entries remain: {untranslated[:10]}")
        self.assertEqual(meaning_leaks, [], f"Meaning leaks remain: {meaning_leaks[:10]}")
        # Spot-check previously untranslated cluster (7610..7629)
        for idx in (7610, 7613, 7615, 7619, 7629):
            item = self.b7_words[idx]
            self.assertNotEqual(item["exVi"].strip().lower(), item["ex"].strip().lower())
            self.assertGreater(len(item["exVi"].strip()), 10)

    def test_courses_240_day_slicing_and_edge_cases(self):
        delivered = []
        seen_words = set()
        for day in range(1, 241):
            batch = get_course_batch("b7", mode="full", total_days=240, day=day)
            self.assertIsNotNone(batch)
            self.assertEqual(batch["day"], day)
            self.assertGreater(len(batch["words"]), 0, f"Empty batch on day {day}")
            for w in batch["words"]:
                wl = w["w"].strip().lower()
                self.assertNotIn(wl, seen_words, f"Duplicate word {w['w']!r} on day {day}")
                seen_words.add(wl)
                delivered.append(wl)

        self.assertEqual(len(delivered), 12971)
        self.assertEqual(len(seen_words), 12971)

        # Edge case: total_days > total_words (with safe_days clamped to 365) must not duplicate words
        from collections import Counter
        topic_counts = Counter(w["t"] for w in self.b7_words)
        small_topic = next((t for t, c in topic_counts.items() if 0 < c < 365), None)
        self.assertIsNotNone(small_topic, "Expected at least one b7 topic with < 365 words")
        total_tiny = topic_counts[small_topic]
        seen_tiny = set()
        for d in range(1, total_tiny + 1):
            b = get_course_batch("b7", mode="topics", topics=[small_topic], total_days=365, day=d)
            self.assertEqual(len(b["words"]), 1, f"Expected 1 word on day {d} for {small_topic}")
            wl = b["words"][0]["w"].strip().lower()
            self.assertNotIn(wl, seen_tiny)
            seen_tiny.add(wl)
        past_end = get_course_batch("b7", mode="topics", topics=[small_topic], total_days=365, day=total_tiny + 1)
        self.assertEqual(past_end["words"], [])

        # Edge case: empty topic filter
        empty = get_course_batch("b7", mode="topics", topics=["__NonExistentTopic__"], total_days=30, day=1)
        self.assertIsNotNone(empty)
        self.assertEqual(empty["totalWords"], 0)
        self.assertEqual(empty["words"], [])
        self.assertEqual(empty["paceLevel"], "empty")
        self.assertEqual(empty["estMinutes"], 0)

        # Edge case: invalid/non-positive day & total_days don't crash
        safe_batch = get_course_batch("b7", mode="full", total_days=-5, day="bad")
        self.assertIsNotNone(safe_batch)
        self.assertGreater(len(safe_batch["words"]), 0)

    def test_db_full_course7_save_load_merge_and_fields(self):
        self.assertGreaterEqual(MAX_DECK_WORDS, 29699)

        deck = []
        for i, item in enumerate(self.b7_words, start=1):
            deck.append(
                {
                    "id": i,
                    "word": item["w"],
                    "pos": item["p"],
                    "ipa": item["ipa"],
                    "meaning": item["m"],
                    "example": item["ex"],
                    "exampleVi": item["exVi"],
                    "collocation": item["pat"],
                    "semanticCluster": item["t"],
                    "frequencyBand": "awl" if i % 2 == 0 else "bnc2000",
                    "stressPattern": "TEST-pat",
                    "dormant": (i % 97 == 0),
                    "mastery": 3 if i <= 200 else 0,
                    "lastReviewedAt": 1700000000000 + i if i <= 200 else 0,
                    "nextReviewAt": 1700086400000 + i if i <= 200 else 0,
                    "fsrs": {
                        "state": 2 if i <= 200 else 0,
                        "stability": 4.5 if i <= 200 else 0.0,
                        "difficulty": 5.1 if i <= 200 else 5.0,
                        "reps": 3 if i <= 200 else 0,
                        "lapses": 0,
                        "step": 0,
                    },
                }
            )

        state = {
            "deck": deck,
            "streakCount": 14,
            "writingHistory": [],
        }

        payload_bytes = len(json.dumps(state, ensure_ascii=False).encode("utf-8"))
        self.assertLess(
            payload_bytes,
            server.MAX_BODY_BYTES,
            f"Full Course 7 payload ({payload_bytes} B) exceeds MAX_BODY_BYTES ({server.MAX_BODY_BYTES} B)",
        )

        with tempfile.TemporaryDirectory() as tmp:
            db = Database(os.path.join(tmp, "course7.db"))
            try:
                user = db.create_user("b7@example.com", "hash", "B7 Learner")
                t0 = time.perf_counter()
                db.save_vocab_state(user["id"], state)
                save_ms = (time.perf_counter() - t0) * 1000.0

                t1 = time.perf_counter()
                loaded = db.get_vocab_state(user["id"])
                load_ms = (time.perf_counter() - t1) * 1000.0

                self.assertEqual(len(loaded["deck"]), 12971)
                by_id = {w["id"]: w for w in loaded["deck"]}
                # Sentinel dormant + reviewed row (97)
                w97 = by_id[97]
                self.assertTrue(w97["dormant"])
                self.assertEqual(w97["exampleVi"], deck[96]["exampleVi"])
                self.assertEqual(w97["collocation"], deck[96]["collocation"])
                self.assertEqual(w97["semanticCluster"], deck[96]["semanticCluster"])
                self.assertEqual(w97["frequencyBand"], "bnc2000")
                self.assertEqual(w97["fsrs"]["state"], 2)
                self.assertAlmostEqual(w97["fsrs"]["stability"], 4.5, places=3)

                # Sentinel active row (98)
                w98 = by_id[98]
                self.assertFalse(w98["dormant"])
                self.assertEqual(w98["frequencyBand"], "awl")

                print(f"[QA] SQLite 12,971w payload={payload_bytes/1048576:.2f}MiB save={save_ms:.1f}ms load={load_ms:.1f}ms")
            finally:
                db.close()

        # Merge checks: dormant preserved on tie & newer timestamp wins; exampleVi backfilled
        merged = merge_vocab_states(
            {
                "deck": [
                    {
                        "id": 1,
                        "word": "resilience",
                        "meaning": "sự kiên cường",
                        "example": "Community resilience matters.",
                        "exampleVi": "",
                        "dormant": False,
                        "lastReviewedAt": 1000,
                    },
                    {
                        "id": 2,
                        "word": "peacebuilding",
                        "meaning": "xây dựng hòa bình",
                        "dormant": False,
                        "lastReviewedAt": 2000,
                    },
                ]
            },
            {
                "deck": [
                    {
                        "id": 10,
                        "word": "resilience",
                        "meaning": "sự kiên cường",
                        "example": "Community resilience matters.",
                        "exampleVi": "Khả năng phục hồi của cộng đồng rất quan trọng.",
                        "dormant": True,
                        "lastReviewedAt": 1000,
                    },
                    {
                        "id": 11,
                        "word": "peacebuilding",
                        "meaning": "xây dựng hòa bình",
                        "dormant": True,
                        "lastReviewedAt": 5000,
                    },
                ]
            },
        )
        m_by_word = {w["word"].lower(): w for w in merged["deck"]}
        self.assertTrue(m_by_word["resilience"]["dormant"])
        self.assertEqual(
            m_by_word["resilience"]["exampleVi"],
            "Khả năng phục hồi của cộng đồng rất quan trọng.",
        )
        self.assertTrue(m_by_word["peacebuilding"]["dormant"])

    def test_server_translate_cache_resolves_b7_examples_fast(self):
        self.assertTrue(hasattr(server, "_TRANSLATE_LOCK"))
        # Warm Tier 0 cache once
        t0 = time.perf_counter()
        first = server._translate_en_to_vi(self.b7_words[0]["ex"], static_root=ROOT)
        cold_ms = (time.perf_counter() - t0) * 1000.0
        self.assertEqual(first, self.b7_words[0]["exVi"])

        # Warm lookup across 200 examples including indices 7610..7629
        sample_indices = list(range(0, 12000, 65)) + [7610, 7613, 7615, 7619, 7629]
        t1 = time.perf_counter()
        for idx in sample_indices:
            item = self.b7_words[idx]
            got = server._translate_en_to_vi(item["ex"], static_root=ROOT)
            self.assertEqual(got, item["exVi"], f"Cache mismatch at idx {idx} ({item['w']})")
        avg_ms = ((time.perf_counter() - t1) * 1000.0) / len(sample_indices)
        self.assertLess(avg_ms, 5.0, f"Warm _translate_en_to_vi too slow: {avg_ms:.3f} ms/call")
        print(f"[QA] _translate_en_to_vi cold={cold_ms:.1f}ms warm_avg={avg_ms:.4f}ms/call ({len(sample_indices)} samples)")

    def test_fsrs_engine_build_anti_interference_perf_on_12971_words(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("Node.js not available")

        fsrs_path = os.path.join(ROOT, "static", "fsrs_engine.js")
        script = f"""
const fs = require('fs');
const FSRS = require({json.dumps(fsrs_path)});
const raw = JSON.parse(fs.readFileSync({json.dumps(B7_PATH)}, 'utf8'));
const now = Date.now();
const deck = raw.map((item, i) => ({{
  id: i + 1,
  word: item.w,
  meaning: item.m,
  semanticCluster: item.t,
  frequencyBand: i % 2 === 0 ? 'awl' : 'bnc2000',
  dormant: false,
  lastReviewedAt: i < 1500 ? now - 86400000 * 3 : 0,
  nextReviewAt: i < 1500 ? now - 3600000 : 0,
  fsrs: i < 1500
    ? {{ state: 2, stability: 2.0 + (i % 10), difficulty: 5.0, reps: 2, lapses: 0, step: 0 }}
    : {{ state: 0, stability: 0, difficulty: 5.0, reps: 0, lapses: 0, step: 0 }}
}}));

function measure(label, arr, size) {{
  const t0 = process.hrtime.bigint();
  const sess = FSRS.buildAntiInterferenceSession(arr, size, now);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const ids = new Set(sess.map(c => c.id));
  return {{ label, ms, count: sess.length, unique: ids.size }};
}}

const sameCluster = deck.map(c => Object.assign({{}}, c, {{ semanticCluster: 'politics' }}));
const out = [
  measure('normal20', deck, 20),
  measure('normal50', deck, 50),
  measure('sameCluster20', sameCluster, 20),
];
console.log(JSON.stringify(out));
"""
        res = subprocess.run(
            [node, "-e", script],
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=True,
        )
        metrics = json.loads(res.stdout.strip())
        for m in metrics:
            self.assertEqual(m["count"], m["unique"], f"Duplicate IDs in {m['label']}")
            self.assertGreater(m["count"], 0)
            self.assertLess(m["ms"], 250.0, f"{m['label']} exceeded 250ms: {m['ms']:.1f}ms")
        print("[QA] FSRS 12,971w perf:", ", ".join(f"{m['label']}={m['ms']:.1f}ms" for m in metrics))

    def test_frontend_course7_fixes_contract(self):
        app_js_path = os.path.join(ROOT, "static", "app.js")
        courses_js_path = os.path.join(ROOT, "static", "courses.js")
        with open(app_js_path, "r", encoding="utf-8") as f:
            app_js = f.read()
        with open(courses_js_path, "r", encoding="utf-8") as f:
            courses_js = f.read()

        # Check key Course 7 fixes exist in source
        self.assertIn("activePool", app_js)
        self.assertIn("extractCollocationWindow", app_js)
        self.assertIn("normalizeWordItem", app_js)
        self.assertIn("notebookSelectedIds.size > 0", app_js)
        self.assertIn("storageQuotaWarned", app_js)
        self.assertIn("Bộ nhớ trình duyệt đã đầy", app_js)
        self.assertIn("ngủ đông", app_js)
        self.assertIn("added > 0", courses_js)

        # Verify matchWordInExample handles inflections & split collocations in Node
        node = shutil.which("node")
        if not node:
            self.skipTest("Node.js not available")

        script = f"""
const fs = require('fs');
const src = fs.readFileSync({json.dumps(app_js_path)}, 'utf8');
const start = src.indexOf('function matchWordInExample(');
if (start === -1) throw new Error('matchWordInExample not found');
// Grab until next top-level function declaration
let brace = 0, end = -1, started = false;
for (let i = start; i < src.length; i++) {{
  if (src[i] === '{{') {{ brace++; started = true; }}
  else if (src[i] === '}}') {{ brace--; if (started && brace === 0) {{ end = i + 1; break; }} }}
}}
const escReStart = src.indexOf('function escapeRegExp(');
let escRe = '';
if (escReStart !== -1) {{
  let b = 0, st = false, e = -1;
  for (let i = escReStart; i < src.length; i++) {{
    if (src[i] === '{{') {{ b++; st = true; }}
    else if (src[i] === '}}') {{ b--; if (st && b === 0) {{ e = i + 1; break; }} }}
  }}
  escRe = src.slice(escReStart, e);
}}
const fnSrc = escRe + '\\n' + src.slice(start, end) + '\\nreturn matchWordInExample;';
const matchWordInExample = new Function(fnSrc)();
const cases = [
  ['beneficiary', 'The beneficiaries received funding.', true],
  ['deny', 'The minister denies all allegations.', true],
  ['pose a threat', 'Climate change could pose a serious threat to coastal cities.', true],
  ['raise awareness', 'Campaigns raise public awareness about recycling.', true],
  ['exert influence', 'Lobbies exert considerable influence over legislation.', true],
];
const results = cases.map(([w, ex, expect]) => ({{
  w, ex, expect, got: Boolean(matchWordInExample(ex, w))
}}));
console.log(JSON.stringify(results));
"""
        res = subprocess.run(
            [node, "-e", script],
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=True,
        )
        results = json.loads(res.stdout.strip())
        for r in results:
            self.assertEqual(r["got"], r["expect"], f"matchWordInExample failed for {r}")


if __name__ == "__main__":
    unittest.main()
