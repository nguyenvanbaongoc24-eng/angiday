# Trạng thái Dự án Angiday (`PROJECT_STATUS.md`)

Cập nhật: **2026-12-06** · Toàn bộ mã nguồn vận hành trên **gói miễn phí 100%**, không dùng dịch vụ trả phí, thiết kế **chỉ phục vụ điện thoại** (360–430 px; trên màn hình rộng căn giữa cột điện thoại `max-width ~430px`). Đã triển khai lên Supabase Cloud (`hdhvmnzrylorpetkxysa`) và Vercel Production (`https://angiday-tan.vercel.app`); `pg_cron` chủ động giữ **tắt** cho tới khi hoàn tất kiểm thử điện thoại.

---

## 1. Đã hoàn thành

- **Engine gợi ý & Lịch âm (`@angiday/engine`):** Thuần hàm, chống lặp 7/30 ngày, hỗ trợ rằm/mùng 1, thời tiết mưa/nắng/dịu mát, khoảng cách nullable, và danh sách quán bị ẩn theo từng người dùng (2 lần 👎).
- **Xác thực & Tài khoản (`C2.1`, `A2.3`, `A4.4`, `E2`):** Nút **"Tiếp tục với Google (Khuyên dùng)"** nổi bật ở vị trí chính trên `/login`, Magic Link (giới hạn 60 lượt/60 giây, lỗi SMTP tiếng Việt gợi ý dùng Google), xóa tài khoản cứng (yêu cầu phiên mới ≤ 15 phút), bảo vệ route `/settings`, `/onboarding`, `/s/*`.
- **Giới hạn Beta (`T4` · PR #44):** Bảng `beta_config` (mặc định tối đa 50 người), `beta_invites` (chỉ mời theo email), Supabase Auth Hook `before_user_created` dùng `pg_advisory_xact_lock`, thông báo tiếng Việt trên `/login`, 9 assertions pgTAP.
- **Triển khai Cloud & Smoke (`M0–M5`, `D1–D6`, `E1–E4`):**
  - Supabase Cloud (`hdhvmnzrylorpetkxysa`): đã đẩy đủ 16 migration (17 bảng ở schema `public`), đặt đủ 4 Edge Secrets (`ANGIDAY_CRON_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), build & deploy Edge Function `scheduler` (`--no-verify-jwt`, xác minh `401` khi thiếu header và `202` khi có `x-angiday-cron`). `pg_cron` chưa bật.
  - Vercel Production (`https://angiday-tan.vercel.app`): `pnpm smoke:deployed` đạt **11/11**.
  - Bộ công cụ vận hành: [DEPLOY_RUNBOOK.md](DEPLOY_RUNBOOK.md), `pnpm preflight`, `pnpm diag`, `pnpm beta:invites`, `pnpm measure:delivery`, `pnpm data:next`, [DATA_INVENTORY.md](DATA_INVENTORY.md).
- **Hoàn thiện luồng người dùng thật trên điện thoại (`F1–F7`):**
  - **F1 (PR #60):** Bổ sung `pnpm data:sql --dishes` và `--demo-restaurants`; đã nạp lên Supabase Cloud (`public.dishes = 21`, `public.restaurants = 21` đều đánh dấu `is_placeholder = true`, `public.dish_restaurants = 21`). Giao diện giữ nhãn **"Dữ liệu quán minh họa"** cho tới khi nạp dữ liệu thật và chạy `--remove-placeholders`.
  - **F2 (PR #61):** Nối trang chủ `/` với API thật (`GET /api/suggestion`, `POST /api/suggestion/shuffle`, `POST /api/history`, `POST /api/feedback`) kèm trạng thái đang tải, lỗi có hướng dẫn thử lại, thiếu điểm neo `409`, rỗng (`suggestion = null`), và chế độ xem thử khi chưa đăng nhập/`401` ghi rõ **"Bản xem thử, đăng nhập để dùng thật"**. Giữ nguyên hợp đồng API: trang `/s/{id}` và đo chỉ số bấm chỉ đường chỉ áp dụng cho thông báo push do `scheduler` tạo.
  - **F3 (PR #62):** Tự chuyển người dùng mới đã đăng nhập nhưng chưa hoàn tất onboarding từ `/` sang `/onboarding` ở phía client dựa trên `GET /api/settings` (không chạm `middleware.ts`).
  - **F4 (PR #63):** Bổ sung công tắc **Chế độ yên lặng** (`quietMode`) và bộ chọn **Giao diện thông báo xem trước** (`ThemePicker`/`ThemeTuner`, lưu `themePrefs` qua `PUT /api/settings`) trên `/settings`.
  - **F5 (PR #64):** Thanh tiêu đề trang chủ hiển thị liên kết **Tài khoản** (`/settings`) + nút **Đăng xuất** (`POST /api/auth/signout`, có timeout bảo vệ khi Service Worker bị chặn) khi đã đăng nhập; chỉ hiện **"Đăng nhập"** khi chưa đăng nhập.
  - **F6 (PR #65):** Tối ưu điện thoại: vùng chạm chính `≥ 44px` toàn cục (`Button`, `Chip`, `SegmentedControl`, `Tabs`, thẻ thông báo, liên kết header/footer), nhãn 4 bước onboarding ngắn gọn (`Kiêng`, `Giờ ăn`, `Vị trí`, `Xong`), `/install` hiển thị giờ ăn & số phút nhắc từ cài đặt thật và thông báo rõ *"chưa cấu hình, liên hệ quản trị"* khi thiếu `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, Nominatim tự gắn ngữ cảnh & giới hạn `viewbox` TP.HCM, và khung chờ (skeleton) trên `/settings`.
  - **F7:** Chốt ứng dụng **chỉ phục vụ điện thoại** (cột căn giữa `max-width: 430px` trên màn hình rộng), bỏ yêu cầu kiểm thử desktop khỏi `AGENTS.md`, `GEMINI.md`, `docs/QA-CHECKLIST.md`, Playwright E2E (chỉ kiểm thử `360`, `390`, `430` px) và cập nhật tài liệu này.
- **Chất lượng & Bảo mật:** CI xanh đủ 3 job (`checks`, `database` pgTAP, `e2e` Playwright + `axe-core` trên bản production); security headers đầy đủ (`CSP-Report-Only`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`).

---

## 2. Việc Chủ dự án cần làm tiếp theo

1. **Kiểm tra lại trên điện thoại thật (`https://angiday-tan.vercel.app`):**
   - Kiểm tra biến `NEXT_PUBLIC_VAPID_PUBLIC_KEY` trên Vercel Production (nếu `/install` vẫn báo *"chưa cấu hình, liên hệ quản trị"*, bổ sung biến trên Vercel và redeploy).
   - Chạy thử luồng đăng nhập Google → onboarding → trang chủ `/` (đổi món, chọn món, 👍/👎) → `/settings` (Chế độ yên lặng & Theme) → `/install` theo [QA-CHECKLIST.md](QA-CHECKLIST.md).
2. **Bật `pg_cron` & kiểm thử thực địa M7:**
   - Sau khi xác nhận Vault + Auth Hook + bản điện thoại ổn, bật `pg_cron` theo M5 trong [DEPLOY_RUNBOOK.md](DEPLOY_RUNBOOK.md), kiểm tra `cron.job_run_details` và `net._http_response`.
   - Ghi nhận ≥ 20 lượt gửi thật trên Android Chrome và iOS 16.4+ PWA qua [PUSH_DEVICE_CHECKLIST.md](PUSH_DEVICE_CHECKLIST.md) và `pnpm measure:delivery` (ngưỡng đạt ±5 phút ≥ 95%).
3. **Nạp dữ liệu quán thật (`F8` / `M8`) & gỡ quán minh họa:**
   - Cung cấp `data/restaurants.csv` theo [DATA_CURATION.md](DATA_CURATION.md) (có thể nạp từng đợt từ ~10 quán thật qua `pnpm data:check` → `pnpm data:next` → `pnpm data:sql` lên cloud; **chưa** chạy `--remove-placeholders` cho tới khi đạt ~80 quán thật hoặc chủ sản phẩm yêu cầu).
4. **Hoàn thiện văn bản pháp lý:**
   - Giao [DATA_INVENTORY.md](DATA_INVENTORY.md) cho người soạn pháp lý để thay thế toàn bộ `[TODO(legal)]` ở `/privacy`, `/terms`, và hộp đồng ý tọa độ theo Nghị định 13/2023/NĐ-CP (kiểm tra bằng `pnpm preflight --strict-legal` trước khi mở công khai).

---

## 3. Rủi ro còn lại cần theo dõi

- **Tạm dừng Supabase Free:** Có thể bị pause sau 7 ngày ít hoạt động; theo dõi email Supabase và kiểm tra định kỳ theo [OPERATIONS.md](OPERATIONS.md).
- **Điều khoản phi thương mại:** Cả **Vercel Hobby** và **Open-Meteo Free** chỉ dùng cho mục đích phi thương mại; bắt buộc chuyển đổi trước khi thu phí hoặc gắn quảng cáo (xem mục 3 của [HOSTING.md](HOSTING.md)).
- **Kiểm chứng thực địa trên cloud/thiết bị thật:** Số đo công suất T2 dùng mock push; độ trễ mạng thật tới FCM/APNs/WNS và vCPU thực tế của Supabase Edge cần xác nhận lại với ≥ 20 lượt gửi thật khi bật `pg_cron`.
- **CSP đang ở chế độ Report-Only:** Sau khi chạy ổn định trên beta và không còn cảnh báo vi phạm CSP trong DevTools, chuyển từ `Content-Security-Policy-Report-Only` sang `Content-Security-Policy`.
