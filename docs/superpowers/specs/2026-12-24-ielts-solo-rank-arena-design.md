# Design Doc: Đấu Trường IELTS Reading Rank Solo (MVP Đợt 1)

**Ngày:** 2026-12-24  
**Phạm vi:** Tích hợp trực tiếp vào **VocabDaily** (dùng chung tài khoản, SQLite/PostgreSQL DB, Sổ tay SRS & Admin Panel).  
**Lộ trình:** Đợt 1 xây trọn vẹn **Reading Rank Solo** (12 đề chuẩn hóa 3 bậc khó + Chấm điểm Server-side + Post-Match Replay + Bảng xếp hạng); Đợt 2 mở rộng **Listening Rank** (Audio MP3 đa giọng + Transcript timestamp).

---

## 1. Vị trí điều hướng & Kiến trúc Frontend
- Giữ nguyên Header 3 tab chính (`Học tập` | `Luyện tập` | `Sổ tay`).
- Thêm sub-tab thứ 3 trong **`Luyện tập`**: `Ôn tập` | `Luyện viết` | **`🏆 Đấu trường IELTS`**.
- Tách riêng logic giao diện Đấu trường sang module mới **`static/arena.js`** (nạp sau `app.js`, không phình to `static/app.js`), tái sử dụng `vocabDeck`, `saveDeckToStorage()`, `showToast()`, `setFocusMode()` của VocabDaily.

---

## 2. Hệ thống 8 Bậc Rank, Yêu cầu Độ khó Bài đọc & Luật 20 Phút (Server-Side)

### A. Ma trận độ khó bài đọc theo từng bậc Rank (8 bậc — Chuẩn 20 phút / 13 câu / trận)

