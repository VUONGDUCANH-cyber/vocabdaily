# Hướng Dẫn Deploy VocabDaily Lên Render.com

Ứng dụng **VocabDaily** sử dụng Python thuần (không cần cài thư viện pip ngoài), hỗ trợ nhiều người học đồng thời, chuỗi AI miễn phí xoay vòng (Gemini → Groq → Cloudflare Workers AI) và trang quản trị hỗ trợ `/admin/support`.

---

## 1. Đẩy mã nguồn lên GitHub

Kho Git cục bộ đã được khởi tạo sẵn trên nhánh `main` và `.gitignore` đã tự động chặn toàn bộ file nhạy cảm (`.env`, `data/`, `*.db`, `owner_vocab_backup.json`, `taskly_server_data.json`, `session_backups/`).

1. Tạo một repository mới trên GitHub (ví dụ `vocabdaily`, có thể chọn Public hoặc Private).
2. Kết nối remote và đẩy code lên:
   ```powershell
   git remote add origin https://github.com/<ten-github-cua-ban>/vocabdaily.git
   git push -u origin main
   ```

---

## 2. Deploy lên Render.com bằng Blueprint (`render.yaml`)

1. Đăng nhập [Render.com](https://render.com) bằng tài khoản GitHub.
2. Chọn **New + → Blueprint** và chọn repository `vocabdaily` vừa đẩy lên.
3. Render sẽ tự động đọc file `render.yaml` (`plan: free` — miễn phí $0, không cần thẻ tín dụng).
4. Trong bước cấu hình **Environment Variables**, điền các khóa API cần thiết (ít nhất 1 provider AI):
   - **`GEMINI_API_KEY`** *(khuyên dùng)*: Lấy miễn phí tại [Google AI Studio](https://aistudio.google.com/apikey).
   - **`GROQ_API_KEY`** *(dự phòng khi Gemini quá tải)*: Lấy miễn phí tại [Groq Console](https://console.groq.com/keys).
   - **`CF_ACCOUNT_ID`** & **`CF_AI_TOKEN`** *(tùy chọn — tầng dự phòng 3)*: Lấy tại [Cloudflare Dashboard](https://dash.cloudflare.com).
   - **`GOOGLE_CLIENT_ID`** *(tùy chọn)*: Điền nếu muốn bật nút **Đăng nhập với Google**.
   - Các biến `SECRET_SALT` và `ADMIN_SUPPORT_KEY` sẽ được Render **tự động sinh ngẫu nhiên** (`generateValue: true`).
5. Bấm **Apply** → chờ khoảng 1–2 phút để Render khởi chạy và kiểm tra `/healthz`.
6. Khi trạng thái chuyển sang **Live**, mở đường link `https://<ten-service>.onrender.com` để sử dụng!

> **Lưu ý về gói Free vs Starter (lưu trữ SQLite lâu dài):**
> - Trên gói **Free**, Render không hỗ trợ Persistent Disk nên `DATA_DIR` mặc định là `./data` (dữ liệu tài khoản trên server sẽ bị reset khi server build lại hoặc ngủ đông lâu; người học vẫn dùng được lưu trình duyệt + Xuất/Nhập JSON).
> - Khi muốn giữ dữ liệu SQLite vĩnh viễn: nâng cấp service lên gói **Starter**, mở `render.yaml` để đổi `plan: starter`, bỏ comment khối `disk:` (`mountPath: /var/data`), và đổi `DATA_DIR` thành `/var/data`.

---

## 3. Truy cập trang Quản trị Hỗ trợ (`/admin/support`)

1. Vào **Render Dashboard → dịch vụ `vocabdaily` → Environment**.
2. Tìm biến **`ADMIN_SUPPORT_KEY`** và bấm biểu tượng con mắt để sao chép giá trị Render đã tự sinh.
3. Truy cập `https://<ten-service>.onrender.com/admin/support` và dán `ADMIN_SUPPORT_KEY` để xem & xử lý yêu cầu hỗ trợ / khiếu nại từ người dùng.

---

## 4. Chạy thử trên máy cá nhân & Khôi phục bộ từ riêng

1. Tạo file `.env` từ file mẫu và điền `GEMINI_API_KEY` (hoặc `GROQ_API_KEY`):
   ```powershell
   Copy-Item .env.example .env
   python server.py
   ```
   Mở `http://127.0.0.1:8080`.
2. Nếu có file sao lưu cá nhân (`owner_vocab_backup.json`), đăng nhập trên web → mở **📒 Sổ tay** → chọn **📥 Nhập & Gộp từ** (hoặc **🔄 Nhập thay thế**) để nạp lại từ vựng.

---

## 5. (Tùy chọn) Bật nút "Đăng nhập với Google"

1. Vào **Google Cloud Console → APIs & Services → Credentials → Create Credentials → OAuth client ID → Web application**.
2. Thêm URL Render của bạn (ví dụ `https://vocabdaily.onrender.com`) vào **Authorized JavaScript origins**.
3. Sao chép **Client ID** (`xxx.apps.googleusercontent.com`) và dán vào biến `GOOGLE_CLIENT_ID` trong **Render → Environment** → lưu và redeploy.
