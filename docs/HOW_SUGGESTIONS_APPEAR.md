# Cách thức một gợi ý món ăn hiện ra trong Angiday

Tài liệu này mô tả chính xác đường đi của một gợi ý món ăn từ dữ liệu nền tới màn hình người dùng, đối chiếu trực tiếp với mã nguồn hiện tại trên nhánh `main`.

---

## 1. Sơ đồ luồng tổng quan

### A. Luồng mở Trang chủ (`/`) — tính tại chỗ theo yêu cầu

```text
Người dùng mở /
  │
  ├─ Chưa có cookie phiên Supabase (`sb-*-auth-token`)
  │     └─► Chế độ xem thử (Demo): dùng bộ món mẫu nội bộ + biểu ngữ
  │         "Bản xem thử, đăng nhập để dùng thật"
  │
  └─ Có cookie phiên (`isAuthenticated = true`)
        │
        ├─► Tải song song `/api/settings`, `/api/anchors`, `/api/meal-anchors`
        │     ├─ 401 (phiên hết hạn) ──► Hạ về chế độ xem thử (Demo)
        │     ├─ `onboardingCompleted = false` hoặc chưa có settings
        │     │     └─► Tự động chuyển hướng tới `/onboarding`
        │     └─ `onboardingCompleted = true`
        │           ├─ (Nếu thiếu điểm neo có tọa độ) ──► Hiện thẻ nhắc trên đầu trang
        │           └─► Gọi `GET /api/suggestion?meal=sang|trua|toi`
        │                 ├─ 409 (`anchor_missing`) ──► Trạng thái "Chưa có điểm neo vị trí cho bữa này"
        │                 ├─ 503 / lỗi mạng ──────────► Trạng thái lỗi + nút "Thử lại"
        │                 ├─ 200 `{ suggestion: null }` ► Trạng thái rỗng (bộ lọc quá chặt / hết món)
        │                 └─ 200 `{ suggestion, weather }` ► Hiện món + quán + lý do
        │                       ├─ Bấm "Đổi món khác" ──► `POST /api/suggestion/shuffle` (lưu `suggestions`)
        │                       ├─ Bấm "Tôi chọn món này" ► `POST /api/history` (ghi `eat_history`)
        │                       └─ Bấm 👍 / 👎 ──────────► `POST /api/feedback` (2 lần 👎 = ẩn quán)
```

### B. Luồng thông báo đẩy tự động (Scheduler → `/s/{id}`)

```text
pg_cron (`angiday-scheduler-every-minute`, mỗi phút)
  │
  ├─► `public.trigger_angiday_scheduler()` đọc 2 khóa trong `vault.secrets`:
  │     `angiday_scheduler_url` + `angiday_scheduler_secret`
  │     (Thiếu khóa Vault ──► RAISE 'Scheduler configuration missing', dừng)
  │
  ├─► `pg_net.http_post` gọi Edge Function `scheduler` kèm header `x-angiday-cron`
  │
  ├─► RPC `public.claim_scheduler_batch(p_now, p_limit)` tạo/nhận bản ghi `public.suggestions`
  │     (chỉ nhận user thỏa đồng thời: bật đồng ý vị trí, không yên lặng,
  │      có `meal_anchors` + `anchors` có tọa độ, có >= 1 `push_subscriptions`,
  │      và `notify_at = giờ bữa - lead_minutes` nằm trong cửa sổ 20 phút)
  │
  ├─► Lấy thời tiết theo cụm tọa độ làm tròn 3 chữ số (cache DB 1 giờ + Open-Meteo)
  │     ──► Chạy cùng engine `createSuggestionService.getForDate(...)`
  │     ──► Đóng gói payload `{ title, body, icon, data: { suggestionId: job.id } }`
  │
  ├─► Gửi Web Push tới thiết bị (retry 429/5xx, tự xóa đăng ký 404/410)
  │     ──► Ghi kết quả (`sent`/`failed`/`unknown`/`missed`) qua `finish_scheduler_batch`
  │
  └─► Người dùng chạm thông báo trên điện thoại
        ──► Service Worker (`sw.js`) mở `/s/{suggestionId}`
        ──► Ghi `opened_at` (`record_suggestion_metric`) và hiện trang chi tiết gợi ý
```

---

