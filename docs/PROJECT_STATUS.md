# Trạng thái Dự án Angiday (`PROJECT_STATUS.md`)

Cập nhật: **2026-12-05** · Toàn bộ mã nguồn vận hành trên **gói miễn phí 100%**, không dùng dịch vụ trả phí, chưa triển khai lên cloud.

---

## 1. Đã hoàn thành

- **Engine gợi ý & Lịch âm (`@angiday/engine`):** Thuần hàm, chống lặp 7/30 ngày, hỗ trợ rằm/mùng 1, thời tiết mưa/nắng/dịu mát, khoảng cách nullable, và danh sách quán bị ẩn theo từng người dùng (2 lần 👎).
- **Xác thực & Tài khoản (`C2.1`, `A2.3`, `A4.4`):** Magic Link (giới hạn 60 lượt/60 giây), Google OAuth, xóa tài khoản cứng (yêu cầu phiên mới ≤ 15 phút), bảo vệ route `/settings`, `/onboarding`, `/s/*`.
- **Giới hạn Beta (`T4` · PR #44):** Bảng `beta_config` (mặc định tối đa 50 người), `beta_invites` (chỉ mời theo email), Supabase Auth Hook `before_user_created` dùng `pg_advisory_xact_lock`, thông báo tiếng Việt trên `/login`, 9 assertions pgTAP. Hướng dẫn bật Auth Hook trên cloud nằm trong Bước 4 của [SETUP.md](SETUP.md).
- **Cài đặt & Điểm neo (`C2.2`, `A4.2`):** Lưu tuần tự `settings → anchors → meal-anchors`, đồng ý vị trí (`[TODO(legal)]`), làm tròn tọa độ 3 chữ số thập phân, xóa `localStorage` cũ, debounce lưu theme xem trước.
- **Web Push & Scheduler (`C2.3`, `A4.3`, `C2.4`, `T1`, `T2`):**
  - Giao diện xin quyền có giải thích lợi ích + hướng dẫn iOS, hủy đăng ký trước khi đăng xuất, tự gán lại thiết bị dùng chung qua `upsert_push_subscription`.
  - Allowlist host FCM, Mozilla, Apple (`*.push.apple.com`), Microsoft Edge WNS (`*.notify.windows.com`).
  - Scheduler trên Supabase Edge + `pg_cron`/`pg_net` chống gửi trùng (unique `(user_id, meal, local_date)` + `SKIP LOCKED` + `claim_token`), cắt quá hạn 20 phút, backoff tăng dần tôn trọng `Retry-After`, giải phóng `deferred`, ưu tiên `sent` cho đa thiết bị.
  - Benchmark 200 user lúc 11:30 (`limit=40, concurrency=10`): CPU ~2,73 ms/lượt, tối đa 187 ms/lô (< 10% trần 2.000 ms), 100 người xong trong ~3 phút (< 5 phút mục tiêu), chỉ ~8,9% hạn mức 500.000 lượt Edge/tháng.
- **Phản hồi, Chỉ số Beta & Dữ liệu quán (`C3.1`, `C3.3`, `T3`, PR #46, PR #47):**
  - Nút 👍/👎 + API `/api/feedback` + pgTAP RLS.
  - Đo chỉ số beta tối giản (chỉ lưu dấu thời gian `opened_at` khi mở `/s/{id}` và `directions_clicked_at` khi bấm chỉ đường qua `POST /api/suggestion/event`, không thu thêm dữ liệu cá nhân, không dùng analytics bên ngoài), kèm truy vấn SQL cho cả 4 chỉ số mục 10 `MASTER_PLAN.md` trong [OPERATIONS.md](OPERATIONS.md) và 9 assertions pgTAP.
  - Bộ công cụ dữ liệu quán (`pnpm data:check`, `scripts/osm-candidates.mjs`, `pnpm data:sql` sinh SQL upsert idempotent theo `restaurants.slug`, và `pnpm data:sql --remove-placeholders` gỡ/ẩn an toàn quán minh họa với cột `is_hidden` được lọc ở cả engine, web API và scheduler + 6 assertions pgTAP).
- **Bộ công cụ tự động hóa vận hành & bàn giao pháp lý (`D1–D6`, `E1–E3`, PR #49–#58):**
  - [DEPLOY_RUNBOOK.md](DEPLOY_RUNBOOK.md): hướng dẫn từng bước `M0 → M7` không vòng phụ thuộc (M0 tạo Vercel trước để lấy `<APP_DOMAIN>`, M2 nêu giới hạn SMTP mặc định của Supabase + so sánh Resend Free/Brevo Free + Google OAuth là đường chính cho beta, M5 dùng `read -s`/`Read-Host` không lộ secret trên dòng lệnh), có kết quả mong đợi, kiểm tra, quay lui và bảng xử lý lỗi.
  - Giao diện `/login` (`E2`): nút **"Tiếp tục với Google (Khuyên dùng)"** nổi bật ở vị trí chính trên Magic Link; lỗi gửi email/SMTP hiển thị thông báo tiếng Việt rõ ràng gợi ý dùng Google (không chạm `auth-handlers.ts`).
  - `pnpm preflight`: kiểm tra trước deploy (tên biến môi trường không in secret, ghép cặp mật mã P-256 VAPID, thứ tự migration, Supabase CLI ≥ 2.0, `data:check`, rà soát `TODO(legal)` lọt ngoài vùng đánh dấu).
  - `pnpm diag`: báo cáo chẩn đoán chỉ đọc (phiên bản Node/pnpm/Supabase CLI, commit, trạng thái `CÓ`/`KHÔNG` của biến môi trường, `preflight`, `smoke:deployed` tùy chọn), tự động che email, token, khóa bí mật và thông tin đăng nhập URL.
  - `pnpm beta:invites -- add/reset`: sinh SQL offline mời/đặt lại email beta an toàn (chống SQL injection, loại trùng, không cần secret).
  - `pnpm measure:delivery`: xuất SQL chỉ đọc từ [OPERATIONS.md](OPERATIONS.md) kèm mẫu bảng ghi M7 và hướng dẫn tính ngưỡng đạt ±5 phút (`≥ 95%`, tối thiểu 20 lượt gửi thật).
  - `pnpm data:next`: theo dõi tiến độ `x/80` quán thật cho `M8`, liệt kê dòng thiếu cột/lỗi tọa độ/trùng lặp/quá hạn (chỉ đọc, không tự điền hay gọi Google Places) + quy trình 5 phút/quán trong [DATA_CURATION.md](DATA_CURATION.md).
  - [DATA_INVENTORY.md](DATA_INVENTORY.md): bảng kiểm kê dữ liệu cá nhân thuần sự thật bàn giao cho người soạn pháp lý.
- **Chất lượng, Bảo mật & Tài liệu (`A5.1`, `A5.2`, `C3.2`, `T5`):**
  - CI đầy đủ 3 job xanh (`checks`, `database` pgTAP, `e2e` Playwright + `axe-core` trên bản production).
  - Trang giới thiệu `/welcome` không thu thập dữ liệu.
  - Security headers (`CSP-Report-Only`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`) + `pnpm smoke:deployed <baseUrl>`.
  - Tài liệu đầy đủ: [DEPLOY_RUNBOOK.md](DEPLOY_RUNBOOK.md), [SETUP.md](SETUP.md), [HOSTING.md](HOSTING.md), [OPERATIONS.md](OPERATIONS.md), [FREE_TIER_BUDGET.md](FREE_TIER_BUDGET.md), [DATA_CURATION.md](DATA_CURATION.md), [DATA_INVENTORY.md](DATA_INVENTORY.md), [QA-CHECKLIST.md](QA-CHECKLIST.md), [PUSH_DEVICE_CHECKLIST.md](PUSH_DEVICE_CHECKLIST.md).

---

## 2. Việc Chủ dự án cần làm tiếp theo

1. **Thiết lập Cloud & Secret theo đúng thứ tự `M0 → M7` trong [DEPLOY_RUNBOOK.md](DEPLOY_RUNBOOK.md) (và [SETUP.md](SETUP.md)):**
   - Chạy `pnpm preflight` trước khi deploy (và nếu gặp lỗi, chạy `pnpm diag` rồi dán kết quả để chẩn đoán).
   - Tạo Supabase Cloud Free → `supabase db push` → sinh VAPID → cấu hình Google OAuth → **bật Auth Hook `before_user_created_beta_guard` trên Dashboard** và sinh SQL mời bằng `pnpm beta:invites -- add ...` → đặt 4 Edge Secrets & 2 Vault Secrets → `build:edge` & deploy Edge Function `scheduler` → bật `pg_cron`.
   - Host web Next.js lên **Vercel Hobby** (xem [HOSTING.md](HOSTING.md)) → chạy `pnpm smoke:deployed https://<domain>`.
2. **Kiểm thử thực địa M7 trên thiết bị thật:** Chạy [QA-CHECKLIST.md](QA-CHECKLIST.md), [PUSH_DEVICE_CHECKLIST.md](PUSH_DEVICE_CHECKLIST.md), và `pnpm measure:delivery` để ghi nhận ≥ 20 lượt gửi thật (Android Chrome + iOS 16.4+ PWA) và đối chiếu ngưỡng ±5 phút (`≥ 95%`).
3. **Nạp danh sách quán thật (M8) & gỡ quán minh họa:** Nhập `data/restaurants.csv` theo quy trình 5 phút/quán trong [DATA_CURATION.md](DATA_CURATION.md), theo dõi tiến độ `x/80` qua `pnpm data:next` → `pnpm data:check` → `pnpm data:sql` → dán vào Supabase SQL Editor; sau đó chạy `pnpm data:sql --remove-placeholders`.
4. **Hoàn thiện văn bản pháp lý:** Giao [DATA_INVENTORY.md](DATA_INVENTORY.md) cho người soạn pháp lý để thay thế toàn bộ `[TODO(legal)]` ở `/privacy`, `/terms`, và hộp đồng ý tọa độ theo Nghị định 13/2023/NĐ-CP (kiểm tra lại bằng `pnpm preflight --strict-legal` trước khi mở công khai).

---

## 3. Rủi ro còn lại cần theo dõi

- **Tạm dừng Supabase Free:** Có thể bị pause sau 7 ngày ít hoạt động; theo dõi email Supabase và kiểm tra định kỳ theo [OPERATIONS.md](OPERATIONS.md).
- **Điều khoản phi thương mại:** Cả **Vercel Hobby** và **Open-Meteo Free** chỉ dùng cho mục đích phi thương mại; bắt buộc chuyển đổi trước khi thu phí hoặc gắn quảng cáo (xem mục 3 của [HOSTING.md](HOSTING.md)).
- **Kiểm chứng thực địa trên cloud/thiết bị thật:** Số đo công suất T2 dùng mock push; độ trễ mạng thật tới FCM/APNs/WNS và vCPU thực tế của Supabase Edge cần xác nhận lại trên staging với ≥ 20 lượt gửi thật.
- **CSP đang ở chế độ Report-Only:** Sau khi chạy ổn định trên beta và không còn cảnh báo vi phạm CSP trong DevTools, chuyển từ `Content-Security-Policy-Report-Only` sang `Content-Security-Policy`.
