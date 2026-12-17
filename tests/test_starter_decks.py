import json
import os
import unittest


class TestStarterDecks(unittest.TestCase):
    def test_starter_decks_valid_and_complete(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        path = os.path.join(root, "static", "starter_decks.json")
        self.assertTrue(os.path.exists(path), "Missing static/starter_decks.json")

        with open(path, encoding="utf-8") as f:
            data = json.load(f)

        decks = data.get("decks")
        self.assertIsInstance(decks, list)
        self.assertEqual(
            [d.get("id") for d in decks],
            ["ielts-academic", "workplace-communication", "phrasal-verbs"],
        )

        seen_global = set()
        for deck in decks:
            self.assertTrue(deck.get("title"))
            self.assertTrue(deck.get("level"))
            self.assertTrue(deck.get("description"))
            words = deck.get("words")
            self.assertIsInstance(words, list)
            self.assertGreaterEqual(len(words), 28, f"{deck['id']} has too few words")
            self.assertLessEqual(len(words), 32, f"{deck['id']} has too many words")

            for item in words:
                for field in ("word", "pos", "phonetic", "meaning", "example"):
                    val = item.get(field)
                    self.assertIsInstance(val, str, f"Missing {field} in {deck['id']}")
                    self.assertTrue(val.strip(), f"Empty {field} in {deck['id']}")
                    self.assertLessEqual(len(val), 400)
                w_norm = item["word"].strip().lower()
                self.assertNotIn(w_norm, seen_global, f"Duplicate word across decks: {w_norm}")
                seen_global.add(w_norm)

                first_tok = w_norm.split()[0].rstrip(".,!?")
                stem = first_tok[: max(3, len(first_tok) - 2)]
                self.assertIn(
                    stem,
                    item["example"].lower(),
                    f"Example for '{item['word']}' does not use '{stem}': {item['example']}",
                )


if __name__ == "__main__":
    unittest.main()
