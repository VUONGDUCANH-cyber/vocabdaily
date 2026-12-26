"""Pre-translate English example sentences to Vietnamese (`exVi` / `exampleVi`) in bulk.

Usage:
    python scripts/pretranslate_examples.py                    # translates starter_decks.json + b45..b8
    python scripts/pretranslate_examples.py --only starter     # only static/starter_decks.json
    python scripts/pretranslate_examples.py --only b45         # only backend/courses/b45.json
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BATCH_SIZE = 35
SEP = "\n|||\n"


def translate_batch(sentences: list[str], retries: int = 3) -> list[str]:
    joined = SEP.join(s.replace("\n", " ").strip() for s in sentences)
    url = (
        "https://translate.googleapis.com/translate_a/single"
        "?client=gtx&sl=en&tl=vi&dt=t&q="
        + urllib.parse.quote(joined)
    )
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 VocabDaily/1.0"})
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                raw = json.loads(resp.read().decode("utf-8"))
            translated_full = "".join(
                seg[0] for seg in (raw[0] or []) if isinstance(seg, list) and seg and seg[0]
            )
            parts = [p.strip() for p in translated_full.split("|||")]
            if len(parts) == len(sentences):
                return parts
            # Fallback to single-sentence translation if delimiter count shifted
            break
        except Exception as exc:
            if attempt + 1 == retries:
                raise RuntimeError(f"Batch translation failed: {exc}") from exc
            time.sleep(1.5 * (attempt + 1))

    # Safe per-sentence fallback
    results: list[str] = []
    for s in sentences:
        u = (
            "https://translate.googleapis.com/translate_a/single"
            "?client=gtx&sl=en&tl=vi&dt=t&q="
            + urllib.parse.quote(s.replace("\n", " ").strip())
        )
        r = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0 VocabDaily/1.0"})
        with urllib.request.urlopen(r, timeout=10) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        out = "".join(seg[0] for seg in (raw[0] or []) if isinstance(seg, list) and seg and seg[0]).strip()
        results.append(out)
        time.sleep(0.08)
    return results


def save_json_atomic(path: str, data) -> None:
    tmp = path + ".tmp"
    payload = json.dumps(data, ensure_ascii=False, indent=2)
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(payload)
    for attempt in range(5):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            time.sleep(0.4 * (attempt + 1))
    # OneDrive fallback: write directly if atomic replace stays locked
    with open(path, "w", encoding="utf-8") as f:
        f.write(payload)
    try:
        os.remove(tmp)
    except OSError:
        pass


def process_starter_decks() -> None:
    path = os.path.join(ROOT, "static", "starter_decks.json")
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    todo: list[dict] = []
    for deck in data.get("decks", []):
        for w in deck.get("words", []):
            if (w.get("example") or "").strip() and not (w.get("exampleVi") or "").strip():
                todo.append(w)
    print(f"[starter_decks.json] Pending: {len(todo)}")
    for i in range(0, len(todo), BATCH_SIZE):
        chunk = todo[i : i + BATCH_SIZE]
        outs = translate_batch([x["example"] for x in chunk])
        for item, vi in zip(chunk, outs):
            item["exampleVi"] = vi
        save_json_atomic(path, data)
        print(f"  saved {min(i + BATCH_SIZE, len(todo))}/{len(todo)}")
        time.sleep(0.25)


def process_course_file(code: str) -> None:
    path = os.path.join(ROOT, "backend", "courses", f"{code}.json")
    if not os.path.isfile(path):
        print(f"[{code}] File not found: {path}")
        return
    with open(path, "r", encoding="utf-8") as f:
        items = json.load(f)
    todo = [w for w in items if (w.get("ex") or "").strip() and not (w.get("exVi") or "").strip()]
    print(f"[{code}.json] Total={len(items)} · Pending={len(todo)}")
    done = 0
    for i in range(0, len(todo), BATCH_SIZE):
        chunk = todo[i : i + BATCH_SIZE]
        try:
            outs = translate_batch([x["ex"] for x in chunk])
        except Exception as exc:
            print(f"  STOPPED at {done}/{len(todo)}: {exc} (re-run to resume!)")
            save_json_atomic(path, items)
            return
        for item, vi in zip(chunk, outs):
            item["exVi"] = vi
        done += len(chunk)
        if done % (BATCH_SIZE * 5) == 0 or done >= len(todo):
            save_json_atomic(path, items)
            print(f"  checkpoint {done}/{len(todo)}")
        time.sleep(0.25)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=["starter", "b45", "b6", "b7", "b8"], help="Translate one dataset")
    args = parser.parse_args()
    if args.only == "starter":
        process_starter_decks()
    elif args.only:
        process_course_file(args.only)
    else:
        process_starter_decks()
        for code in ("b45", "b6", "b7", "b8"):
            process_course_file(code)


if __name__ == "__main__":
    main()