## 2. Điều kiện để Trang chủ (`/`) hiện gợi ý thật

1. **Đã đăng nhập hợp lệ:**
   - Server kiểm tra cookie `sb-*-auth-token` để bật chế độ `live` (`apps/web/src/app/page.tsx:7-11`).
   - API xác thực thật qua `client.auth.getUser()` (`apps/web/src/lib/server/supabase.ts:5-10`, `apps/web/src/lib/server/handlers.ts:25-26`).
2. **Đã hoàn tất thiết lập ban đầu (`onboardingCompleted = true`):**
   - `HomeScreen` tải cài đặt qua `settingsRepository.loadAsync()`; nếu `onboardingCompleted` là `false` thì chuyển sang `/onboarding` (`apps/web/src/components/home/home-screen.tsx:241-249`).
3. **Có đồng ý vị trí + điểm neo có tọa độ + ánh xạ cho đúng bữa đang xem:**
   - Bữa mặc định khi mở Trang chủ hiện được đặt cố định là **Bữa trưa (`'trua'`)** (`apps/web/src/components/home/home-screen.tsx:174`); người dùng có thể đổi sang Sáng/Trưa/Tối bằng bộ chọn bữa trên giao diện.
   - Backend tra bảng `meal_anchors` theo `(user_id, meal)` rồi ghép với bảng `anchors`; chỉ hợp lệ khi `user_settings.location_consent_granted = true` và điểm neo ghép được có đủ `lat !== null && lng !== null` (`apps/web/src/lib/server/suggestion-repository.ts:27-28,38,42`). Nếu thiếu, dịch vụ ném `SuggestionError('anchor_missing')` và trả HTTP `409` (`apps/web/src/lib/server/suggestion.ts:29`, `apps/web/src/lib/server/handlers.ts:30`).
   - **Lưu ý thực tế:** trên giao diện cài đặt, `PUT /api/meal-anchors` chỉ được gọi khi người dùng đã chọn đủ điểm neo cho cả 3 bữa Sáng, Trưa, Tối (`apps/web/src/components/settings/settings-repository.ts:198-206,341-357`). Nếu đã nhập địa chỉ Nhà nhưng chưa bấm chọn điểm neo cho từng bữa thì `meal_anchors` vẫn rỗng và Trang chủ sẽ báo `409`.
4. **Danh mục món và quán đạt ngưỡng chất lượng:**
   - Dữ liệu đọc từ `public.dishes`, `public.restaurants` (`is_hidden = false`), và bảng nối `public.dish_restaurants` (`apps/web/src/lib/server/suggestion-repository.ts:29-31`).
   - Quán hợp lệ phải thỏa đồng thời: không bị ẩn (`!isHidden`), không nằm trong danh sách bị người dùng chặn, đã xác minh hoặc là quán minh họa (`verified || isPlaceholder`), `rating >= minRating`, và `reviewCount >= minReviews` (mặc định `50`, `apps/web/src/lib/server/suggestion.ts:31`, `packages/engine/src/engine.ts:3`).
   - Với mỗi món, hệ thống ưu tiên quán thật (`isPlaceholder = false`) trước quán minh họa, sau đó ưu tiên quán gần điểm neo nhất (`apps/web/src/lib/server/suggestion.ts:35-38`).
5. **Thời tiết theo tọa độ điểm neo:**
   - Tọa độ điểm neo được làm tròn 3 chữ số thập phân (~110m), cache 1 giờ trong tiến trình, giới hạn ngân sách qua RPC `reserve_weather_units`, gọi Open-Meteo với timeout 3 giây (`apps/web/src/lib/server/weather.ts:19-49`, `apps/web/src/lib/server/runtime.ts:7`).
   - Mã WMO mưa → `mua`; nhiệt độ `>= 32°C` → `nong`; còn lại → `mat`. Nếu lỗi/hết hạn/hết ngân sách thì tự lùi về `{ weather: 'mat', temperature: null, fallback: true }` mà không làm hỏng gợi ý (`apps/web/src/lib/server/weather.ts:4-10,49`).
