import json
import os
import tempfile
import threading
import unittest
import urllib.error
import urllib.request

from backend.courses import evaluate_pace, get_course_batch, load_courses_catalog
from server import AppConfig, create_http_server


class TestVocabCourses(unittest.TestCase):
    def test_catalog_contains_all_4_band_courses_with_36k_words(self):
        cat = load_courses_catalog()
        courses = cat.get("courses", [])
        self.assertEqual([c["id"] for c in courses], ["b45", "b6", "b7", "b8"])
        total = sum(c["totalWords"] for c in courses)
        self.assertGreater(total, 35000)
        for c in courses:
            self.assertGreater(c["recommendedDays"], 30)
            self.assertEqual(len(c["presetDays"]), 3)
            self.assertGreater(c["topicCount"], 10)

    def test_batch_slicing_full_and_topic_modes_and_pace(self):
        # Full mode day 1 vs last day
        b1 = get_course_batch("b45", mode="full", total_days=120, day=1)
        self.assertIsNotNone(b1)
        self.assertGreater(b1["batchCount"], 20)
        self.assertEqual(b1["paceLevel"], "intensive")

        # Topics mode filters cleanly and reduces word count
        b6_acad = get_course_batch("b6", mode="topics", topics=["Academic"], total_days=30, day=1)
        self.assertEqual(b6_acad["mode"], "topics")
        self.assertLess(b6_acad["totalWords"], 1000)
        self.assertTrue(all(w["t"] == "Academic" for w in b6_acad["words"]))
        self.assertEqual(b6_acad["paceLevel"], "comfortable")

        # Overload warning triggers when > 50 words/day
        self.assertEqual(evaluate_pace(18)["paceLevel"], "comfortable")
        self.assertEqual(evaluate_pace(35)["paceLevel"], "intensive")
        self.assertEqual(evaluate_pace(80)["paceLevel"], "overload")

        # Invalid course id returns None
        self.assertIsNone(get_course_batch("invalid_band"))

    def test_courses_http_endpoints(self):
        tmp = tempfile.TemporaryDirectory()
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        cfg = AppConfig(host="127.0.0.1", port=0, data_dir=tmp.name, static_root=root, secret_salt="course-salt")
        httpd = create_http_server(cfg)
        port = httpd.server_address[1]
        t = threading.Thread(target=httpd.serve_forever, daemon=True)
        t.start()
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/courses", timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                data = json.loads(resp.read().decode("utf-8"))
                self.assertTrue(data["ok"])
                self.assertEqual(len(data["courses"]), 4)

            req = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/courses/b7/batch",
                data=json.dumps({"mode": "topics", "topics": ["Academic"], "totalDays": 40, "day": 2}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                b = json.loads(resp.read().decode("utf-8"))
                self.assertEqual(b["courseId"], "b7")
                self.assertEqual(b["day"], 2)
                self.assertGreater(len(b["words"]), 0)

            with urllib.request.urlopen(f"http://127.0.0.1:{port}/static/courses.js", timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                self.assertIn("window.VocabCourses", resp.read().decode("utf-8"))
        finally:
            httpd.shutdown()
            httpd.server_close()
            tmp.cleanup()


if __name__ == "__main__":
    unittest.main()
