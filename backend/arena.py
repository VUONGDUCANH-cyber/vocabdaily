"""IELTS Reading Solo Rank Arena engine.

Implements:
- 8 Rank Tiers including dynamic Top-100 Immortal (RP >= 2000 & global rank <= 100)
- 20-minute (1200s) standard matches with Async Ghost Duel opponents
- Strict server-side grading (answers never sent to client before submit)
- Fair RP formula:
  * Score decides Win/Loss (speed NEVER overrides accuracy)
  * Early-submit Speed Bonus applies ONLY on clean Wins (up to +6 RP)
  * Tie on score breaks by completion time with reduced RP (+8..+12 RP)
  * Anti-farm cap when playing below current Rank tier + tab-switch penalty
"""

import json
import os
import random
import re
from typing import Any, Optional

MATCH_TIME_LIMIT_SEC = 1200  # 20 minutes
SUBMIT_GRACE_SEC = 20

RANK_TIERS = [
    {"key": "bronze", "tier": 1, "label": "🥉 Đồng", "minRp": 0, "maxRp": 199, "band": "4.5–5.0", "color": "#b45309"},
    {"key": "silver", "tier": 2, "label": "🥈 Bạc", "minRp": 200, "maxRp": 449, "band": "5.5", "color": "#64748b"},
    {"key": "gold", "tier": 3, "label": "🥇 Vàng", "minRp": 450, "maxRp": 749, "band": "6.0", "color": "#d97706"},
    {"key": "platinum", "tier": 4, "label": "💠 Bạch Kim", "minRp": 750, "maxRp": 1099, "band": "6.5", "color": "#0284c7"},
    {"key": "diamond", "tier": 5, "label": "💎 Kim Cương", "minRp": 1100, "maxRp": 1499, "band": "7.0", "color": "#4f46e5"},
    {"key": "master", "tier": 6, "label": "👑 Cao Thủ", "minRp": 1500, "maxRp": 1999, "band": "7.5", "color": "#9333ea"},
    {"key": "grandmaster", "tier": 7, "label": "🔥 Đại Kiện Tướng", "minRp": 2000, "maxRp": None, "band": "8.0–8.5", "color": "#dc2626"},
    {"key": "immortal", "tier": 8, "label": "🌌 Immortal", "minRp": 2000, "maxRp": None, "band": "8.5–9.0", "color": "#0f172a"},
]

_GHOST_BENCHMARKS = {
    1: (7, 9, 840, 1060),   # Bronze: 7-9/13, 14-17.5m
    2: (8, 9, 820, 1020),   # Silver
    3: (8, 10, 800, 990),   # Gold
    4: (9, 10, 780, 960),   # Platinum
    5: (9, 11, 760, 940),   # Diamond
    6: (10, 11, 740, 920),  # Master
    7: (10, 12, 720, 900),  # Grandmaster
    8: (11, 12, 680, 860),  # Immortal
}

_GHOST_BOT_NAMES = [
    "Minh Anh (Ghost)", "Gia Huy (Ghost)", "Khánh Linh (Ghost)", "Quốc Bảo (Ghost)",
    "Thảo Vy (Ghost)", "Đức Thịnh (Ghost)", "Ngọc Hân (Ghost)", "Tuấn Kiệt (Ghost)",
]

_BANK_CACHE: Optional[dict[str, Any]] = None


def load_reading_bank(base_dir: Optional[str] = None) -> dict[str, Any]:
    global _BANK_CACHE
    if _BANK_CACHE is not None:
        return _BANK_CACHE
    root = base_dir or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    bank_path = os.path.join(root, "backend", "ielts_reading_bank.json")
    if not os.path.isfile(bank_path):
        return {"version": 1, "exams": []}
    with open(bank_path, "r", encoding="utf-8") as f:
        _BANK_CACHE = json.load(f)
    return _BANK_CACHE


def get_exam_by_id(exam_id: str, base_dir: Optional[str] = None) -> Optional[dict[str, Any]]:
    bank = load_reading_bank(base_dir)
    for ex in bank.get("exams", []):
        if ex.get("id") == exam_id:
            return ex
    return None


