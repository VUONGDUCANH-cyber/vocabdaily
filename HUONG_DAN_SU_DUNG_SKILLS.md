# Sổ Tay Học & Sử Dụng 7 Bộ AI Skill trên Antigravity

> Tài liệu tổng hợp toàn bộ **7 công cụ/skill từ GitHub** đã cài đặt vào hệ thống toàn cục (`~/.gemini/config/`) của bạn, dùng chung cho cả **Antigravity App** và **Antigravity IDE** trên mọi dự án.

---

## 1. Bản đồ tổng quan 7 công cụ

| # | Tên công cụ | Phiên bản | Nhóm việc | Dùng tốt nhất khi nào? |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Ponytail** | MIT | Code tối giản | Sửa/viết code ngắn gọn nhất có thể, tránh over-engineering & bloat |
| 2 | **Graphify** | `v0.9.130` | Hiểu codebase | Lập bản đồ tri thức (knowledge graph) cho dự án lớn, truy vấn kiến trúc & luồng gọi hàm |
| 3 | **Addy Osmani Agent Skills** | `v0.6.19` | Quy trình SDLC | Đi theo quy trình kỹ thuật chuẩn Spec → Plan → Build → Test → Review → Ship (26 skill + 5 subagent) |
| 4 | **Superpowers** | `v7.1.0` | Kỷ luật kỹ thuật | Ép agent hỏi rõ yêu cầu (brainstorm), lập kế hoạch từng bước, debug có hệ thống & kiểm chứng bằng chứng trước khi báo xong |
| 5 | **UI/UX Pro Max** | `v2.15.0` | Hệ thống UI/UX | Tra cứu bảng màu, cặp font, 80 style, 141 quy tắc UX theo ngành nghề & 23 tech stack + tạo Design System (`MASTER.md`, `tokens.css`) |
| 6 | **Impeccable** | `v4.13.20` | Kiểm duyệt & tinh chỉnh UI | Chấm điểm (`critique`), audit lỗi (`audit`), làm đẹp/chỉnh chu (`polish`, `bolder`, `quieter`, `layout`, `typeset`) trên giao diện sẵn có + quét 63 lỗi AI-slop |
| 7 | **Hallmark** | `v2.0.0` | Thiết kế trang mới | Xây dựng trang web/landing page mới thật "có gu", không mang vẻ AI tạo nhờ 50 theme vật liệu & quy tắc Floor/Reflex/Finish |

### Sơ đồ chọn nhanh công cụ theo tình huống

```mermaid
flowchart TD
    Start["Bạn sắp làm gì?"] --> Q1{"Hiểu codebase / tài liệu?"}
    Q1 -->|Có| G["Graphify (/graphify .)"]
    Q1 -->|Không| Q2{"Thiết kế / sửa giao diện UI?"}
    Q2 -->|Trang mới hoàn toàn| H["Hallmark (50 theme vật liệu)"]
    Q2 -->|Đánh giá / sửa trang cũ| I["Impeccable (critique, audit, polish)"]
    Q2 -->|Chọn màu, font, Design System theo ngành| U["UI/UX Pro Max (search.py)"]
    Q2 -->|Không - Làm logic / code| Q3{"Độ phức tạp công việc?"}
    Q3 -->|Nhỏ / muốn gọn tối đa| P["Ponytail (lite / full / ultra)"]
    Q3 -->|Tính năng vừa & lớn, cần hỏi kỹ từ đầu| S["Superpowers (brainstorm → plan → verify)"]
    Q3 -->|Cần review 5 trục / bảo mật / hiệu năng / SDLC| A["Agent Skills (26 skill + 5 subagent)"]
```

---

## 2. Cơ chế hoạt động trên Antigravity App & Antigravity IDE