6. **Bộ lọc cứng & chấm điểm trong Engine (`@angiday/engine`):**
   - Lọc món đúng bữa đang chọn (`d.meals.includes(ctx.meal)`, `packages/engine/src/engine.ts:20`).
   - Loại cứng: món chứa nhóm người dùng kiêng (`avoid`), quán bị ẩn hoặc bị chính người dùng đánh giá 👎 từ **2 lần trở lên** (`apps/web/src/lib/server/feedback.ts:3,15-28`, `apps/web/src/lib/server/suggestion-repository.ts:34,40`), thịt vịt/thịt chó vào **Mùng 1 âm lịch**, món đã ăn trong chu kỳ tránh lặp (`7` hoặc `30` ngày gần đây trong `eat_history`), và quán dưới ngưỡng sao/đánh giá (`packages/engine/src/engine.ts:27-34`).
   - Chấm điểm ưu tiên theo thời tiết (`mua` cộng món nóng, `nong` cộng món mát), cộng `+6` điểm cho món chay vào **Mùng 1 / Rằm âm lịch**, và cộng theo điểm sao (`packages/engine/src/engine.ts:6,35-37`).
   - Nếu trong ngày đã từng bấm **"Đổi món khác"** (`POST /api/suggestion/shuffle`) và lựa chọn đã lưu vẫn còn hợp lệ, `GET /api/suggestion` giữ nguyên lựa chọn đó; ngược lại chọn xác định theo seed `suggestionSeed(userId, day, meal)` (`apps/web/src/lib/server/suggestion.ts:43-51`).

---

## 3. Các trạng thái đặc biệt trên Trang chủ và cách xử lý

| Trạng thái hiển thị | Điều kiện kích hoạt (mã nguồn) | Người dùng cần làm gì |
|---|---|---|
| **Chế độ xem thử** (`demo-mode-banner`: *"Bản xem thử, đăng nhập để dùng thật"*) | Chưa có cookie đăng nhập (`apps/web/src/app/page.tsx:8-11`) hoặc API trả `401` (`apps/web/src/components/home/home-screen.tsx:276-284,314-319,856-878`). | Bấm **"Đăng nhập ngay"** và đăng nhập bằng tài khoản đã được mời. |
| **Chưa có điểm neo cho bữa này** (`suggestion-anchor-missing`, HTTP `409`, mã `anchor_missing`) | Chưa bật đồng ý vị trí, hoặc điểm neo chưa có tọa độ, hoặc bữa ăn chưa được gán trong `meal_anchors` (`apps/web/src/lib/server/suggestion-repository.ts:42`, `apps/web/src/lib/server/handlers.ts:30`, `apps/web/src/components/home/home-screen.tsx:1074-1106`). | Bấm **"Thiết lập điểm neo"** (`/onboarding`), **"Mở Cài đặt"** (`/settings`), hoặc **"Thêm điểm neo"** trên thẻ nhắc đầu trang (`/settings#anchor-settings`, `home-screen.tsx:902`), bật đồng ý vị trí, chọn địa chỉ Nhà/Công ty, **chọn điểm neo cho đủ cả 3 bữa Sáng/Trưa/Tối**, rồi bấm **Lưu cài đặt**. |
| **Trạng thái rỗng** (`suggestion-empty`, HTTP `200`, `suggestion: null`) | Không còn món/quán nào qua được toàn bộ bộ lọc cứng (kiêng quá nhiều, ngưỡng sao cao hơn quán hiện có, ăn hết các món trong chu kỳ 7/30 ngày, hoặc chặn hết quán) (`apps/web/src/lib/server/suggestion.ts:52`, `apps/web/src/components/home/home-screen.tsx:1294-1324`). | Mở `/settings` để giảm ngưỡng sao tối thiểu, bớt mục kiêng, đổi chu kỳ tránh lặp về 7 ngày, hoặc chuyển sang bữa ăn khác. |
| **Lỗi tải gợi ý** (`suggestion-error`, HTTP `503` hoặc lỗi mạng) | Lỗi kết nối Supabase/mạng hoặc sự cố máy chủ (`apps/web/src/lib/server/handlers.ts:31`, `apps/web/src/components/home/home-screen.tsx:330-343,1107-1125`). | Kiểm tra kết nối mạng và bấm nút **"Thử lại"**. |

---

## 4. Ý nghĩa "Quán mẫu xem thử", thông báo chưa có bản đồ và nút Chỉ đường