def save_reading_bank(bank: dict[str, Any], base_dir: Optional[str] = None) -> None:
    global _BANK_CACHE
    root = base_dir or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    bank_path = os.path.join(root, "backend", "ielts_reading_bank.json")
    tmp_path = bank_path + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(bank, f, ensure_ascii=False, indent=2)
    os.replace(tmp_path, bank_path)
    _BANK_CACHE = bank


def admin_upsert_exam(payload: dict[str, Any], base_dir: Optional[str] = None, exam_id: Optional[str] = None) -> tuple[bool, Any]:
    """Admin-only: create or update an exam in ielts_reading_bank.json."""
    bank = load_reading_bank(base_dir)
    exams = list(bank.get("exams") or [])

    title = str(payload.get("title") or "").strip()
    if not title:
        return False, "Tiêu đề đề thi không được để trống."
    topic = str(payload.get("topic") or "Học thuật").strip()
    rank_tier = max(1, min(8, int(payload.get("rankTier") or 1)))
    tier_info = RANK_TIERS[rank_tier - 1]
    band_target = str(payload.get("bandTarget") or tier_info["band"]).strip()

    raw_paras = payload.get("paragraphs")
    if isinstance(raw_paras, str):
        paragraphs = [p.strip() for p in re.split(r"\n\s*\n", raw_paras) if p.strip()]
    elif isinstance(raw_paras, list):
        paragraphs = [str(p).strip() for p in raw_paras if str(p).strip()]
    else:
        paragraphs = []

    if exam_id:
        idx = next((i for i, e in enumerate(exams) if e.get("id") == exam_id), -1)
        if idx < 0:
            return False, "Không tìm thấy đề thi cần sửa."
        existing = dict(exams[idx])
        existing["title"] = title
        existing["topic"] = topic
        existing["rankTier"] = rank_tier
        existing["rankKey"] = tier_info["key"]
        existing["rankLabel"] = tier_info["label"]
        existing["bandTarget"] = band_target
        if paragraphs:
            existing["paragraphs"] = paragraphs
            existing["wordCount"] = sum(len(p.split()) for p in paragraphs)
        if isinstance(payload.get("questionGroups"), list) and payload["questionGroups"]:
            existing["questionGroups"] = payload["questionGroups"]
        if isinstance(payload.get("answers"), dict) and payload["answers"]:
            existing["answers"] = payload["answers"]
            existing["totalQuestions"] = len(payload["answers"])
        exams[idx] = existing
        saved = existing
    else:
        if not paragraphs:
            return False, "Nội dung bài đọc không được để trống."
        next_num = max((int(e.get("number") or 0) for e in exams), default=0) + 1
        new_id = f"de-{next_num:02d}"
        q_groups = payload.get("questionGroups")
        answers = payload.get("answers")
        if not isinstance(q_groups, list) or not q_groups or not isinstance(answers, dict) or not answers:
            return False, "Cần cung cấp danh sách câu hỏi và đáp án hợp lệ."
        saved = {
            "id": new_id,
            "number": next_num,
            "title": title,
            "topic": topic,
            "rankTier": rank_tier,
            "rankKey": tier_info["key"],
            "rankLabel": tier_info["label"],
            "bandTarget": band_target,
            "timeLimitSec": MATCH_TIME_LIMIT_SEC,
            "wordCount": sum(len(p.split()) for p in paragraphs),
            "totalQuestions": len(answers),
            "paragraphs": paragraphs,
            "questionGroups": q_groups,
            "answers": answers,
        }
        exams.append(saved)

    bank["exams"] = exams
    save_reading_bank(bank, base_dir=base_dir)
    return True, saved