| Bậc Rank | Khoảng RP | Band mục tiêu | Độ dài & Chủ đề bài đọc | Mật độ Paraphrase & Từ vựng | Cơ cấu dạng câu hỏi (13 câu / 20 phút) | Mức độ bẫy nhiễu |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 🥉 **Đồng** *(Bronze)* | `0 – 199` | 4.5 – 5.0 | 550–650 từ · Đời sống, du lịch, tiểu sử, sự kiện cụ thể | Chủ yếu khớp từ khóa trực tiếp + từ đồng nghĩa đơn giản (A2–B1) | 6 Gap-Fill (1 từ) + 4 T/F/NG dễ + 3 MCQ trực diện | Bẫy thấp: câu hỏi đi đúng thứ tự đoạn văn |
| 🥈 **Bạc** *(Silver)* | `200 – 449` | 5.5 | 650–700 từ · Giáo dục, lịch sử, xã hội phổ thông | Paraphrase cấp cụm từ (B1–B2), bắt đầu đổi từ loại | 5 Gap-Fill + 5 T/F/NG + 3 MCQ | Bẫy nhẹ: có 1–2 chi tiết gây nhiễu gần đáp án |
| 🥇 **Vàng** *(Gold)* | `450 – 749` | 6.0 | 700–750 từ · Môi trường, công nghệ, tâm lý học ứng dụng | Paraphrase câu đầy đủ (B2), ít lặp từ gốc trong đề | 4 Gap-Fill + 4 T/F/NG + 3 Matching Info + 2 MCQ | Bẫy trung bình: phân biệt *False* vs *Not Given* rõ rệt |
| 💠 **Bạch Kim** *(Platinum)* | `750 – 1099` | 6.5 | 750–800 từ · Kinh tế, sinh học, kiến trúc, đô thị | Từ vựng học thuật B2–C1, ẩn ý nhẹ giữa 2 câu liền kề | 4 T/F/NG + 4 Matching Headings + 3 Gap-Fill + 2 MCQ | Bẫy cao: từ khóa xuất hiện ở 2 đoạn khác nhau |
| 💎 **Kim Cương** *(Diamond)* | `1100 – 1499` | 7.0 | 800–850 từ · Khoa học nhận thức, nghiên cứu thực nghiệm, chính sách | Paraphrase trừu tượng (C1), nhiều mệnh đề nhượng bộ (*although, whereas*) | 4 Y/N/NG (quan điểm tác giả) + 4 Matching Headings + 3 Summary Gap-Fill + 2 MCQ suy luận | Bẫy sắc: đánh lạc hướng bằng *extreme qualifiers* (`only`, `always`, `never`) |
| 👑 **Cao Thủ** *(Master)* | `1500 – 1999` | 7.5 | 850–900 từ · Triết học khoa học, kinh tế hành vi, khảo cổ học sâu | Văn phong học thuật C1–C2, ẩn dụ, đối chiếu nhiều học giả | 5 Y/N/NG + 4 Matching Features (người–quan điểm) + 4 MCQ suy luận | Rất cao: các học giả phản biện lẫn nhau, cần đọc hiểu lập trường |
| 🔥 **Đại Kiện Tướng** *(Grandmaster)* | `2000+` *(ngoài Top 100)* | 8.0 – 8.5 | 900–950 từ · Học thuật chuyên sâu (Passage 3 chuẩn khó) | Mật độ paraphrase > 85%, từ vựng C2, cấu trúc đảo ngữ & hàm ý | 5 Y/N/NG + 4 Matching Headings/Features + 4 MCQ (main idea / writer's tone) | Cực cao: đáp án nhiễu đúng sự thật nhưng sai câu hỏi |
| 🌌 **Immortal** *(Bất Tử)* | **Top 100 toàn server** có RP `≥ 2000` | 8.5 – 9.0 | 900–950+ từ · Đề tinh tuyển Passage 3 khó nhất (cùng pool Đại Kiện Tướng + đề thử thách mùa) | Paraphrase sâu toàn văn, lập luận nhiều tầng, sắc thái tinh tế | Full tổ hợp khó nhất (Y/N/NG + Matching + Inference MCQ + Summary) | Tối đa — tính động theo BXH thời gian thực; rớt khỏi Top 100 tự về Đại Kiện Tướng |

### B. Luật Thời gian 20 Phút, So Kèo Đối Thủ (Async Ghost Duel) & Công thức RP
1. **Thời gian chuẩn mỗi trận:** **20 phút (1.200 giây)** cho 1 bài Reading chuẩn (13 câu). Hết 20 phút hệ thống tự động nộp bài.
2. **Ghép đối thủ tức thì (Async Ghost Duel):**
   - Người chơi bấm **Tìm trận** → hệ thống ghép ngay với **1 bản ghi thật (Ghost)** của người chơi cùng bậc Rank đã từng làm đúng đề đó (nếu chưa có người chơi thật nào ở bậc đó, dùng **Benchmark Ghost** chuẩn theo Band của bậc Rank). Vào trận trong < 1 giây, không phải chờ hàng chờ.
3. **Luật Thắng / Hòa / Thua & Điểm cộng nộp sớm:**
   - **Quy tắc bất biến:** Thắng/thua quyết định **100% bằng số câu trả lời đúng** — **KHÔNG** cộng điểm tốc độ vào điểm số để vượt mặt đối thủ!
   - **Thắng sạch (`Bạn đúng > Đối thủ`):**
     - Nhận **Base Win RP** (`+22` đến `+32 RP` tùy bậc khó) + **Win Streak Bonus** (`+3 RP/chuỗi`, tối đa `+12`).
     - **Thưởng nộp sớm (chỉ áp dụng khi Thắng):** Nếu hoàn thành dưới 20 phút, cộng thêm `+1 RP` cho mỗi **2 phút dư** (tối đa `+6 RP`, yêu cầu làm ít nhất 4 phút để chống nộp bừa).
   - **Hòa điểm (`Bạn đúng == Đối thủ`):**
     - So sánh **thời gian hoàn thành** làm chỉ số phụ (tie-breaker):
       - **Bạn nhanh hơn đối thủ (Thắng tie-break):** Nhận **`+8` đến `+12 RP`** *(ít hơn rõ rệt so với thắng sạch bằng điểm số, KHÔNG nhận thêm Speed Bonus kép)*.
       - **Bằng cả điểm lẫn giây:** Hòa tuyệt đối (`+3 RP`).
       - **Bạn chậm hơn đối thủ (Thua tie-break):** Trừ nhẹ **`-5 RP`** (hoặc `-0 RP` ở Đồng/Bạc).
   - **Thua (`Bạn đúng < Đối thủ`):**
     - Trừ **`-12` đến `-24 RP`** (không âm dưới `0 RP`, nộp sớm khi thua **KHÔNG** được cộng bất kỳ điểm nào).
4. **Cơ chế lên/rớt bậc Immortal (Top 100):**
   - Điều kiện bắt buộc: `RP >= 2000` **VÀ** nằm trong **Top 100 điểm RP cao nhất toàn server** (đồng điểm ưu tiên Band ước lượng cao hơn, rồi số trận thắng nhiều hơn).
   - Tính động trực tiếp từ query BXH (`RANK() OVER (ORDER BY rp DESC, band_estimate DESC, wins DESC)`), nên vị trí Top 100 luôn cạnh tranh thực tế theo thời gian thực!

---

## 3. Kho đề MVP (12 đề Reading chuẩn hóa)
- Lưu tại `backend/ielts_reading_bank.json` (12 đề hoàn toàn nguyên bản, không vi phạm bản quyền Cambridge):
  - **4 đề Tier 1** (Band 5.0–6.0, ~450 từ, 8–10 câu, 10 phút)
  - **4 đề Tier 2** (Band 6.5–7.5, ~600 từ, 10 câu, 12 phút)
  - **4 đề Tier 3** (Band 7.5–8.5, ~750 từ, 10–12 câu, 15 phút)
- Đủ 4 dạng câu hỏi cốt lõi IELTS Reading:
  1. `tfng` — True / False / Not Given
  2. `mcq` — Multiple Choice (A/B/C/D)
  3. `gap` — Summary / Sentence Completion (chấp nhận nhiều biến thể đáp án hợp lệ)
  4. `matching` — Matching Headings / Paragraph Information
- Mỗi câu hỏi đều có sẵn `evidenceParagraph`, `evidenceQuote`, `trapType` (*Paraphrase Trap / Not Given vs False / Extreme Qualifier / Distractor Detail*), `explanationVi`, và danh sách `vocabHighlights` (từ vựng ăn điểm kèm nghĩa tiếng Việt để bấm **Lưu vào sổ tay** trong 1 chạm sau trận).

---

## 4. Schema Cơ sở dữ liệu (Hỗ trợ cả SQLite & PostgreSQL)
Thêm 2 bảng mới vào `backend/db.py` và `backend/pg_db.py`:
- **`ielts_rank_profiles`**: `user_id (PK)`, `rp`, `band_estimate`, `matches_played`, `wins`, `win_streak`, `best_rp`, `placement_count`, `updated_at`.
- **`ielts_matches`**: `id (PK)`, `user_id`, `passage_id`, `difficulty`, `is_ranked`, `started_at`, `submitted_at`, `duration_sec`, `correct_count`, `total_questions`, `score_pct`, `rp_delta`, `tab_switches`, `answers_json`.

---

## 5. API Backend (`server.py`)
1. `GET /api/arena/profile` — Trả về hồ sơ Rank hiện tại (bậc Rank, RP, Band ước lượng, win streak, danh sách 12 đề kèm trạng thái đã đánh/chưa đánh, lịch sử 10 trận gần nhất). *(Khách chưa đăng nhập vẫn xem được sảnh & đánh thử chế độ Practice; cần đăng nhập để tính điểm Rank & lên BXH).*
2. `POST /api/arena/start` — Body `{ passageId?, difficulty?, mode: "ranked" | "practice" }`. Tự ghép đề chưa làm phù hợp với Rank nếu không chỉ định `passageId`. Trả về `matchId`, `timeLimitSec`, `isRanked`, và đề **đã lọc sạch đáp án**.
3. `POST /api/arena/submit` — Body `{ matchId, answers, tabSwitches }`. Chấm điểm 100% ở server, cập nhật RP/Band, trả về bảng kết quả + từng câu đúng/sai + `evidenceParagraph` + `evidenceQuote` + `explanationVi` + `vocabHighlights`.
4. `GET /api/arena/leaderboard` — Top 20 người chơi theo RP + thứ hạng hiện tại của người dùng.

---

## 6. Trải nghiệm người chơi (3 màn hình trong `Đấu trường IELTS`)
1. **Sảnh Đấu Trường (Lobby):** Thẻ Huy hiệu Rank + thanh RP lên bậc + Band ước lượng + nút CTA lớn **`⚔️ Tìm trận Rank Solo`** (tự chọn đề đúng trình độ) + tùy chọn chọn Tier 1/2/3 hoặc Practice + **Bảng xếp hạng Top 20**.
2. **Phòng Thi Chia Đôi (Split-Screen Focus Mode):**
   - Tự bật Focus Mode ẩn Header/Sidebar; thanh trên cùng có đồng hồ đếm ngược, số câu đã làm, nút nộp bài.
   - **Cột trái:** Bài đọc chia đoạn `A, B, C...` có công cụ bôi vàng (highlight) trực tiếp câu chữ.
   - **Cột phải:** Danh sách câu hỏi tương tác nhanh + thanh nhảy câu (`1..10`).
3. **Màn Hình Hậu Trận (Post-Match Replay):**
   - Hoạt ảnh cộng/trừ RP (`+36 RP`), Band ước lượng trận này, phân tích loại bẫy hay mắc.
   - Xem lại bài đọc với **đoạn bằng chứng được tô xanh** khi bấm vào từng câu hỏi.
   - Khung **Từ vựng ăn điểm trong bài** với nút **`+ Lưu vào sổ tay`** (đẩy thẳng vào `vocabDeck` ở Cấp 0 để ôn theo Thời Điểm Vàng).