- **"Quán mẫu xem thử":** xuất hiện khi quán được chọn có `is_placeholder = true` (`apps/web/src/components/home/home-screen.tsx`). Lúc này tên quán từ API cũng được gắn tiền tố `Quán minh họa: ` (`apps/web/src/lib/server/suggestion.ts:55`). Đây là dữ liệu mẫu từ seed dùng để trải nghiệm luồng app khi chưa nhập danh sách quán thật đã xác minh.
- **Thông báo chưa có bản đồ** (thay cho nút chỉ đường khi `directions === null`):
  - Với quán mẫu (`is_placeholder = true`): **"Chưa có bản đồ quán (dữ liệu mẫu)"**.
  - Với quán thật chưa có tọa độ (`is_placeholder = false`): **"Quán chưa có tọa độ bản đồ"**.
- **Điều kiện hiện nút chỉ đường Google Maps & Apple Maps:** chỉ hiện khi quán thỏa đồng thời **2 điều kiện**:
  1. Là quán thật (`!restaurant.isPlaceholder`) và đã được xác minh (`verified_at IS NOT NULL`), **và**
  2. Có đủ tọa độ (`restaurant.lat !== null && restaurant.lng !== null`) (`apps/web/src/lib/server/suggestion.ts:31,54`, `apps/web/src/app/s/[id]/page.tsx:111-115`).
  Khi còn dùng quán minh họa hoặc quán thật chưa có tọa độ, cả khoảng cách (`distanceM = null`) và nút chỉ đường đều chủ động ẩn để không dẫn sai đường.

---

## 5. So sánh gợi ý trên Trang chủ (`/`) và gợi ý gửi qua Thông báo đẩy (`/s/{id}`)

| Tiêu chí | Trang chủ (`/`) | Thông báo đẩy (Scheduler → `/s/{id}`) |
|---|---|---|
| **Thời điểm tạo** | Tính tại chỗ ngay khi người dùng mở `/` hoặc đổi bữa (`GET /api/suggestion?meal=...`, `apps/web/src/lib/server/suggestion.ts:27-56`). | Tạo định kỳ bởi Edge Function `scheduler` khi tới giờ nhắc (`workers/scheduler/src/batch-repository.ts:17-41`). |
| **Ghi bảng `public.suggestions`** | Chỉ ghi khi người dùng bấm **"Đổi món khác"** (`POST /api/suggestion/shuffle`, `apps/web/src/lib/server/suggestion.ts:48-51`). | Luôn tạo bản ghi có `id` riêng khi `claim_scheduler_batch` nhận lượt gửi và cập nhật `dish_id`, `restaurant_id`, `seed`, `delivery_status`, `sent_at` sau khi gửi (`supabase/migrations/20261203000500_scheduler_batch.sql:52-54`, `supabase/migrations/20261205000100_scheduler_hardening.sql:33-49`). |
| **Liên kết `/s/{id}` & thống kê mở/chỉ đường** | Không tạo `suggestion.id` và không mở `/s/{id}`. | Payload push chứa `data: { suggestionId: job.id }` (`workers/scheduler/src/batch-repository.ts:40`). Chạm thông báo sẽ mở `/s/{id}` (`apps/web/public/sw.js:46-50,105-133`), tự ghi `opened_at` (`apps/web/src/app/s/[id]/page.tsx:101-105`) và ghi `directions_clicked_at` qua `POST /api/suggestion/event` khi bấm chỉ đường (`apps/web/src/components/suggestion/suggestion-detail.tsx:33-47,100,111`). |
| **Lọc quán bị 2 lần 👎** | Có (`apps/web/src/lib/server/suggestion-repository.ts:34,40,44`). | Chưa truyền `blacklistRestaurantIds` trong `claim_scheduler_batch` hiện tại (`supabase/migrations/20261203000500_scheduler_batch.sql:73-80`, `workers/scheduler/src/batch-repository.ts:28-33`). |

### Điều kiện đủ để Thông báo đẩy tự động được gửi
Phải thỏa **tất cả** các điều kiện sau (thiếu 1 mắt xích thì không gửi):
1. **Hạ tầng nền Supabase:**
   - Hai khóa `angiday_scheduler_url` và `angiday_scheduler_secret` (≥ 32 ký tự) đã có trong `vault.secrets` (`supabase/migrations/20261203000700_scheduler_cron.sql:10-14`).
   - Công việc `pg_cron` (`angiday-scheduler-every-minute`) đang bật (`active = true`) và gọi `public.trigger_angiday_scheduler()`.
   - Edge Function `scheduler` đang chạy và có đủ Edge Secrets (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `ANGIDAY_CRON_SECRET`, `supabase/functions/scheduler/index.ts:5-9`).