def compute_rank_tier(rp: int, global_rank_pos: Optional[int] = None) -> dict[str, Any]:
    score = max(0, int(rp or 0))
    if score >= 2000 and global_rank_pos is not None and 1 <= int(global_rank_pos) <= 100:
        info = dict(RANK_TIERS[7])  # Immortal (Top 100 with RP >= 2000)
        info["division"] = ""
        info["divisionLabel"] = "Immortal"
        info["divMinRp"] = 2000
        info["divMaxRp"] = None
        return info
    if score >= 2000:
        info = dict(RANK_TIERS[6])  # Grandmaster
        info["division"] = ""
        info["divisionLabel"] = "Đại Kiện Tướng"
        info["divMinRp"] = 2000
        info["divMaxRp"] = None
        return info
    matched = dict(RANK_TIERS[0])
    for info in RANK_TIERS[:6]:
        if info["minRp"] <= score <= (info["maxRp"] if info["maxRp"] is not None else 10**9):
            matched = dict(info)
            break

    # Sub-divide Tiers 1-6 into III -> II -> I (~2-5 wins per promotion) so players feel fast progress
    t_min = int(matched["minRp"])
    t_max = int(matched["maxRp"])
    span = (t_max - t_min) + 1
    step = span // 3
    b1 = t_min + step - 1
    b2 = t_min + step * 2 - 1
    if score <= b1:
        div, d_min, d_max = "III", t_min, b1
    elif score <= b2:
        div, d_min, d_max = "II", b1 + 1, b2
    else:
        div, d_min, d_max = "I", b2 + 1, t_max

    base_name = matched["label"].split(" ", 1)[1] if " " in matched["label"] else matched["label"]
    matched["division"] = div
    matched["divisionLabel"] = f"{base_name} {div}"
    matched["divMinRp"] = d_min
    matched["divMaxRp"] = d_max
    return matched


def strip_answers_for_client(exam: dict[str, Any]) -> dict[str, Any]:
    """Return a client-safe copy of an exam WITHOUT the answer key or explanations."""
    return {
        "id": exam["id"],
        "number": exam["number"],
        "rankKey": exam["rankKey"],
        "rankLabel": exam["rankLabel"],
        "rankTier": exam["rankTier"],
        "bandTarget": exam["bandTarget"],
        "title": exam["title"],
        "topic": exam["topic"],
        "wordCount": exam["wordCount"],
        "timeLimitSec": MATCH_TIME_LIMIT_SEC,
        "totalQuestions": exam["totalQuestions"],
        "paragraphs": exam["paragraphs"],
        "questionGroups": exam["questionGroups"],
    }


def list_exam_catalog(played_ranked_ids: set[str], base_dir: Optional[str] = None) -> list[dict[str, Any]]:
    bank = load_reading_bank(base_dir)
    out = []
    for ex in bank.get("exams", []):
        out.append({
            "id": ex["id"],
            "number": ex["number"],
            "rankKey": ex["rankKey"],
            "rankLabel": ex["rankLabel"],
            "rankTier": ex["rankTier"],
            "bandTarget": ex["bandTarget"],
            "title": ex["title"],
            "topic": ex["topic"],
            "wordCount": ex["wordCount"],
            "timeLimitSec": MATCH_TIME_LIMIT_SEC,
            "totalQuestions": ex["totalQuestions"],
            "playedRanked": ex["id"] in played_ranked_ids,
        })
    return out


def pick_recommended_exam(
    player_tier: int,
    played_ranked_ids: set[str],
    preferred_rank_key: str = "",
    base_dir: Optional[str] = None,
) -> Optional[dict[str, Any]]:
    bank = load_reading_bank(base_dir)
    exams = bank.get("exams", [])
    if not exams:
        return None

    if preferred_rank_key:
        matching = [e for e in exams if e["rankKey"] == preferred_rank_key]
        unplayed = [e for e in matching if e["id"] not in played_ranked_ids]
        if unplayed:
            return random.choice(unplayed)
        if matching:
            return random.choice(matching)

    # Prefer unplayed exams at exact player tier, then closest tier
    unplayed_all = [e for e in exams if e["id"] not in played_ranked_ids]
    pool = unplayed_all if unplayed_all else exams
    pool_sorted = sorted(pool, key=lambda e: (abs(int(e["rankTier"]) - int(player_tier)), random.random()))
    return pool_sorted[0]


def build_benchmark_ghost(rank_tier: int, seed_key: str = "") -> dict[str, Any]:
    tier = max(1, min(8, int(rank_tier or 1)))
    lo_c, hi_c, lo_t, hi_t = _GHOST_BENCHMARKS[tier]
    rng = random.Random(seed_key or None)
    return {
        "name": rng.choice(_GHOST_BOT_NAMES),
        "correct": rng.randint(lo_c, hi_c),
        "durationSec": rng.randint(lo_t, hi_t),
        "isBenchmark": True,
    }


