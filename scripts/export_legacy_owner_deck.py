import datetime
import json
import os
import sys


def export_legacy_deck(src_path: str, dst_path: str) -> int:
    if not os.path.isfile(src_path):
        return 0
    with open(src_path, "r", encoding="utf-8") as f:
        raw = json.load(f)
    vd = raw.get("vocabDaily") if isinstance(raw, dict) else None
    if not isinstance(vd, dict):
        return 0
    deck = vd.get("deck") if isinstance(vd.get("deck"), list) else []
    history = vd.get("writingHistory") if isinstance(vd.get("writingHistory"), list) else []
    streak = int(vd.get("streakCount") or 0)

    payload = {
        "version": 2,
        "exportedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "streakCount": streak,
        "deck": deck,
        "writingHistory": history,
    }
    with open(dst_path, "w", encoding="utf-8") as out:
        json.dump(payload, out, ensure_ascii=False, indent=2)
    return len(deck)


if __name__ == "__main__":
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, "taskly_server_data.json")
    dst = sys.argv[2] if len(sys.argv) > 2 else os.path.join(root, "owner_vocab_backup.json")
    n = export_legacy_deck(src, dst)
    print(f"Exported {n} words to {dst}")