- **Phạm vi toàn cục:** Cả 7 bộ đều nằm trong `C:\Users\Admin\.gemini\config\` (`plugins/` và `skills/`), nên **tự động có sẵn ở mọi dự án** bạn mở trên Antigravity App và Antigravity IDE.
- **Kích hoạt tự động theo ngữ cảnh (Progressive Disclosure):**
  - Trong **Sidebar Chat / Agent Mode**, agent luôn thấy tên và mô tả của các skill. Khi câu chat của bạn khớp việc nào, agent tự đọc `SKILL.md` và làm theo quy trình đó.
  - **Tab Autocomplete** và **Inline Command (`Ctrl+I`)** trên IDE chỉ dùng để sửa nhanh tại con trỏ, **không** kích hoạt các workflow skill dài.
  - **Muốn chắc chắn 100% dùng đúng bộ nào:** Hãy nhắc trực tiếp tên bộ trong câu chat (ví dụ: *"Dùng `impeccable critique`..."*, *"Dùng `ponytail`..."*).
- **Nếu đang mở Antigravity IDE từ trước khi cài:** Hãy **Reload Window** (hoặc mở cửa sổ mới) để IDE cập nhật danh sách trong **Customizations → Plugins**.

---

## 3. Hướng dẫn chi tiết từng công cụ

### 3.1. Ponytail — Chế độ "Lazy Senior Dev" (Code ít nhất, giải quyết trọn vẹn)

- **Vị trí cài:** `C:\Users\Admin\.gemini\config\skills\ponytail\SKILL.md`
- **Tư duy cốt lõi:** *"Code tốt nhất là code không phải viết."* Ưu tiên dùng lại code/thư viện chuẩn sẵn có, không thêm wrapper, config hay abstraction thừa, nhưng **không bao giờ cắt xén** bảo mật, validation, xử lý lỗi chống mất dữ liệu hay test cho logic phức tạp.
- **3 mức độ sử dụng:**
  - `lite`: Làm đúng yêu cầu, chỉ gợi ý thêm phương án gọn hơn trong 1 dòng để bạn chọn.
  - `full` *(mặc định)*: Áp dụng trọn bộ quy tắc tối giản; cuối câu trả lời ghi rõ những gì đã bỏ qua/chưa kiểm tra và rủi ro cần lưu ý.
  - `ultra`: Phản biện lại chính yêu cầu trước khi code nếu thấy phần nào chưa thực sự cần thiết.
- **Cách kích hoạt & tắt:**
  - Kích hoạt: Nhắc `"ponytail"`, `"be lazy"`, `"simplest solution"`, `"yagni"`, hoặc gõ `/ponytail lite|full|ultra`.
  - Tắt trong phiên: Nói `"stop ponytail"` hoặc `"normal mode"`.
- **Prompt mẫu:**
  > *"Bật ponytail chế độ full: thêm nút lọc công việc chưa hoàn thành trong `index.html`, giữ diff ngắn nhất có thể."*

---

### 3.2. Graphify — Bản đồ tri thức (Knowledge Graph) cho Codebase

- **Vị trí cài:** `C:\Users\Admin\.gemini\config\plugins\graphify\` + CLI `graphify` (`v0.9.130`, cài qua `uv` với Python 3.13)
- **Tư duy cốt lõi:** Quét mã nguồn bằng `tree-sitter` AST hoàn toàn cục bộ (miễn phí, không gọi LLM cho code) để tạo đồ thị tri thức với các cụm module (*communities*) và nút trung tâm (*god nodes*), giúp agent tra cứu kiến trúc thay vì grep từng file.
- **Quy tắc tự động:**
  - **Chưa có `graphify-out/`:** Không tự chạy. Bạn cần gọi lần đầu để dựng đồ thị.
  - **Đã có `graphify-out/`:** Tự động ưu tiên tra cứu trên đồ thị khi bạn hỏi về kiến trúc hoặc luồng kết nối giữa các file.
- **3 file kết quả sinh ra trong `graphify-out/`:**
  - `graph.html`: Đồ thị tương tác mở trên trình duyệt (click node, lọc cụm, tìm kiếm).
  - `GRAPH_REPORT.md`: Báo cáo tổng hợp các thành phần lõi và kết nối bất ngờ.
  - `graph.json`: Dữ liệu đồ thị lưu lâu dài để truy vấn qua nhiều phiên làm việc.
- **Lệnh trong chat:**
  - `/graphify .` — Quét toàn bộ thư mục dự án hiện tại.
  - `/graphify . --update` — Cập nhật tăng dần chỉ các file mới/vừa sửa.
  - `/graphify . --watch` — Theo dõi thư mục và tự cập nhật đồ thị khi code đổi.
  - `/graphify query "<câu hỏi>"` — Truy vấn ngữ cảnh theo đồ thị.
  - `/graphify path "A" "B"` — Tìm đường liên kết ngắn nhất giữa 2 khái niệm/hàm.
  - `/graphify explain "TenHam"` — Giải thích vai trò và mọi kết nối của 1 node.
- **Lệnh PowerShell trực tiếp (tùy chọn):**
  ```powershell
  graphify --version
  graphify query "luồng lưu dữ liệu hoạt động thế nào?"
  graphify path "index.html" "server.py"
  ```

---

### 3.3. Addy Osmani Agent Skills — Bộ 26 Skill & 5 Subagent Chuẩn Production

- **Vị trí cài:** `C:\Users\Admin\.gemini\config\plugins\agent-skills\` (`v0.6.19`)
- **Tư duy cốt lõi:** Chuẩn hóa toàn bộ vòng đời kỹ thuật phần mềm (**Define → Plan → Build → Verify → Review → Ship**) như một đội ngũ kỹ sư senior.
- **Các skill tiêu biểu theo giai đoạn:**
  - **Định hình & lập kế hoạch:** `idea-refine`, `interview-me`, `spec-driven-development`, `planning-and-task-breakdown`, `constraint-driven-development` (khóa chuẩn chất lượng vào `CONSTRAINTS.md`).
  - **Thiết kế & lập trình:** `api-and-interface-design`, `frontend-ui-engineering`, `incremental-implementation`, `test-driven-development`, `code-simplification`, `source-driven-development`.
  - **Kiểm lỗi, tối ưu & bảo mật:** `debugging-and-error-recovery`, `code-review-and-quality` (review 5 trục), `security-and-hardening`, `performance-optimization`, `accessibility-engineering` (WCAG 2.2 AA), `doubt-driven-development` (phản biện quyết định rủi ro cao).
  - **Vận hành & bàn giao:** `git-workflow-and-versioning`, `ci-cd-and-automation`, `observability-and-instrumentation`, `documentation-and-adrs`, `deprecation-and-migration`, `shipping-and-launch`.
- **5 Subagent chuyên môn đi kèm (có thể yêu cầu gọi đích danh):**
  - `code-reviewer` — Review toàn diện trước khi merge.
  - `security-auditor` — Quét lỗ hổng, phân tích mối đe dọa bảo mật.
  - `test-engineer` — Thiết kế chiến lược test & viết test coverage.
  - `accessibility-auditor` — Kiểm định chuẩn truy cập WCAG.
  - `web-performance-auditor` — Tối ưu Core Web Vitals (LCP, INP, CLS).
- **Prompt mẫu:**
  > *"Dùng `agent-skills` (`code-review-and-quality` và subagent `security-auditor`) đánh giá file `server.py` và đề xuất các điểm cần gia cố bảo mật."*

---

### 3.4. Superpowers — Phương pháp làm việc kỷ luật cho Agent

- **Vị trí cài:** `C:\Users\Admin\.gemini\config\plugins\superpowers\` (`v7.1.0`)
- **Tư duy cốt lõi:** Chống tình trạng AI "vội vàng code ngay khi chưa hiểu rõ yêu cầu" hoặc "tự nhận đã sửa xong khi chưa chạy test".
- **15 skill cốt lõi tạo thành một chuỗi làm việc chặt chẽ:**
  1. `brainstorming`: Bắt buộc hỏi làm rõ ý tưởng & chốt thiết kế trước khi tạo tính năng mới.
  2. `writing-plans`: Chia spec thành từng bước nhỏ, rõ ràng tới mức không thể làm sai.
  3. `using-git-worktrees`: Tạo nhánh/workspace tách biệt an toàn khi làm tính năng lớn.
  4. `executing-plans` / `subagent-driven-development` / `dispatching-parallel-agents`: Triển khai theo kế hoạch hoặc chia nhiều subagent chạy song song các tác vụ độc lập.
  5. `test-driven-development`: Viết test thất bại trước (Red) → viết code tối thiểu để pass (Green) → refactor.
  6. `systematic-debugging`: Tìm tận gốc nguyên nhân trước khi đề xuất bản vá.
  7. `requesting-code-review` & `receiving-code-review`: Review có kỷ luật kỹ thuật.
  8. `verification-before-completion`: Bắt buộc chạy lệnh kiểm chứng thực tế trước khi tuyên bố hoàn tất.
  9. `finishing-a-development-branch`: Đóng nhánh sạch sẽ (merge/PR/dọn dẹp).
- **Prompt mẫu:**
  > *"Dùng `superpowers`: tôi muốn thêm tính năng nhắc hạn công việc cho `to-do-app`. Hãy brainstorm với tôi trước, chốt thiết kế rồi mới lập kế hoạch chi tiết."*

---

### 3.5. UI/UX Pro Max — Kho dữ liệu & Engine tạo Design System Offline

- **Vị trí cài:** `C:\Users\Admin\.gemini\config\plugins\ui-ux-pro-max\` (`v2.15.0`)
- **Thành phần gồm 7 skill:** `ui-ux-pro-max` (chính) + `design-system`, `ui-styling`, `design`, `brand`, `banner-design`, `slides`.
- **Kho dữ liệu tra cứu offline bằng Python (không cần Node.js):**
  - 80 UI styles (51 active), 194 bảng màu & quy tắc ngành nghề, 74 cặp Google Fonts, 141 quy tắc UX/Accessibility, 105 icon chuẩn, 20 preset GSAP, 25 loại biểu đồ, 23 tech stacks.
- **Cách dùng trong chat:**
  - **Tự động:** Chỉ cần yêu cầu thiết kế/nâng cấp UI kèm lĩnh vực & tech stack.
  - **Lưu Design System cố định cho dự án:**
    > *"Dùng `ui-ux-pro-max` tạo và lưu Design System cho dự án Taskly kèm file xem trước `preview.html` và `tokens.css`."*
    *(Sinh ra thư mục `design-system/<ten-du-an>/` gồm `MASTER.md`, `preview.html`, `tokens.css`, `tokens.json` để mọi trang tuân theo thống nhất).*
- **Tra cứu thủ công trong PowerShell:**
  ```powershell
  # Tạo trọn bộ Design System gợi ý
  python "C:\Users\Admin\.gemini\config\plugins\ui-ux-pro-max\skills\ui-ux-pro-max\scripts\search.py" "productivity todo app" --design-system -p "Taskly"

  # Tra cứu theo mảng (--domain: style, color, typography, ux, chart, landing, icons, gsap)
  python "C:\Users\Admin\.gemini\config\plugins\ui-ux-pro-max\skills\ui-ux-pro-max\scripts\search.py" "bento grid clean" --domain style

  # Tra cứu theo tech stack (html-tailwind, react, nextjs, vue, flutter...)
  python "C:\Users\Admin\.gemini\config\plugins\ui-ux-pro-max\skills\ui-ux-pro-max\scripts\search.py" "responsive modal focus" --stack html-tailwind
  ```

---

### 3.6. Impeccable — 24 Lệnh Tinh Chỉnh UI & Bộ Quét 63 Lỗi AI-Slop

- **Vị trí cài:** `C:\Users\Admin\.gemini\config\plugins\impeccable\` (`v4.13.20`, đã cài sẵn engine Windows `impeccable.exe` không cần Node.js)
- **Tư duy cốt lõi:** Mạnh nhất khi **cải thiện và kiểm duyệt giao diện đã có sẵn**. Thay vì nói chung chung *"làm đẹp hơn"*, bạn gọi đúng động từ playbook cho một phần cụ thể.
- **Thiết lập 1 lần cho dự án:**
  - `/impeccable init` — Đọc dự án và tạo `PRODUCT.md`.
  - `/impeccable document` — Ghi lại hệ thống thiết kế hiện tại vào `DESIGN.md`.
- **24 lệnh chia thành 5 nhóm:**
  - **Đánh giá (Review):** `critique` (chấm điểm UX), `audit` (kiểm tra accessibility, hiệu năng, responsive theo mức P0–P3).
  - **Điều chỉnh phong cách (Steer):** `bolder` (táo bạo hơn), `quieter` (dịu/tinh giản hơn), `distill` (bỏ chi tiết thừa), `colorize` (thêm màu có chủ đích), `typeset` (sửa font & phân cấp chữ), `layout` (sửa nhịp điệu & khoảng cách), `animate` (chuyển động có mục đích), `delight` (điểm nhấn thú vị), `overdrive` (hiệu ứng nâng cao).
  - **Hoàn thiện (Finish):** `polish` (chỉnh chu lần cuối), `harden` (chống tràn chữ, lỗi edge case, i18n), `clarify` (viết lại microcopy rõ ràng), `adapt` (tối ưu đa màn hình), `optimize` (tối ưu tốc độ render), `onboard` (luồng mở đầu & trạng thái rỗng).
  - **Lên kế hoạch & trích xuất:** `shape`, `init`, `document`, `extract`.
  - **Chế độ trực quan:** `live`, `generate`.
- **Quét nhanh 63 lỗi AI-slop bằng PowerShell:**
  ```powershell
  C:\Users\Admin\.gemini\config\plugins\impeccable\skills\impeccable\scripts\impeccable.cmd detect index.html
  ```
- **Prompt mẫu:**
  > *"/impeccable critique phần danh sách công việc trong `index.html`, chỉ ra 3 lỗi ưu tiên cao nhất rồi chạy `polish` để sửa."*

---

### 3.7. Hallmark — Thiết Kế Trang Mới Không Mang Vẻ "Do AI Tạo"

- **Vị trí cài:** `C:\Users\Admin\.gemini\config\plugins\hallmark\` (`v2.0.0`, Together AI)
- **Tư duy cốt lõi:** Áp dụng bộ quy tắc 3 tầng (**Floor** bắt buộc không thể vi phạm, **Reflex** chặn thói quen sáo mòn của AI như gradient tím-xanh/card lồng card/eyebrow mọi tiêu đề, **Finish** tinh chỉnh chi tiết) kết hợp **50 theme vật liệu** (kèm ảnh mẫu trong `references/themes/`) và kho 755 ảnh thật có bản quyền mở từ Wikimedia Commons.
- **3 chế độ sử dụng:**
  1. **Tạo trang mới theo 50 theme:**
     > *"Dùng `hallmark` thiết kế trang landing page giới thiệu ứng dụng học từ vựng của tôi."*
     *(Hallmark sẽ hỏi 1 lần duy nhất về tư liệu thật, đối tượng, hành động chính và tông giọng — hoặc bạn trả lời **"go ahead"** để tự suy luận).*
  2. **Tạo trang mới tự do hoàn toàn (`custom`):**
     > *"Dùng `hallmark` chế độ `custom` thiết kế một trang giới thiệu sản phẩm theo phong cách biên tập (editorial)."*
  3. **Thiết kế lại hoặc kiểm tra trang cũ** *(bắt buộc gọi tên Hallmark)*:
     - `/hallmark redesign vocab_quiz.html` — Thiết kế lại hoàn toàn giao diện nhưng giữ nguyên nội dung & logic.
     - `/hallmark audit index.html` — Chỉ kiểm tra và xuất báo cáo lỗi.
- **Lưu ý về Node.js:** Hiện máy chưa cài Node.js nên Hallmark chạy ở chế độ chọn theme thủ công từ `references/themes/index.json` và vẫn tuân thủ đầy đủ toàn bộ quy tắc Floor/Reflex/Finish. Nếu sau này bạn cài thêm **Node.js 18+**, hai script tự động (`theme.mjs` và `sloplint.mjs`) sẽ tự hoạt động thêm.

---

## 4. 4 Combo Thực Chiến (Kết hợp công cụ đúng cách)

### Combo 1: Làm tính năng mới chất lượng cao, ít bug
1. **`graphify`**: Chạy `/graphify .` (nếu dự án chưa có đồ thị) để nắm cấu trúc file & liên kết.
2. **`superpowers`**: Dùng `brainstorming` → `writing-plans` để chốt yêu cầu và chia việc rõ ràng.
3. **`ponytail`**: Khi viết code từng bước, bật `ponytail` để giữ diff gọn, sạch, không thừa abstraction.
4. **`superpowers` + `agent-skills`**: Chạy `verification-before-completion` và nhờ `code-reviewer` kiểm tra lại.

### Combo 2: Thiết kế một trang web / landing page mới cực đẹp
1. **`hallmark`**: Xây khung và thẩm mỹ ban đầu bằng 1 trong 50 theme vật liệu (tránh hoàn toàn vẻ "AI tạo").
2. **`impeccable`**: Chạy `/impeccable audit` và `/impeccable polish` để bắt lỗi accessibility, tràn chữ và hoàn thiện chi tiết nhỏ.

### Combo 3: Nâng cấp giao diện cũ đang có sẵn (như `index.html` hoặc `vocab_quiz.html`)
1. **`impeccable`**: Chạy `/impeccable critique` để biết trang cũ đang yếu ở đâu.
2. **`ui-ux-pro-max`**: Tra bảng màu, cặp Google Fonts và UX guidelines đúng ngành (ví dụ: Productivity hoặc EdTech).
3. **`impeccable`**: Dùng `layout` / `typeset` / `polish` / `harden` để nâng cấp từng vùng cụ thể mà không phá hỏng logic cũ.

### Combo 4: Sửa lỗi khó & gia cố hệ thống
1. **`graphify`**: Dùng `graphify path` / `graphify explain` để lần theo luồng gọi hàm.
2. **`superpowers`**: Dùng `systematic-debugging` tìm nguyên nhân gốc rễ.
3. **`agent-skills`**: Nhờ `test-engineer` viết test chặn tái phát và `security-auditor` rà soát điểm yếu bảo mật.

---

## 5. Lộ trình tự học 5 ngày (Thực hành ngay trên `to-do-app`)

- **Ngày 1 — Làm quen `graphify` & `ponytail`:**
  - Chạy `/graphify .` trên thư mục `to-do-app`, mở `graphify-out/graph.html` trên trình duyệt xem đồ thị dự án.
  - Thử 1 yêu cầu sửa nhỏ với `ponytail` và quan sát cách agent giữ diff tối giản.
- **Ngày 2 — Thực hành `impeccable` trên giao diện sẵn có:**
  - Chạy `/impeccable critique` trên `index.html`, xem điểm số và thử 1 lệnh mục tiêu như `/impeccable layout` hoặc `/impeccable polish`.
- **Ngày 3 — Thực hành `ui-ux-pro-max`:**
  - Yêu cầu tạo bộ Design System cho `Taskly` (`MASTER.md` + `preview.html` + `tokens.css`) và mở `preview.html` xem kết quả.
- **Ngày 4 — Thực hành `hallmark`:**
  - Thử `/hallmark audit vocab_quiz.html` hoặc nhờ `hallmark` thiết kế thử 1 trang landing page giới thiệu app mới hoàn toàn.
- **Ngày 5 — Thực hành `superpowers` & `agent-skills`:**
  - Chọn 1 tính năng mới bất kỳ, yêu cầu `superpowers` brainstorm + lập kế hoạch, sau đó gọi subagent `code-reviewer` và `security-auditor` của `agent-skills` để review.

---

## 6. Mẹo tránh xung đột khi dùng nhiều bộ cùng lúc

- **Nhóm quy trình code (`ponytail` vs `superpowers` vs `agent-skills`):**
  - `superpowers` và `agent-skills` có vài skill trùng chủ đề (như `test-driven-development`, lập kế hoạch, debug) và thiên về làm kỹ từng bước; còn `ponytail` ưu tiên tối giản nhanh gọn.
  - **Cách xử lý:** Nêu rõ tên bộ bạn muốn dùng trong prompt, hoặc tắt tạm plugin chưa dùng tại trang **Customizations → Plugins** (tác dụng tức thì, bật lại bất cứ lúc nào).
- **Nhóm UI (`ui-ux-pro-max` vs `impeccable` vs `hallmark`):**
  - Không gọi cả 3 cùng lúc cho một trang. Hãy nhớ quy tắc đơn giản: **Tạo mới → `hallmark`** | **Sửa & chấm điểm trang cũ → `impeccable`** | **Tra màu/font/Design System theo ngành → `ui-ux-pro-max`**.
