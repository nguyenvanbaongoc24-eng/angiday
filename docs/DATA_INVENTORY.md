# Bảng Kiểm kê Dữ liệu Cá nhân (`DATA_INVENTORY.md`)

> **Mục đích:** Tài liệu mô tả **thuần sự thật kỹ thuật** về những dữ liệu mà mã nguồn Angiday hiện đang thu thập, lưu trữ, truyền sang bên thứ ba và xóa bỏ — dùng làm đầu vào cho người soạn thảo văn bản pháp lý (Chính sách quyền riêng tư, Điều khoản sử dụng, biểu mẫu đồng ý theo Nghị định 13/2023/NĐ-CP).  
> **Lưu ý:** Tài liệu này **không phải** điều khoản pháp lý và không thay thế tư vấn pháp lý.

---

## 1. Danh mục dữ liệu cá nhân lưu trong cơ sở dữ liệu (Supabase PostgreSQL)

| Loại dữ liệu | Bảng & cột lưu trữ | Nguồn thu thập | Thời hạn lưu giữ thực tế trong mã nguồn | Ai đọc được (RLS / vai trò) | Cách xóa |
| --- | --- | --- | --- | --- | --- |
| **Email & định danh tài khoản** | `auth.users` (`id`, `email`, metadata đăng nhập), `public.profiles` (`user_id`, `created_at`) | Người dùng nhập khi đăng ký Magic Link hoặc nhận từ Google OAuth | Cho tới khi người dùng xóa tài khoản | Chủ tài khoản (`auth.uid() = user_id`), `service_role` / quản trị viên DB | Người dùng bấm **Xóa tài khoản** (`DELETE /api/account`, yêu cầu phiên ≤ 15 phút) → xóa `auth.users` và cascade sang `profiles` |
| **Email trong danh sách mời Beta** | `public.beta_invites` (`email`, `used_at`, `created_at`) | Quản trị viên thêm thủ công bằng SQL trước khi người dùng đăng ký | Cho tới khi quản trị viên xóa/cập nhật thủ công | Chỉ `postgres` / `service_role` / hàm Auth Hook (`supabase_auth_admin`); đã thu hồi quyền từ `public`, `anon`, `authenticated` | Quản trị viên xóa dòng thủ công trong SQL Editor (`delete from public.beta_invites where email = ...`); bảng này **không** tự xóa theo `DELETE /api/account` |
| **Cài đặt cá nhân & trạng thái đồng ý vị trí** | `public.user_settings` (`avoid_tags`, `repeat_window`, `min_rating`, `min_reviews`, `meal_times`, `lead_minutes`, `quiet_mode`, `theme`, `theme_layout`, `theme_blur`, `theme_radius`, `location_consent_granted`, `location_consent_updated_at`, `onboarding_completed`) | Người dùng nhập trong `/onboarding` và `/settings` | Cho tới khi người dùng xóa cài đặt hoặc xóa tài khoản | Chủ tài khoản (`own_rows` RLS), `service_role` (Edge scheduler) | `DELETE /api/settings` hoặc `DELETE /api/account` (`ON DELETE CASCADE`) |
| **Điểm neo & tọa độ đã làm tròn (3 chữ số thập phân)** | `public.anchors` (`user_id`, `anchor_key`, `name`, `address`, `lat numeric(5,3)`, `lng numeric(6,3)`) và `public.meal_anchors` (`user_id`, `meal`, `anchor_id`) | Người dùng nhập tên/địa chỉ hoặc chọn kết quả tra cứu Nominatim sau khi bật đồng ý vị trí; server luôn làm tròn `lat`/`lng` 3 chữ số thập phân (~111 m) | Cho tới khi người dùng rút đồng ý vị trí, xóa điểm neo hoặc xóa tài khoản | Chủ tài khoản (`own_rows` trên `anchors`, `meal_anchors_own` trên `meal_anchors`), `service_role` (Edge scheduler) | Rút đồng ý vị trí hoặc `DELETE /api/settings` (xóa tọa độ `lat`/`lng` về `null`, giữ nhãn `name`/`address`), `DELETE /api/anchors` (xóa hẳn điểm neo & `meal_anchors`), hoặc `DELETE /api/account` (`ON DELETE CASCADE`) |
| **Đăng ký Web Push (endpoint & khóa mã hóa thiết bị)** | `public.push_subscriptions` (`user_id`, `endpoint`, `p256dh`, `auth`) | Trình duyệt tạo khi người dùng chủ động bật thông báo đẩy trên `/install` hoặc `/settings` | Cho tới khi người dùng tắt thông báo, đăng xuất, trình duyệt/push service trả `404`/`410` (scheduler tự xóa), hoặc xóa tài khoản | Chủ tài khoản (`own_rows` RLS), `service_role` (Edge scheduler). **Không** ghi `endpoint`, `p256dh`, `auth` vào log | `DELETE /api/push/subscribe` (gọi khi tắt thông báo hoặc trước khi đăng xuất), tự dọn khi push service trả `404`/`410`, hoặc `DELETE /api/account` (`ON DELETE CASCADE`) |
| **Lịch sử món đã chọn/ăn** | `public.eat_history` (`user_id`, `dish_id`, `eaten_at`) | Người dùng ghi nhận qua `POST /api/history` | Lưu không tự hết hạn (engine chỉ truy vấn 30–31 ngày gần nhất để chống lặp) cho tới khi xóa tài khoản | Chủ tài khoản (`own_rows` RLS), `service_role` (Edge scheduler) | `DELETE /api/account` (`ON DELETE CASCADE`) |
| **Gợi ý bữa ăn & dấu thời gian tương tác (`opened_at`, `directions_clicked_at`)** | `public.suggestions` (`user_id`, `dish_id`, `restaurant_id`, `meal`, `local_date`, `notify_at`, `sent_at`, `delivery_status`, `last_error`, `opened_at`, `directions_clicked_at`) | Hệ thống tạo khi gửi gợi ý / bấm đổi món; `opened_at` ghi khi chủ tài khoản mở `/s/{id}`; `directions_clicked_at` ghi qua `POST /api/suggestion/event` khi chủ tài khoản bấm Google Maps / Apple Maps | Lưu cho tới khi xóa tài khoản | Chủ tài khoản chỉ có quyền đọc dòng của mình (`suggestions_read_own` RLS) và chỉ ghi 2 dấu thời gian qua RPC `record_suggestion_metric` kiểm tra `auth.uid()`; `service_role` đọc/ghi phục vụ scheduler | `DELETE /api/account` (`ON DELETE CASCADE`) |
| **Phản hồi 👍/👎 về quán ăn** | `public.feedback` (`user_id`, `restaurant_id`, `positive`, `reason`, `created_at`) | Người dùng bấm 👍/👎 (kèm lý do tùy chọn ≤ 300 ký tự) qua `POST /api/feedback` | Lưu cho tới khi xóa tài khoản | Chủ tài khoản (`own_rows` RLS), `service_role` / quản trị viên DB | `DELETE /api/account` (`ON DELETE CASCADE`) |
| **Dữ liệu kỹ thuật không gắn người dùng** | `public.weather_cache` (`lat`, `lng` làm tròn 3 chữ số, `category`, `temperature`, `expires_at`), `public.magic_link_attempts` (`attempted_at` — chỉ lưu mốc thời gian, không lưu email/IP) | Server/scheduler ghi phục vụ giới hạn tần suất và bộ nhớ đệm thời tiết | `weather_cache`: TTL 1 giờ (dọn định kỳ theo `OPERATIONS.md`); `magic_link_attempts`: tự xóa dòng cũ hơn 60 giây khi ghi mới | Chỉ `service_role` / hàm `SECURITY DEFINER`; thu hồi quyền từ `public`, `anon`, `authenticated` | Tự hết hạn / dọn định kỳ |

