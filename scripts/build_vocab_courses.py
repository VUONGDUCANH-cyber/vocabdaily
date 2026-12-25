"""Compile 4 IELTS vocabulary Excel workbooks (Band 4.5, 6, 7, 8) into compact server-side JSON catalogs.

Output:
  backend/courses/catalog.json
  backend/courses/b45.json
  backend/courses/b6.json
  backend/courses/b7.json
  backend/courses/b8.json
"""

import json
import os
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter
from pathlib import Path

NS = {
    "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}

SRC_DIR = Path(r"C:\Users\Admin\.gemini\antigravity\brain\69a28f60-dccc-413b-acf7-b6934e4adee3\scratch\vocab_courses")
OUT_DIR = Path(__file__).resolve().parent.parent / "backend" / "courses"

# Macro-topic mapper for Band 8 (consolidates 338 micro-topics into 14 clean IELTS themes)
B8_TOPIC_RULES = [
    ("Academic & Research", ["academic", "research", "study", "argument", "logic", "analysis", "theory", "evidence", "science", "data", "statistic", "method", "abstract", "writing", "essay", "language", "linguist", "literature", "philosophy"]),
    ("Work & Career", ["work", "job", "career", "employ", "office", "manage", "leader", "profession", "business", "company", "corporate", "skill", "productivity", "colleague", "salary"]),
    ("Economy & Finance", ["econom", "financ", "money", "bank", "trade", "market", "invest", "tax", "budget", "wealth", "poverty", "price", "cost", "consum", "commerce", "industry", "inflation"]),
    ("Education & Learning", ["educat", "school", "universit", "student", "teach", "learn", "exam", "course", "campus", "curriculum", "degree", "literacy", "knowledge"]),
    ("Environment & Nature", ["environ", "climat", "natur", "ecolog", "pollut", "energy", "weather", "animal", "plant", "forest", "ocean", "sustain", "earth", "disaster", "wildlife", "agricult"]),
    ("Health & Medicine", ["health", "medic", "diseas", "illness", "doctor", "hospital", "mental", "psycholog", "diet", "nutrit", "fitness", "sleep", "body", "stress", "well-being", "drug", "therapy"]),
    ("Technology & Media", ["tech", "digit", "computer", "internet", "ai", "media", "news", "press", "social media", "communicat", "broadcast", "film", "cyber", "innovat", "gadget", "online"]),
    ("Society & Culture", ["societ", "social", "cultur", "communit", "tradit", "art", "music", "history", "religion", "custom", "heritage", "diversity", "gender", "age", "generation", "class"]),
    ("Government & Law", ["govern", "politic", "law", "legal", "crime", "crim", "court", "police", "policy", "public", "state", "democra", "right", "war", "military", "justice", "prison", "corrupt"]),
    ("Emotions & Personality", ["emotion", "feel", "mood", "person", "charact", "attitud", "behav", "anger", "fear", "happy", "sad", "love", "hate", "pride", "shame", "courage", "confidence", "mind"]),
    ("Relationships & Family", ["family", "friend", "relation", "marriag", "parent", "child", "partner", "team", "conflict", "cooperat", "trust", "respect", "socializing"]),
    ("Problems, Change & Decisions", ["problem", "solut", "chang", "decis", "choice", "risk", "fail", "success", "achiev", "effort", "goal", "plan", "crisis", "difficult", "challeng", "progress", "cause", "effect"]),
    ("Travel, Places & Urban Life", ["travel", "touris", "city", "urban", "hous", "home", "build", "architect", "transport", "traffic", "road", "place", "geography", "country", "global", "migrat"]),
    ("Daily Life, Food & Leisure", ["daily", "life", "food", "eat", "drink", "cook", "sport", "leisure", "hobby", "fashion", "cloth", "shop", "entertain", "time", "routine", "sleep", "weather"]),
]


def map_b8_topic(raw_topic: str) -> str:
    low = (raw_topic or "").strip().lower()
    if not low:
        return "General & Idioms"
    for macro, keys in B8_TOPIC_RULES:
        if any(k in low for k in keys):
            return macro
    return "General & Idioms"


def _col_index(cell_ref: str) -> int:
    letters = re.match(r"([A-Z]+)", cell_ref or "")
    if not letters:
        return 0
    idx = 0
    for ch in letters.group(1):
        idx = idx * 26 + (ord(ch) - ord("A") + 1)
    return idx - 1


def read_xlsx_sheets(path: Path) -> list[tuple[str, list[list[str]]]]:
    out: list[tuple[str, list[list[str]]]] = []
    with zipfile.ZipFile(path) as z:
        sst: list[str] = []
        if "xl/sharedStrings.xml" in z.namelist():
            root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in root.findall("m:si", NS):
                sst.append("".join(t.text or "" for t in si.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t")))
        wb = ET.fromstring(z.read("xl/workbook.xml"))
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        rmap = {el.attrib["Id"]: el.attrib["Target"] for el in rels}
        for sh in wb.findall(".//m:sheet", NS):
            name = sh.attrib["name"]
            rid = sh.attrib["{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"]
            target = "xl/" + rmap[rid].lstrip("/")
            if target.startswith("xl/xl/"):
                target = target[3:]
            sroot = ET.fromstring(z.read(target))
            rows_out: list[list[str]] = []
            for r in sroot.findall(".//m:sheetData/m:row", NS):
                row_map: dict[int, str] = {}
                max_c = -1
                for c in r.findall("m:c", NS):
                    ci = _col_index(c.attrib.get("r", "A1"))
                    max_c = max(max_c, ci)
                    t = c.attrib.get("t")
                    v = c.find("m:v", NS)
                    if t == "s" and v is not None and v.text is not None:
                        val = sst[int(v.text)]
                    elif t == "inlineStr":
                        val = "".join(x.text or "" for x in c.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t"))
                    elif v is not None and v.text is not None:
                        val = v.text
                    else:
                        val = ""
                    row_map[ci] = val.strip()
                if max_c >= 0:
                    rows_out.append([row_map.get(i, "") for i in range(max_c + 1)])
            out.append((name, rows_out))
    return out


def clean_str(val: str, max_len: int = 260) -> str:
    s = re.sub(r"\s+", " ", (val or "").strip())
    return s[:max_len]


def dedupe_words(items: list[dict]) -> list[dict]:
    seen = set()
    res = []
    for it in items:
        w = it["w"].strip()
        if not w or len(w) > 80:
            continue
        key = w.lower()
        if key in seen:
            continue
        seen.add(key)
        res.append(it)
    return res


def parse_b45() -> list[dict]:
    sheets = read_xlsx_sheets(SRC_DIR / "b45_full_enriched.xlsx")
    items = []
    for name, rows in sheets:
        if name.lower() != "b45":
            continue
        # ['No.', 'Word', 'IPA (BrE)', 'Part of Speech', 'Topic', 'Nghĩa từ', 'Câu ví dụ', 'Pattern', 'Ghi chú độ chính xác theo từng band']
        for r in rows[1:]:
            if len(r) < 6:
                continue
            w = clean_str(r[1], 80)
            if not w or w.lower() == "word":
                continue
            items.append({
                "w": w,
                "ipa": clean_str(r[2], 60),
                "p": clean_str(r[3], 24) or "n",
                "t": clean_str(r[4], 48) or "General",
                "m": clean_str(r[5], 200),
                "ex": clean_str(r[6] if len(r) > 6 else "", 260),
                "pat": clean_str(r[7] if len(r) > 7 else "", 140),
                "note": clean_str(r[8] if len(r) > 8 else "", 160),
            })
    return dedupe_words(items)


def parse_b6() -> list[dict]:
    sheets = read_xlsx_sheets(SRC_DIR / "b6_vocabulary_by_topic.xlsx")
    items = []
    for name, rows in sheets:
        if "tổng quan" in name.lower() or "summary" in name.lower():
            continue
        # ['STT', 'Từ / Cụm từ', 'Loại từ', 'Chủ đề', 'Nghĩa tiếng Việt', 'Ví dụ (English)', 'Pattern / Cấu trúc']
        for r in rows[1:]:
            if len(r) < 5:
                continue
            w = clean_str(r[1], 80)
            if not w or w.lower() in ("từ / cụm từ", "word"):
                continue
            items.append({
                "w": w,
                "ipa": "",
                "p": clean_str(r[2], 24) or "n",
                "t": clean_str(r[3] or name, 48) or name,
                "m": clean_str(r[4], 200),
                "ex": clean_str(r[5] if len(r) > 5 else "", 260),
                "pat": clean_str(r[6] if len(r) > 6 else "", 140),
                "note": "",
            })
    return dedupe_words(items)


def parse_b7() -> list[dict]:
    sheets = read_xlsx_sheets(SRC_DIR / "b7.xlsx")
    items = []
    for name, rows in sheets:
        if name.lower() != "vocabulary":
            continue
        # ['Word / Collocation', 'Part of Speech', 'Topic', 'IPA Anh-Anh', 'Pattern / Collocation', 'Ví dụ thực tế', 'Nghĩa tiếng Việt', 'Ghi chú theo band']
        for r in rows[1:]:
            if len(r) < 7:
                continue
            w = clean_str(r[0], 80)
            if not w or w.lower().startswith("word /"):
                continue
            items.append({
                "w": w,
                "p": clean_str(r[1], 24) or "n",
                "t": clean_str(r[2], 48) or "Academic",
                "ipa": clean_str(r[3], 60),
                "pat": clean_str(r[4], 140),
                "ex": clean_str(r[5], 260),
                "m": clean_str(r[6], 200),
                "note": clean_str(r[7] if len(r) > 7 else "", 160),
            })
    return dedupe_words(items)


def parse_b8() -> list[dict]:
    sheets = read_xlsx_sheets(SRC_DIR / "b8_vocabulary.xlsx")
    items = []
    for name, rows in sheets:
        if "từ vựng" not in name.lower():
            continue
        # ['STT', 'Từ vựng / Cụm từ', 'Loại từ', 'Chủ đề', 'Nghĩa tiếng Việt', 'Phiên âm IPA (Anh-Anh)', 'Câu ví dụ', 'Pattern / Collocation', 'Ngữ cảnh dùng']
        for r in rows[1:]:
            if len(r) < 5:
                continue
            w = clean_str(r[1], 80)
            if not w or w.lower().startswith("từ vựng"):
                continue
            raw_topic = clean_str(r[3], 48)
            macro_topic = map_b8_topic(raw_topic)
            ctx = clean_str(r[8] if len(r) > 8 else "", 140)
            note = f"[{raw_topic}] {ctx}".strip() if raw_topic else ctx
            items.append({
                "w": w,
                "p": clean_str(r[2], 24) or "phrase",
                "t": macro_topic,
                "m": clean_str(r[4], 200),
                "ipa": clean_str(r[5] if len(r) > 5 else "", 60),
                "ex": clean_str(r[6] if len(r) > 6 else "", 260),
                "pat": clean_str(r[7] if len(r) > 7 else "", 140),
                "note": note[:180],
            })
    return dedupe_words(items)


def build_all() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    specs = [
        {
            "id": "b45",
            "band": "Band 4.5–5.0",
            "title": "Nền tảng IELTS 4.5–5.0",
            "tagline": "Xây phản xạ mặt chữ, phát âm Anh-Anh & cấu trúc cơ bản",
            "strategy": "Ưu tiên Flashcard + Nghe & Ghép từ cơ bản (70% học mới, 30% ôn giờ vàng).",
            "recommendedDays": 120,
            "presetDays": [90, 120, 180],
            "accentColor": "#16A34A",
            "badge": "NỀN TẢNG",
            "parser": parse_b45,
        },
        {
            "id": "b6",
            "band": "Band 6.0",
            "title": "Bứt tốc IELTS 6.0 theo Chủ đề",
            "tagline": "26 chủ đề IELTS trọng tâm kèm Pattern & ví dụ thực chiến",
            "strategy": "Học cuốn chiếu từng chủ đề (Academic, Work, Environment, Graph language), luyện điền câu & cấu trúc.",
            "recommendedDays": 180,
            "presetDays": [120, 180, 240],
            "accentColor": "#0284C7",
            "badge": "PHỔ BIẾN",
            "parser": parse_b6,
        },
        {
            "id": "b7",
            "band": "Band 7.0",
            "title": "Học thuật IELTS 7.0 & Collocation",
            "tagline": "Cụm từ học thuật, Word Family & ghi chú độ chính xác theo band",
            "strategy": "Gom từ cùng gốc & collocation vào chung ngày để nhớ theo mạng lưới (50% cụm mới, 50% ngữ cảnh & viết).",
            "recommendedDays": 240,
            "presetDays": [180, 240, 365],
            "accentColor": "#C84310",
            "badge": "HỌC THUẬT",
            "parser": parse_b7,
        },
        {
            "id": "b8",
            "band": "Band 8.0+",
            "title": "Tinh hoa IELTS 8.0+ & Idioms",
            "tagline": "Idiom, cụm diễn đạt tự nhiên & sắc thái ngữ cảnh nâng cao",
            "strategy": "Nhấn mạnh sắc thái trang trọng/đời thường và vận dụng trực tiếp vào bài đọc & luyện viết Band 8+.",
            "recommendedDays": 270,
            "presetDays": [180, 270, 365],
            "accentColor": "#111111",
            "badge": "TINH HOA",
            "parser": parse_b8,
        },
    ]

    catalog = []
    for sp in specs:
        words = sp["parser"]()
        topic_counts = Counter(w["t"] for w in words)
        topics = [{"name": k, "count": v} for k, v in topic_counts.most_common()]
        course_path = OUT_DIR / f"{sp['id']}.json"
        course_path.write_text(json.dumps(words, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        catalog.append({
            "id": sp["id"],
            "band": sp["band"],
            "title": sp["title"],
            "tagline": sp["tagline"],
            "strategy": sp["strategy"],
            "recommendedDays": sp["recommendedDays"],
            "presetDays": sp["presetDays"],
            "accentColor": sp["accentColor"],
            "badge": sp["badge"],
            "totalWords": len(words),
            "topicCount": len(topics),
            "topics": topics,
        })
        print(f"[{sp['id']}] {len(words)} unique words, {len(topics)} topics -> {course_path.stat().st_size / 1024:.1f} KB")

    cat_path = OUT_DIR / "catalog.json"
    cat_path.write_text(json.dumps({"version": 1, "courses": catalog}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[catalog] saved -> {cat_path}")


if __name__ == "__main__":
    build_all()