def _normalize_answer(val: Any) -> str:
    s = str(val or "").strip().lower()
    s = re.sub(r"\s+", " ", s)
    s = s.strip(".,;:!?\"'`()[]")
    # Common IELTS shorthand normalization
    aliases = {"t": "true", "f": "false", "ng": "not given", "y": "yes", "n": "no"}
    return aliases.get(s, s)


def _extract_question_meta_map(exam: dict[str, Any]) -> dict[int, dict[str, Any]]:
    """Map question number -> {prompt, type, heading} from exam questionGroups."""
    qmap: dict[int, dict[str, Any]] = {}
    for grp in exam.get("questionGroups") or []:
        gtype = str(grp.get("type") or "")
        heading = str(grp.get("heading") or "")
        body_md = str(grp.get("bodyMarkdown") or "")
        body_lines = [ln.strip() for ln in body_md.splitlines() if ln.strip()]
        for q in grp.get("questions") or []:
            try:
                num = int(q.get("num") or 0)
            except (TypeError, ValueError):
                continue
            if num <= 0:
                continue
            prompt = str(q.get("prompt") or "").strip()
            if not prompt and body_lines:
                pat = re.compile(rf"(?:\*\*{num}\*\*|\b{num}\b)\s*_+")
                for ln in body_lines:
                    if pat.search(ln):
                        prompt = re.sub(r"^[-*•]\s*", "", ln)
                        prompt = re.sub(r"\*\*([^*]+)\*\*", r"\1", prompt).strip()
                        break
            qmap[num] = {
                "prompt": prompt,
                "type": gtype,
                "heading": heading,
            }
    return qmap


def _find_evidence_in_paragraphs(
    paragraphs: list[str],
    explanation_vi: str,
    correct_answer: str,
    question_prompt: str,
) -> tuple[Optional[int], str, str]:
    """Locate the best-matching paragraph index, label, and exact sentence in the passage."""
    if not paragraphs:
        return None, "", ""

    # 1. Extract quoted English phrases from explanationVi (e.g. *"a retired postman"* or "rubber seal")
    raw_quotes = re.findall(r'["“]([^"”]{3,140})["”]', explanation_vi or "")
    candidates: list[str] = [q.strip() for q in raw_quotes if len(q.strip()) >= 3]
    ans_clean = str(correct_answer or "").strip()
    if ans_clean and ans_clean.upper() not in ("TRUE", "FALSE", "NOT GIVEN", "YES", "NO", "A", "B", "C", "D"):
        candidates.append(ans_clean)

    best_idx: Optional[int] = None
    best_phrase = ""
    best_score = 0

    for idx, para in enumerate(paragraphs):
        p_low = para.lower()
        for phrase in candidates:
            ph_low = phrase.lower().strip(".,;:!? ")
            if not ph_low:
                continue
            if ph_low in p_low:
                sc = len(ph_low) + 50
                if sc > best_score:
                    best_score = sc
                    best_idx = idx
                    best_phrase = phrase
            else:
                words = [w for w in re.findall(r"[a-z]{4,}", ph_low)]
                if len(words) >= 2:
                    hits = sum(1 for w in words if w in p_low)
                    if hits >= max(2, int(len(words) * 0.6)):
                        sc = hits * 10
                        if sc > best_score:
                            best_score = sc
                            best_idx = idx
                            best_phrase = words[0]

    # 2. Fallback: match content keywords from question_prompt (useful for NOT GIVEN / MCQ)
    if best_idx is None and question_prompt:
        stop = {"that", "this", "with", "from", "have", "were", "been", "they", "their", "about", "which", "when", "what", "most", "more", "than", "into", "some", "only", "also", "other"}
        q_words = [w for w in re.findall(r"[a-z]{4,}", question_prompt.lower()) if w not in stop]
        for idx, para in enumerate(paragraphs):
            p_low = para.lower()
            hits = sum(1 for w in q_words if w in p_low)
            if hits > best_score:
                best_score = hits
                best_idx = idx
                best_phrase = next((w for w in q_words if w in p_low), "")

    if best_idx is None:
        return None, "", ""

    para_text = paragraphs[best_idx]
    m_lbl = re.match(r"^\*{0,2}([A-H])\s*[.:)\-]\*{0,2}\s+", para_text.strip())
    para_label = f"Đoạn {m_lbl.group(1)}" if m_lbl else f"Đoạn {best_idx + 1}"

    # Extract the specific sentence containing best_phrase
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", para_text) if s.strip()]
    quote_sentence = ""
    if best_phrase:
        bp_low = best_phrase.lower().strip(".,;:!? ")
        for s in sentences:
            if bp_low in s.lower():
                quote_sentence = s
                break
    if not quote_sentence and sentences:
        quote_sentence = sentences[0]

    return best_idx, para_label, quote_sentence


