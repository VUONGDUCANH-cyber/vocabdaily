"""Parse the 36 standardized IELTS Reading Markdown exams into backend/ielts_reading_bank.json.

Usage:
    python scripts/build_ielts_reading_bank.py <md_file_1> <md_file_2> ...
"""

import json
import os
import re
import sys
from typing import Any

RANK_MAP = [
    ("immortal", "immortal", "🌌 Immortal", "8.5–9.0", 8),
    ("đại kiện tướng", "grandmaster", "🔥 Đại Kiện Tướng", "8.0–8.5", 7),
    ("cao thủ", "master", "👑 Cao Thủ", "7.5", 6),
    ("kim cương", "diamond", "💎 Kim Cương", "7.0", 5),
    ("bạch kim", "platinum", "💠 Bạch Kim", "6.5", 4),
    ("vàng", "gold", "🥇 Vàng", "6.0", 3),
    ("bạc", "silver", "🥈 Bạc", "5.5", 2),
    ("đồng", "bronze", "🥉 Đồng", "4.5–5.0", 1),
]


def detect_rank(header_line: str) -> tuple[str, str, str, int]:
    low = header_line.lower()
    for needle, key, label, band, tier in RANK_MAP:
        if needle in low:
            return key, label, band, tier
    return "bronze", "🥉 Đồng", "4.5–5.0", 1