2. **Trạng thái tài khoản người dùng** (`supabase/migrations/20261203000500_scheduler_batch.sql:41-67`):
   - `user_settings.location_consent_granted = true` và `user_settings.quiet_mode = false`.
   - Có bản ghi trong `meal_anchors` cho bữa sắp tới, trỏ tới một `anchors` thuộc chính user có `lat IS NOT NULL AND lng IS NOT NULL`.
   - Có ít nhất 1 đăng ký trong `public.push_subscriptions` (trên iOS phải mở từ biểu tượng Màn hình chính sau khi thêm PWA).
   - Thời điểm nhắc `notify_at = giờ bữa ăn (Asia/Ho_Chi_Minh) - lead_minutes` (15/30/45 phút) rơi vào khoảng `[p_now - 20 phút, p_now]` và chưa được gửi trong ngày.
3. **Danh mục & thiết bị:** có ít nhất 1 món/quán hợp lệ (nếu `getForDate` trả `null` thì batch đánh dấu `failed / build_failed`, `workers/scheduler/src/batch.ts:44`), và trình duyệt/hệ điều hành không chặn thông báo hoặc bật chế độ Không làm phiền (Focus).

---

## 6. Checklist "Sao tôi không thấy gợi ý?" (theo thứ tự kiểm tra)

1. **Có đang ở chế độ xem thử không?** — Nếu thấy biểu ngữ *"Bản xem thử, đăng nhập để dùng thật"*, hãy đăng nhập lại (tài khoản phải nằm trong danh sách mời beta).
2. **Đã hoàn tất 4 bước thiết lập chưa?** — Nếu vừa đăng nhập lần đầu, hoàn tất `/onboarding` để lưu `onboardingCompleted = true`.
3. **Đã bật đồng ý vị trí + chọn tọa độ điểm neo + chọn điểm neo cho ĐỦ 3 bữa chưa?** — Đây là nguyên nhân phổ biến nhất gây lỗi `409`. Vào `/settings#anchor-settings`, kiểm tra tích đồng ý vị trí, có ít nhất 1 điểm neo (Nhà hoặc Công ty) hiện tọa độ, và **bấm chọn điểm neo cho cả Bữa sáng, Bữa trưa, Bữa tối**, rồi bấm **Lưu cài đặt**.
4. **Bộ lọc cá nhân có quá chặt không?** — Nếu thấy trạng thái rỗng (`suggestion = null`), kiểm tra ngưỡng sao tối thiểu, danh sách món kiêng, và chu kỳ tránh lặp (7 ngày thay vì 30 ngày) trong `/settings`.
5. **Danh mục đã có dữ liệu chưa?** — Cần có dữ liệu trong `public.dishes`, `public.restaurants`, `public.dish_restaurants` (hiện bản thử nghiệm đang dùng 21 món + 21 quán minh họa nên sẽ hiện nhãn *"Quán mẫu xem thử"* và *"Chưa có bản đồ quán (dữ liệu mẫu)"* cho tới khi nạp quán thật có tọa độ).
6. **Không nhận được thông báo đẩy theo giờ (nhưng Trang chủ vẫn có gợi ý)?**
   - Mở `/install` và kiểm tra khối **Trạng thái thông báo** (cả 4 dòng phải **Đạt**).
   - Bấm **"Gửi thông báo thử cho thiết bị này"** để xác nhận đường truyền push tới điện thoại hoạt động (lưu ý Vercel cần có `VAPID_PRIVATE_KEY` và `VAPID_SUBJECT`).
   - Kiểm tra `/settings`: **Chế độ yên lặng** phải đang TẮT và giờ bữa ăn trừ số phút nhắc trước phải đúng khung giờ mong đợi.
   - Với quản trị hệ thống: xác nhận trên Supabase Cloud đã có đủ 2 khóa trong `vault.secrets` (`angiday_scheduler_url`, `angiday_scheduler_secret`) và `cron.job` đang `active = true` không báo lỗi `Scheduler configuration missing`.