def _build_detailed_rationale(
    *,
    qtype: str,
    correct_answer: str,
    user_answer: str,
    is_ok: bool,
    explanation_vi: str,
    para_label: str,
) -> str:
    """Clean raw markdown asterisks and produce a clear, well-reasoned Vietnamese rationale."""
    cleaned = re.sub(r"\*+([^*]+)\*+", r"«\1»", str(explanation_vi or "").strip())
    cleaned = cleaned.replace("«", '"').replace("»", '"')
    cleaned = re.sub(r'"{2,}', '"', cleaned).strip()

    ans_up = str(correct_answer or "").strip().upper()
    prefix = ""
    if qtype == "tfng" or ans_up in ("TRUE", "FALSE", "NOT GIVEN", "YES", "NO"):
        if ans_up in ("TRUE", "YES"):
            prefix = "Thông tin trong câu hỏi hoàn toàn khớp với nội dung bài đọc"
        elif ans_up in ("FALSE", "NO"):
            prefix = "Thông tin trong câu hỏi mâu thuẫn trực tiếp với bài đọc"
        elif ans_up == "NOT GIVEN":
            prefix = "Bài đọc không cung cấp đủ dữ kiện để xác nhận hay bác bỏ phát biểu này"
    elif qtype == "gap":
        prefix = f'Điền "{correct_answer}" để đảm bảo đúng nghĩa và ngữ pháp theo nguyên văn bài đọc'
    elif qtype in ("mcq", "matching"):
        prefix = f'Phương án {correct_answer} là đáp án chính xác nhất theo lập luận của tác giả'

    loc = f" (xem {para_label})" if para_label else ""
    parts = []
    if prefix:
        parts.append(f"{prefix}{loc}.")
    if cleaned:
        parts.append(cleaned)
    if not is_ok and user_answer:
        parts.append(f'Bạn đã chọn "{user_answer}" — hãy đối chiếu lại từ khóa paraphrase trong dẫn chứng bên dưới.')
    elif not is_ok and not user_answer:
        parts.append("Bạn đã bỏ trống câu này — hãy xem dẫn chứng bên dưới để nắm cách định vị từ khóa nhanh hơn.")
    return " ".join(parts).strip()


def grade_exam_submission(exam: dict[str, Any], user_answers: dict[str, Any]) -> dict[str, Any]:
    answer_key = exam.get("answers") or {}
    paragraphs = [str(p) for p in (exam.get("paragraphs") or [])]
    qmeta_map = _extract_question_meta_map(exam)
    details = []
    correct_count = 0
    total = int(exam.get("totalQuestions") or len(answer_key) or 13)

    for qnum in range(1, total + 1):
        key_str = str(qnum)
        meta = answer_key.get(key_str) or {}
        accepted_raw = meta.get("accepted") or ([meta.get("answer")] if meta.get("answer") else [])
        accepted_norm = {_normalize_answer(a) for a in accepted_raw if a}
        raw_user = user_answers.get(key_str, user_answers.get(qnum, ""))
        user_norm = _normalize_answer(raw_user)
        is_ok = bool(user_norm and user_norm in accepted_norm)
        if is_ok:
            correct_count += 1

        qinfo = qmeta_map.get(qnum) or {}
        qprompt = str(qinfo.get("prompt") or "")
        qtype = str(qinfo.get("type") or "")
        raw_exp = str(meta.get("explanationVi") or "")
        corr_ans = str(meta.get("answer") or "")
        p_idx, p_label, p_quote = _find_evidence_in_paragraphs(paragraphs, raw_exp, corr_ans, qprompt)
        detailed_exp = _build_detailed_rationale(
            qtype=qtype,
            correct_answer=corr_ans,
            user_answer=str(raw_user or "").strip(),
            is_ok=is_ok,
            explanation_vi=raw_exp,
            para_label=p_label,
        )

        details.append({
            "num": qnum,
            "userAnswer": str(raw_user or "").strip(),
            "correctAnswer": corr_ans,
            "isCorrect": is_ok,
            "explanationVi": detailed_exp,
            "questionPrompt": qprompt,
            "questionType": qtype,
            "evidenceParagraphIndex": p_idx,
            "evidenceParagraphLabel": p_label,
            "evidenceQuote": p_quote,
        })

    score_pct = round((correct_count / total) * 100, 1) if total > 0 else 0.0
    return {
        "correctCount": correct_count,
        "totalQuestions": total,
        "scorePct": score_pct,
        "details": details,
    }