def clean_md_inline(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def parse_answer_table(table_text: str) -> dict[int, dict[str, Any]]:
    answers: dict[int, dict[str, Any]] = {}
    for line in table_text.splitlines():
        line = line.strip()
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        if len(cells) < 3:
            continue
        m_num = re.match(r"^(\d+)$", cells[0])
        if not m_num:
            continue
        qnum = int(m_num.group(1))
        raw_ans = re.sub(r"\*\*", "", cells[1]).strip()
        explanation = cells[2].strip()
        # Support slash-separated variants like "A / B" or "colour / color"
        parts = [p.strip() for p in re.split(r"\s*/\s*|\s+or\s+", raw_ans) if p.strip()]
        accepted = []
        for p in parts or [raw_ans]:
            clean_p = re.sub(r"^['\"`]+|['\"`]+$", "", p).strip()
            if clean_p and clean_p not in accepted:
                accepted.append(clean_p)
        answers[qnum] = {
            "answer": accepted[0] if accepted else raw_ans,
            "accepted": accepted or [raw_ans],
            "explanationVi": explanation,
        }
    return answers


def classify_group_type(heading: str, body: str, q_nums: list[int], answers: dict[int, dict]) -> str:
    h_low = (heading + "\n" + body[:260]).lower()
    if "true" in h_low and "false" in h_low and "not given" in h_low:
        return "tfng"
    if "yes" in h_low and "no" in h_low and "not given" in h_low:
        return "ynng"
    if "choose the correct letter" in h_low or re.search(r"^\s*-\s*A\.\s+", body, re.M):
        return "mcq"
    if any(k in h_low for k in ("complete the notes", "complete the summary", "complete the sentences", "one word only", "no more than")):
        return "gap"
    if any(k in h_low for k in ("matching", "heading", "which paragraph", "match each", "list of", "sentence ending")):
        return "matching"
    # Fallback by inspecting answer values
    sample = [str(answers.get(n, {}).get("answer", "")).upper() for n in q_nums]
    if all(a in ("TRUE", "FALSE", "NOT GIVEN") for a in sample if a):
        return "tfng"
    if all(a in ("YES", "NO", "NOT GIVEN") for a in sample if a):
        return "ynng"
    if all(re.match(r"^([A-I]|[ivxIVX]+)$", a) for a in sample if a):
        return "matching"
    return "gap"


def parse_question_group(heading: str, body: str, answers: dict[int, dict]) -> dict[str, Any]:
    m_range = re.search(r"Questions?\s+(\d+)\s*[–-]\s*(\d+)", heading, re.I)
    if m_range:
        q_start, q_end = int(m_range.group(1)), int(m_range.group(2))
        q_nums = list(range(q_start, q_end + 1))
    else:
        q_nums = sorted({int(x) for x in re.findall(r"(?:^|\*\*)\s*(\d{1,2})\s*(?:\*\*|\.)", body, re.M) if 1 <= int(x) <= 13})

    gtype = classify_group_type(heading, body, q_nums, answers)
    lines = body.splitlines()

    if gtype == "mcq":
        # Parse numbered MCQ items with A/B/C/D options
        items = []
        current = None
        intro_lines = []
        for raw in lines:
            s = raw.strip()
            if not s:
                continue
            m_q = re.match(r"^(\d{1,2})\.\s+(.*)$", s)
            m_opt = re.match(r"^[-*]\s+([A-D])\.\s+(.*)$", s)
            if m_q and int(m_q.group(1)) in q_nums:
                if current:
                    items.append(current)
                current = {"num": int(m_q.group(1)), "prompt": m_q.group(2).strip(), "options": []}
            elif m_opt and current is not None:
                current["options"].append({"key": m_opt.group(1), "text": m_opt.group(2).strip()})
            elif current is None:
                intro_lines.append(s)
        if current:
            items.append(current)
        return {
            "heading": heading.strip(),
            "type": "mcq",
            "instruction": " ".join(intro_lines).strip(),
            "questions": items,
        }

    if gtype in ("tfng", "ynng"):
        items = []
        intro_lines = []
        for raw in lines:
            s = raw.strip()
            if not s:
                continue
            m_q = re.match(r"^(\d{1,2})\.\s+(.*)$", s)
            if m_q and int(m_q.group(1)) in q_nums:
                items.append({"num": int(m_q.group(1)), "prompt": m_q.group(2).strip()})
            elif not items:
                intro_lines.append(s)
        opts = ["TRUE", "FALSE", "NOT GIVEN"] if gtype == "tfng" else ["YES", "NO", "NOT GIVEN"]
        return {
            "heading": heading.strip(),
            "type": gtype,
            "instruction": " ".join(intro_lines).strip(),
            "options": opts,
            "questions": items,
        }

    if gtype == "matching":
        # Separate shared options list (e.g., List of Headings i..vii, or A..F researchers/endings) from numbered prompts
        shared_options = []
        items = []
        intro_lines = []
        for raw in lines:
            s = raw.strip()
            if not s:
                continue
            m_opt = re.match(r"^[-*]\s+\*\*([A-I]|[ivxIVX]+)\.\*\*\s*(.*)$", s) or re.match(r"^[-*]\s+([A-I]|[ivxIVX]+)\.\s+(.*)$", s)
            m_q = re.match(r"^(\d{1,2})\.\s+(.*)$", s)
            if m_opt:
                shared_options.append({"key": m_opt.group(1), "text": m_opt.group(2).strip()})
            elif m_q and int(m_q.group(1)) in q_nums:
                items.append({"num": int(m_q.group(1)), "prompt": m_q.group(2).strip()})
            elif not items and not shared_options:
                intro_lines.append(s)
            elif shared_options and not items and s.startswith("**"):
                intro_lines.append(s)
        # If no explicit shared_options (e.g. "Which paragraph A-F contains..."), infer from answers/passage letters
        if not shared_options:
            ans_vals = [str(answers.get(n, {}).get("answer", "")).strip() for n in q_nums]
            if all(re.match(r"^[A-I]$", a) for a in ans_vals if a):
                max_letter = max(max(ans_vals), "F")
                shared_options = [{"key": chr(c), "text": f"Paragraph {chr(c)}"} for c in range(ord("A"), ord(max_letter) + 1)]
        return {
            "heading": heading.strip(),
            "type": "matching",
            "instruction": " ".join(intro_lines).strip(),
            "sharedOptions": shared_options,
            "questions": items,
        }

    # Gap-fill (notes bullets or summary paragraph with **N** __________)
    instruction_lines = []
    content_lines = []
    seen_gap_block = False
    for raw in lines:
        s = raw.strip()
        if not s:
            if seen_gap_block:
                content_lines.append("")
            continue
        if not seen_gap_block and (
            s.lower().startswith("choose ")
            or s.lower().startswith("write ")
            or s.lower().startswith("complete ")
        ):
            instruction_lines.append(s)
        else:
            seen_gap_block = True
            content_lines.append(s)

    return {
        "heading": heading.strip(),
        "type": "gap",
        "instruction": " ".join(instruction_lines).strip(),
        "bodyMarkdown": "\n".join(content_lines).strip(),
        "questions": [{"num": n} for n in q_nums],
    }


def parse_markdown_file(path: str) -> list[dict[str, Any]]:
    with open(path, "r", encoding="utf-8") as f:
        text = f.read()

    # Split into exams by `# ĐỀ XX`
    parts = re.split(r"(?=^# ĐỀ \d+)", text, flags=re.M)
    exams = []
    for chunk in parts:
        chunk = chunk.strip()
        if not chunk.startswith("# ĐỀ "):
            continue
        first_line = chunk.splitlines()[0]
        m_id = re.match(r"^# ĐỀ\s+(\d+)", first_line)
        if not m_id:
            continue
        exam_num = int(m_id.group(1))
        rank_key, rank_label, band_target, rank_tier = detect_rank(first_line)

        m_topic = re.search(r"^\-\s+\*\*Chủ đề:\*\*\s*(.+)$", chunk, re.M)
        topic = m_topic.group(1).strip() if m_topic else "IELTS Reading"

        # Split sections: Reading Passage, Questions 1–13, Đáp án & Giải thích
        m_passage = re.search(r"^## Reading Passage:\s*(.+)$", chunk, re.M)
        m_questions = re.search(r"^## Questions\s+1[–-]13.*$", chunk, re.M)
        m_answers = re.search(r"^## Đáp án\s*&\s*Giải thích.*$", chunk, re.M)
        if not (m_passage and m_questions and m_answers):
            raise ValueError(f"Đề {exam_num} thiếu mục chuẩn (Passage/Questions/Đáp án)")

        title = m_passage.group(1).strip()
        passage_raw = chunk[m_passage.end():m_questions.start()].strip()
        questions_raw = chunk[m_questions.end():m_answers.start()].strip()
        answers_raw = chunk[m_answers.end():].strip()

        paragraphs = [p.strip() for p in re.split(r"\n\s*\n", passage_raw) if p.strip() and not p.strip().startswith("---")]
        answers = parse_answer_table(answers_raw)

        # Split question groups by `### Questions ...`
        group_chunks = re.split(r"(?=^###\s+Questions?\s+)", questions_raw, flags=re.M)
        question_groups = []
        for gc in group_chunks:
            gc = gc.strip()
            if not gc.startswith("### "):
                continue
            glines = gc.splitlines()
            ghead = glines[0].lstrip("#").strip()
            gbody = "\n".join(glines[1:]).strip()
            question_groups.append(parse_question_group(ghead, gbody, answers))

        # Validate 1..13 coverage
        found_qnums = sorted(q["num"] for g in question_groups for q in g["questions"])
        if found_qnums != list(range(1, 14)):
            raise ValueError(f"Đề {exam_num} ({title}): thiếu câu hỏi, found={found_qnums}")
        if sorted(answers.keys()) != list(range(1, 14)):
            raise ValueError(f"Đề {exam_num} ({title}): thiếu đáp án, found={sorted(answers.keys())}")

        word_count = len(re.findall(r"\b\w+\b", " ".join(paragraphs)))
        exams.append({
            "id": f"de-{exam_num:02d}",
            "number": exam_num,
            "rankKey": rank_key,
            "rankLabel": rank_label,
            "rankTier": rank_tier,
            "bandTarget": band_target,
            "title": title,
            "topic": topic,
            "wordCount": word_count,
            "timeLimitSec": 1200,  # 20 minutes standard
            "totalQuestions": 13,
            "paragraphs": paragraphs,
            "questionGroups": question_groups,
            "answers": {str(k): v for k, v in answers.items()},
        })
    return exams


def main() -> None:
    src_files = sys.argv[1:]
    if not src_files:
        print("Usage: python scripts/build_ielts_reading_bank.py <file1.md> [file2.md ...]")
        sys.exit(1)
    all_exams = []
    for p in src_files:
        all_exams.extend(parse_markdown_file(p))
    all_exams.sort(key=lambda e: e["number"])

    out_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "backend", "ielts_reading_bank.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump({"version": 1, "exams": all_exams}, f, ensure_ascii=False, indent=2)

    by_rank: dict[str, int] = {}
    for ex in all_exams:
        by_rank[ex["rankLabel"]] = by_rank.get(ex["rankLabel"], 0) + 1
    print(f"OK: Saved {len(all_exams)} exams ({len(all_exams)*13} questions) to {out_path}")
    for rk, cnt in by_rank.items():
        print(f"  - {rk}: {cnt} đề")


if __name__ == "__main__":
    main()