---

## 2. Dữ liệu mã nguồn KHÔNG thu thập

- **Không** theo dõi GPS thời gian thực hay vị trí nền của thiết bị.
- **Không** cài đặt Google Analytics, Meta Pixel, Sentry hay bất kỳ SDK phân tích/quảng cáo bên thứ ba nào.
- **Không** lưu mật khẩu người dùng (chỉ dùng Magic Link hoặc Google OAuth qua Supabase Auth).
- **Không** lưu địa chỉ IP hoặc User-Agent trong bảng ứng dụng (`suggestions`, `feedback`, `magic_link_attempts`).
- **Không** lưu nội dung từ trang `/welcome` (trang tĩnh không gửi request dữ liệu cá nhân).
- **Lưu trữ cục bộ trên trình duyệt (`localStorage`):** Ứng dụng chỉ giữ tùy chọn giao diện (theme) tạm khi chưa đăng nhập; khi chuyển sang tài khoản đăng nhập (`A4.2`) dữ liệu cài đặt cục bộ cũ được dọn sạch và không dùng làm nguồn lưu trữ chính.

---

## 3. Các bên thứ ba nhận dữ liệu (thực tế trong mã nguồn)

| Bên thứ ba | Vai trò kỹ thuật | Nơi phát sinh kết nối | Dữ liệu thực tế gửi đi | Ghi chú |
| --- | --- | --- | --- | --- |
| **Supabase** | Hạ tầng Database (PostgreSQL), Auth (Magic Link/OAuth), Edge Function `scheduler` | Server web Next.js, Edge Function, và trình duyệt (phiên cookie SSR) | Toàn bộ bảng tại Mục 1 | Dự án đặt tại region chủ sản phẩm chọn (khuyến nghị Singapore) |
| **Vercel** | Host ứng dụng web Next.js (SSR, Middleware, API Routes) | Trình duyệt người dùng → Vercel Edge/Serverless | HTTP request, cookie phiên đăng nhập, payload API (`/api/*`), log truy cập chuẩn của nền tảng host | Gói Hobby chỉ dùng cho mục đích phi thương mại (xem `docs/HOSTING.md`) |
| **Open-Meteo** (`api.open-meteo.com`) | Lấy thời tiết hiện tại (mưa/nắng/dịu mát & nhiệt độ) | Server Next.js (`apps/web/src/lib/server/weather.ts`) và Supabase Edge scheduler (`workers/scheduler/src/batch-weather.ts`) | **Chỉ** cặp tọa độ điểm neo đã làm tròn 3 chữ số thập phân (`latitude`, `longitude`). **Không** gửi email, `user_id` hay địa chỉ văn bản | Cache 1 giờ theo ô tọa độ làm tròn; gói Free chỉ dùng phi thương mại |
| **OpenStreetMap Nominatim** (`nominatim.openstreetmap.org`) | Tra cứu địa chỉ thành tọa độ khi người dùng thiết lập điểm neo | **Gọi trực tiếp từ trình duyệt người dùng** (`apps/web/src/components/settings/nominatim.ts`) khi bấm tìm địa chỉ | Chuỗi địa chỉ người dùng gõ vào ô tìm kiếm (`q`), ngôn ngữ (`accept-language: vi`), cùng địa chỉ IP và header HTTP chuẩn của trình duyệt | Chỉ gọi khi người dùng chủ động bấm tra cứu; kết quả tọa độ được làm tròn 3 chữ số thập phân trước khi lưu |
| **Google Maps / Apple Maps** | Mở chỉ đường tới quán ăn | **Trình duyệt người dùng** khi chủ động bấm nút "Google Maps" hoặc "Apple Maps" (`target="_blank"`, `rel="noopener noreferrer"`) | **Chỉ** tọa độ `lat,lng` của **quán ăn** trên URL chỉ đường. **Không** truyền tọa độ điểm neo hay email người dùng | Sau khi chuyển sang ứng dụng/web bản đồ, việc xử lý tuân theo chính sách của Google hoặc Apple |
| **Dịch vụ Web Push của trình duyệt** (Google FCM, Mozilla Autopush, Apple APNs, Microsoft Edge WNS) | Chuyển phát thông báo đẩy tới thiết bị | Supabase Edge Function `scheduler` (`workers/scheduler/src/push.ts`) | Gói tin đã mã hóa đầu cuối RFC 8291 (nội dung sau giải mã trên thiết bị: tên món, tên quán, khoảng cách ước tính, lý do ngắn, `suggestionId`) gửi tới `endpoint` tương ứng | Allowlist cứng 4 nhà cung cấp (`fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.push.apple.com`, `*.notify.windows.com`), chặn redirect |
| **Google OAuth** | Đăng nhập bằng tài khoản Google (tùy chọn) | Trình duyệt → Google → Supabase Auth callback | Phiên xác thực OAuth và email tài khoản Google | Chỉ phát sinh nếu người dùng bấm "Tiếp tục với Google" |

