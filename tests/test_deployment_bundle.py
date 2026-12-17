import json
import os
import tempfile
import unittest

from scripts.export_legacy_owner_deck import export_legacy_deck


class TestDeploymentBundle(unittest.TestCase):
    def test_legacy_export_extracts_vocabdaily_deck(self):
        with tempfile.TemporaryDirectory() as tmp:
            src = os.path.join(tmp, "legacy.json")
            dst = os.path.join(tmp, "backup.json")
            with open(src, "w", encoding="utf-8") as f:
                json.dump(
                    {
                        "tasks": [1],
                        "vocabDaily": {
                            "deck": [
                                {"id": 1, "word": "echo", "meaning": "vang lại"}
                            ],
                            "streakCount": 4,
                            "writingHistory": [],
                        },
                    },
                    f,
                    ensure_ascii=False,
                )
            count = export_legacy_deck(src, dst)
            self.assertEqual(count, 1)
            with open(dst, encoding="utf-8") as f:
                exported = json.load(f)
            self.assertEqual(exported["version"], 2)
            self.assertEqual(exported["deck"][0]["word"], "echo")
            self.assertEqual(exported["streakCount"], 4)

    def test_gitignore_and_deploy_configs_exist_and_protect_secrets(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        gitignore_path = os.path.join(root, ".gitignore")
        self.assertTrue(os.path.exists(gitignore_path), "Missing .gitignore")
        with open(gitignore_path, encoding="utf-8") as f:
            gitignore = f.read()
        for secret_item in [
            ".env",
            "*.db",
            "data/",
            "taskly_server_data.json",
            "owner_vocab_backup.json",
            "session_backups/",
        ]:
            self.assertIn(secret_item, gitignore)

        for fname in [".env.example", "Dockerfile", "render.yaml", "DEPLOY.md"]:
            fpath = os.path.join(root, fname)
            self.assertTrue(os.path.exists(fpath), f"Missing {fname}")
            with open(fpath, encoding="utf-8") as f:
                content = f.read()
            self.assertNotIn("AQ.Ab8RN6", content, f"Leaked old key in {fname}")


if __name__ == "__main__":
    unittest.main()