def compute_match_outcome_and_rp(
    *,
    correct_count: int,
    total_questions: int,
    duration_sec: int,
    ghost_correct: int,
    ghost_duration_sec: int,
    exam_tier: int,
    player_tier: int,
    current_win_streak: int,
    is_ranked: bool,
    tab_switches: int = 0,
) -> dict[str, Any]:
    """Compute Win/Tie-Break/Draw/Loss and RP delta strictly following the approved rules."""
    clamped_dur = max(1, min(MATCH_TIME_LIMIT_SEC, int(duration_sec or MATCH_TIME_LIMIT_SEC)))
    ghost_dur = max(1, min(MATCH_TIME_LIMIT_SEC, int(ghost_duration_sec or 900)))

    speed_bonus = 0
    streak_bonus = 0
    tab_penalty = False
    anti_farm_capped = False

    if correct_count > ghost_correct:
        outcome = "win"
        base_rp = 22 + min(10, exam_tier * 2)  # +24 .. +32
        streak_bonus = min(12, max(0, int(current_win_streak)) * 3)
        # Early-submit speed bonus applies ONLY on a clean Win (min 4 min played to prevent spam)
        if 240 <= clamped_dur < MATCH_TIME_LIMIT_SEC:
            remaining_sec = MATCH_TIME_LIMIT_SEC - clamped_dur
            speed_bonus = min(6, remaining_sec // 120)
        raw_rp = base_rp + streak_bonus + speed_bonus
    elif correct_count == ghost_correct:
        if clamped_dur < ghost_dur:
            outcome = "tie_win"
            # Reduced RP when winning solely by time tie-breaker (no double speed bonus!)
            raw_rp = 8 + min(4, exam_tier // 2)  # +8 .. +12
        elif clamped_dur == ghost_dur:
            outcome = "draw"
            raw_rp = 3
        else:
            outcome = "tie_loss"
            raw_rp = 0 if player_tier <= 2 else -5
    else:
        outcome = "loss"
        raw_rp = -(12 + min(12, exam_tier * 2))  # -14 .. -24

    if not is_ranked:
        return {
            "outcome": outcome,
            "rpDelta": 0,
            "speedBonus": 0,
            "streakBonus": 0,
            "tabPenaltyApplied": False,
            "antiFarmCapped": False,
        }

    # Anti-farm cap: playing an exam 2+ tiers below current rank caps positive RP at +8
    if raw_rp > 8 and exam_tier <= (player_tier - 2):
        raw_rp = 8
        anti_farm_capped = True

    # Tab-switch penalty: > 3 tab switches cuts positive RP gain in half
    if raw_rp > 0 and int(tab_switches or 0) > 3:
        raw_rp = max(1, raw_rp // 2)
        tab_penalty = True

    return {
        "outcome": outcome,
        "rpDelta": int(raw_rp),
        "speedBonus": int(speed_bonus) if not anti_farm_capped else 0,
        "streakBonus": int(streak_bonus) if not anti_farm_capped else 0,
        "tabPenaltyApplied": tab_penalty,
        "antiFarmCapped": anti_farm_capped,
    }


def estimate_match_band(correct_count: int, total_questions: int, exam_tier: int) -> float:
    ratio = (correct_count / total_questions) if total_questions > 0 else 0.0
    # Base band ceiling scales with exam tier (Bronze ~6.0 max, Immortal ~9.0 max)
    tier_anchor = 4.5 + (exam_tier * 0.5)  # 5.0 .. 8.5
    band = tier_anchor + (ratio - 0.65) * 3.0
    band = max(4.0, min(9.0, band))
    return round(band * 2) / 2  # Round to nearest 0.5 IELTS band
