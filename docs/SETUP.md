# Hướng dẫn Thiết lập dành cho Chủ dự án (Cloud & Secret)

Danh sách tuần tự các việc **CHỈ chủ dự án thực hiện được** (tạo tài khoản, đặt secret, bật cron, host).  
**Nguyên tắc bảo mật:** Không bao giờ dán khóa bí mật, mật khẩu, hoặc `.env.local` vào Git, PR, hay khung chat.

---

## Bước 1 — Tạo dự án Supabase Cloud (Free) & nạp Database

1. Tạo dự án mới tại [Supabase Dashboard](https://supabase.com/dashboard) (chọn region gần Việt Nam, ví dụ **Singapore**).
2. Ghi lại (từ *Settings → API*):
   - `Project URL` → dùng làm `NEXT_PUBLIC_SUPABASE_URL` và `SUPABASE_URL`
   - `Publishable / anon key` → dùng làm `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `service_role key` (bí mật) → dùng làm `SUPABASE_SERVICE_ROLE_KEY`
3. Liên kết dự án và đẩy migration + dữ liệu mẫu từ máy cá nhân:
   ```bash
   supabase login
   supabase link --project-ref <PROJECT_REF>
   supabase db push
   ```
- **Kết quả mong đợi:** Toàn bộ migration trong `supabase/migrations/` áp dụng thành công, không báo lỗi SQL; trong *Table Editor* thấy đủ các bảng (`profiles`, `user_settings`, `anchors`, `meal_anchors`, `dishes`, `restaurants`, `suggestions`, `push_subscriptions`, `feedback`, `weather_cache`).

---

## Bước 2 — Sinh cặp khóa VAPID cho Web Push

Chạy trên máy cục bộ (tham số vị trí; file đầu ra không nằm trong Git):
```bash
node apps/web/scripts/generate-vapid.mjs .vapid.local.env
```
- **Kết quả mong đợi:** Tạo file `.vapid.local.env` (quyền `0600`) chứa `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (công khai) và `VAPID_PRIVATE_KEY` (bí mật). Đặt thêm `VAPID_SUBJECT=mailto:<email-của-bạn>`. Xóa file tạm sau khi đã nhập vào nhà cung cấp.

`POST /api/push/subscribe` và `DELETE /api/push/subscribe` chỉ dùng được sau khi đăng nhập; trình duyệt gửi subscription JSON và không được ghi endpoint/khóa vào log. Xem hợp đồng đầy đủ tại [API.md](API.md) và checklist thiết bị thật tại [PUSH_DEVICE_CHECKLIST.md](PUSH_DEVICE_CHECKLIST.md).

---

## Bước 3 — Cấu hình Google OAuth & Supabase Auth URLs

1. Vào [Google Cloud Console → Google Auth Platform → Clients](https://console.cloud.google.com/apis/credentials), tạo **OAuth Client ID** loại **Web application**:
   - **Authorized JavaScript origins:** `<URL-ứng-dụng-của-bạn>` (ví dụ `https://angiday.vercel.app`)
   - **Authorized redirect URI:** `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
2. Vào **Supabase Dashboard → Authentication → Providers → Google**: bật Google, dán `Client ID` và `Client Secret`.
3. Vào **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL:** `https://<domain-ứng-dụng>`
   - **Redirect URLs:** thêm `https://<domain-ứng-dụng>/api/auth/callback`
4. Vào **Authentication → Rate Limits**: giữ bật giới hạn mặc định của Supabase Auth cho email/OTP.
- **Kết quả mong đợi:** Bấm nút "Đăng nhập với Google" hoặc Magic Link trên web chuyển hướng về `/api/auth/callback` rồi vào `/` không báo lỗi `redirect_uri_mismatch`.

---

## Bước 4 — Bật Auth Hook (Giới hạn Beta theo email)

> **Bắt buộc làm trên Supabase Cloud:** File `supabase/config.jsonc` chỉ áp dụng khi chạy local (`supabase start`), **không** tự động áp dụng lên Supabase Cloud. Nếu bỏ qua bước này, cổng kiểm tra danh sách mời và trần 50 người dùng sẽ không chạy.

1. Vào **Supabase Dashboard → Authentication → Hooks → Before User Created**:
   - Bật hook và chọn loại **Postgres Function**.
   - Chọn schema `public` và hàm `before_user_created_beta_guard`.
   - Bấm **Save**.
2. Thêm người được mời beta trong **Supabase Dashboard → SQL Editor** (có thể sinh sẵn câu SQL an toàn bằng lệnh offline `pnpm beta:invites -- add a@x.com b@y.com`, không cần secret hay kết nối DB):
   ```sql
   insert into public.beta_invites (email)
   values ('nguoi-dung@example.com');
   ```
3. Khi một người dùng xóa tài khoản và cần mời lại, đặt lại `used_at` (hoặc sinh SQL bằng `pnpm beta:invites -- reset nguoi-dung@example.com`):
   ```sql
   update public.beta_invites
   set used_at = null
   where email = 'nguoi-dung@example.com';
   ```
4. **Cảnh báo:** **KHÔNG đặt `require_invite = false`** trong bảng `public.beta_config` trong suốt giai đoạn closed beta để tránh mở đăng ký công khai và vượt hạn mức gói miễn phí.
- **Kết quả mong đợi:** Thử đăng ký bằng email chưa có trong `public.beta_invites` sẽ bị từ chối với thông báo tiếng Việt trên `/login`; email đã thêm vào `public.beta_invites` đăng ký được và cột `used_at` được ghi nhận.

---

## Bước 5 — Đặt Secret trên Supabase (Vault & Edge Secrets)

1. Tạo một chuỗi bí mật ngẫu nhiên ≥ 32 ký tự cho cron:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Đặt **4 Edge Function Secrets** *(Supabase tự động bơm `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY`, đồng thời chặn đặt thủ công biến có tiền tố `SUPABASE_`)*:
   ```bash
   supabase secrets set \
     VAPID_PUBLIC_KEY="<NEXT_PUBLIC_VAPID_PUBLIC_KEY>" \
     VAPID_PRIVATE_KEY="<VAPID_PRIVATE_KEY>" \
     VAPID_SUBJECT="mailto:<email-của-bạn>" \
     ANGIDAY_CRON_SECRET="<CHUỖI_BÍ_MẬT_64_KÝ_TỰ>"
   ```
3. Lưu URL và bí mật cron qua giao diện **Supabase Dashboard → Integrations → Vault → Add new secret** *(không dán secret trực tiếp vào SQL Editor để tránh lưu lại trong lịch sử truy vấn)*:
   - Tên `angiday_scheduler_url` → giá trị `https://<PROJECT_REF>.supabase.co/functions/v1/scheduler`
   - Tên `angiday_scheduler_secret` → giá trị `<CHUỖI_BÍ_MẬT_64_KÝ_TỰ>`
- **Kết quả mong đợi:** `supabase secrets list` hiển thị đủ 4 biến ứng dụng (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `ANGIDAY_CRON_SECRET`); trong *Vault* thấy 2 mục `angiday_scheduler_url` và `angiday_scheduler_secret`.

---

## Bước 6 — Build & Deploy Edge Function `scheduler`

Build bundle trước (vì file `_shared/scheduler.generated.mjs` nằm trong `.gitignore`), sau đó deploy:
```bash
pnpm --filter @angiday/scheduler build:edge
supabase functions deploy scheduler --no-verify-jwt
```
*(Bắt buộc `--no-verify-jwt` vì hàm tự xác thực bằng header `x-angiday-cron` so sánh timing-safe với `ANGIDAY_CRON_SECRET`.)*

Kiểm tra nhanh từ terminal:
```bash
# Không có header -> phải trả 401
curl -i -X POST "https://<PROJECT_REF>.supabase.co/functions/v1/scheduler"
# Có header đúng -> phải trả 202
curl -i -X POST "https://<PROJECT_REF>.supabase.co/functions/v1/scheduler" \
  -H "Content-Type: application/json" \
  -H "x-angiday-cron: <CHUỖI_BÍ_MẬT_64_KÝ_TỰ>" \
  -d "{}"
```
- **Kết quả mong đợi:** Request không header trả **HTTP 401**; request đúng header trả **HTTP 202**.

---

## Bước 7 — Bật lịch chạy `pg_cron` (chỉ làm sau khi Bước 5 & 6 đạt)

Chạy 1 lần trong **Supabase SQL Editor**:
```sql
select cron.schedule(
  'angiday-scheduler-every-minute',
  '* * * * *',
  $$select public.trigger_angiday_scheduler();$$
);
```
Kiểm tra sau 2 phút:
```sql
select status, start_time, return_message
from cron.job_run_details
order by start_time desc
limit 5;
```
- **Kết quả mong đợi:** Các dòng gần nhất có `status = 'succeeded'`.

---

## Bước 8 — Nạp danh sách quán thật từ CSV lên Supabase Cloud

1. Điền danh sách quán đã kiểm chứng vào `data/restaurants.csv` (xem quy chuẩn tại [DATA_CURATION.md](DATA_CURATION.md), đặt `is_placeholder=false`).
2. Kiểm tra hợp lệ và sinh file SQL upsert idempotent theo `slug`:
   ```bash
   pnpm data:check
   pnpm data:sql --in=data/restaurants.csv --out=data/restaurants.upsert.sql
   ```
3. Mở **Supabase Dashboard → SQL Editor**, dán nội dung `data/restaurants.upsert.sql` và bấm **Run**.
4. *(Sau khi quán thật đã nạp xong)* Sinh và chạy SQL gỡ quán minh họa an toàn:
   ```bash
   pnpm data:sql --remove-placeholders --out=data/remove-placeholders.sql
   ```
   Dán nội dung `data/remove-placeholders.sql` vào **Supabase Dashboard → SQL Editor** và bấm **Run** (xóa quán mẫu chưa dùng, ẩn các quán mẫu còn lịch sử `suggestions`/`feedback`).
- **Kết quả mong đợi:** Transaction chạy thành công không lỗi; truy vấn `select slug, name, is_placeholder, is_hidden, verified_at from public.restaurants where is_hidden = false;` chỉ còn quán thật đã kiểm chứng; chạy lại lần 2 vẫn giữ đúng số lượng (idempotent).

---

## Bước 9 — Host ứng dụng web Next.js (xem `docs/HOSTING.md`)

1. Kết nối repo GitHub `angiday` vào **Vercel Hobby** (hoặc nền tảng đã chọn trong [HOSTING.md](HOSTING.md)), đặt Root Directory là `apps/web` (hoặc dùng lệnh monorepo `pnpm --filter @angiday/web build`).
2. Cấu hình **5 biến môi trường** trên dashboard host:
   - `NEXT_PUBLIC_SUPABASE_URL` (Public)
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Public)
   - `NEXT_PUBLIC_APP_URL` (Public, đúng origin HTTPS ví dụ `https://angiday.vercel.app`, không có dấu `/` cuối)
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (Public)
   - `SUPABASE_SERVICE_ROLE_KEY` (**Secret / Server-only**)
3. Deploy bản production.
4. Chạy kiểm tra smoke ngay sau deploy (không cần secret):
   ```bash
   pnpm smoke:deployed https://<domain-ứng-dụng>
   ```
- **Kết quả mong đợi:** `pnpm smoke:deployed` báo **11/11 kiểm tra đạt** (`/welcome`, `/login`, `/manifest.webmanifest`, `/sw.js` trả `200`; `/api/suggestion`, `/api/settings`, `/api/account` trả `401` khi chưa đăng nhập; đủ 4 security headers gồm `Content-Security-Policy-Report-Only`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).

---

## Bước 10 — Kiểm tra trên điện thoại thật

Thực hiện lần lượt theo:
- [QA-CHECKLIST.md](QA-CHECKLIST.md) (cài PWA Android & iOS, đăng xuất/đổi tài khoản, xóa tài khoản)
- [PUSH_DEVICE_CHECKLIST.md](PUSH_DEVICE_CHECKLIST.md) (nhận push thật trên Android Chrome & iOS 16.4+ PWA)
- [OPERATIONS.md](OPERATIONS.md) (kiểm tra hạn mức miễn phí hằng tuần)