---

## 4. Tóm tắt cơ chế kiểm soát & xóa dữ liệu có sẵn trong mã nguồn

1. **Rút lại đồng ý vị trí:** Trong `/settings`, người dùng tắt đồng ý vị trí → `PUT /api/settings` đặt `location_consent_granted = false` và máy chủ xóa tọa độ điểm neo (`lat = null`, `lng = null`) trong `public.anchors`.
2. **Tắt thông báo đẩy:** Trong `/settings` hoặc `/install`, người dùng hủy thông báo → `DELETE /api/push/subscribe` xóa bản ghi trên server và hủy đăng ký trên trình duyệt. Khi bấm **Đăng xuất**, ứng dụng cũng chủ động hủy đăng ký push của thiết bị trước khi kết thúc phiên.
3. **Xóa toàn bộ tài khoản và dữ liệu:** Trong `/settings#delete-account`, người dùng gõ xác nhận `XOA` → `DELETE /api/account` (yêu cầu phiên đăng nhập mới ≤ 15 phút để chống chiếm phiên) → xóa cứng tài khoản trong `auth.users`, tự động `ON DELETE CASCADE` toàn bộ `profiles`, `user_settings`, `anchors`, `meal_anchors`, `eat_history`, `suggestions`, `push_subscriptions`, `feedback`.
   - *Lưu ý cho quy trình vận hành pháp lý:* Dòng email trong `public.beta_invites` (nếu có) không gắn khóa ngoại tới `auth.users`; nếu người dùng yêu cầu xóa cả email khỏi danh sách mời beta, quản trị viên cần chạy xóa thủ công dòng tương ứng trong `public.beta_invites`.
