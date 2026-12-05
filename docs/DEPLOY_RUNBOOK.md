# Runbook Triển khai Cloud từng bước (`M0 → M7`)

> Tài liệu vận hành chạy-được-từng-bước dành cho **Chủ dự án** khi triển khai Angiday lên **Supabase Cloud (Free)** và **Vercel Hobby (Free)**.  
> **Quy ước đánh số:** Runbook này **chỉ dùng ký hiệu mốc `M0 → M7`** theo đúng thứ tự thực hiện không vòng phụ thuộc (không trộn với số bước ở tài liệu khác).  
> **Nguyên tắc bảo mật:** Không bao giờ dán giá trị secret thật vào Git, PR, ảnh chụp màn hình, lịch sử lệnh shell hoặc khung chat. Mọi lệnh dưới đây chỉ dùng tên biến giữ chỗ dạng `<TEN_BIEN>`.

Trước khi bắt đầu, chạy kiểm tra sẵn sàng cục bộ:
```bash
pnpm lint && pnpm typecheck && pnpm data:check && pnpm test
```

---

## M0 — Tạo project Vercel trước để lấy `<APP_DOMAIN>`

> **Vì sao phải làm M0 trước M2:** Bước M2 (Google OAuth & Supabase Auth URLs) cần điền sẵn domain HTTPS cố định `https://<APP_DOMAIN>`. Tạo project Vercel trước giúp phá vòng phụ thuộc mà chưa cần deploy thành công ngay.

### Thao tác & lệnh copy-paste
1. Mở [Vercel Dashboard](https://vercel.com/new) (gói **Hobby – 0 đ**, phi thương mại) → **Import Git Repository** → chọn repo `angiday`.
2. Đặt **Root Directory** là `apps/web` (hoặc giữ root monorepo với Build Command `pnpm --filter @angiday/web build`).
3. Bấm **Create / Deploy** (lần build đầu có thể dừng hoặc hiển thị thiếu biến môi trường — chưa cần cấu hình 5 biến ở bước này, ta sẽ nạp đầy đủ và redeploy ở **M6**).
4. Vào **Project Settings → Domains** và ghi lại domain HTTPS cố định của project làm `<APP_DOMAIN>` (ví dụ `angiday.vercel.app`).

### Kết quả mong đợi
- Có sẵn `<APP_DOMAIN>` dạng `https://<APP_DOMAIN>` thuộc quyền kiểm soát của bạn trên Vercel.

### Cách kiểm tra đã đúng
- Trong **Vercel Dashboard → Project → Settings → Domains**, domain `<APP_DOMAIN>` hiển thị trạng thái **Valid Configuration** (HTTPS).

### Cách quay lui (Rollback)
- Xóa project tạm trong **Vercel Dashboard → Settings → Delete Project** nếu muốn tạo lại tên domain khác (chưa có dữ liệu hay người dùng).

---

## M1 — Tạo dự án Supabase Cloud (Free) & đẩy Migration

### Thao tác & lệnh copy-paste
1. Mở [Supabase Dashboard](https://supabase.com/dashboard) → **New Project** → chọn gói **Free**, region **Singapore** (gần TP.HCM nhất).
2. Vào **Settings → API** và ghi lại (giữ riêng trong trình quản lý mật khẩu):
   - `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(bí mật, chỉ dùng server-side)*
3. Từ thư mục gốc repo, liên kết và đẩy toàn bộ migration:
   ```bash
   supabase login
   supabase link --project-ref <PROJECT_REF>
   supabase db push
   ```

### Kết quả mong đợi
- `supabase db push` áp dụng tuần tự toàn bộ migration trong `supabase/migrations/` với mã thoát `0`, không báo lỗi SQL.

### Cách kiểm tra đã đúng
Chạy trong **Supabase Dashboard → SQL Editor**:
```sql
select table_name
from information_schema.tables
where table_schema = 'public'
order by table_name;
```
Phải thấy đủ các bảng: `anchors`, `beta_config`, `beta_invites`, `dish_restaurants`, `dishes`, `eat_history`, `feedback`, `magic_link_attempts`, `meal_anchors`, `profiles`, `push_subscriptions`, `restaurants`, `suggestions`, `user_settings`, `weather_cache`, `weather_daily_usage`, `weather_reservations`.

### Cách quay lui (Rollback)
- Nếu chưa có người dùng thật và muốn làm sạch hoàn toàn để đẩy lại từ đầu:
  ```bash
  supabase db reset --linked
  ```
- Nếu đã có dữ liệu người dùng thật: **KHÔNG chạy `db reset`**; viết migration đảo ngược riêng hoặc khôi phục từ bản sao lưu trước khi đẩy tiếp.

---

## M2 — Sinh cặp khóa VAPID, cấu hình Google OAuth & SMTP

### Thao tác & lệnh copy-paste
1. Sinh cặp khóa Web Push VAPID trên máy cá nhân (file tạm không nằm trong Git):
   ```bash
   node apps/web/scripts/generate-vapid.mjs .vapid.local.env
   ```
   Ghi lại `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (công khai), `VAPID_PRIVATE_KEY` (bí mật), và đặt `VAPID_SUBJECT=mailto:<EMAIL_CUA_BAN>`.
2. Vào [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials) → **Create Credentials → OAuth client ID (Web application)** (dùng `<APP_DOMAIN>` đã lấy ở **M0**):
   - **Authorized JavaScript origins:** `https://<APP_DOMAIN>`
   - **Authorized redirect URIs:** `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
3. Vào **Supabase Dashboard → Authentication → Providers → Google**: bật Google, dán `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET`.
4. Vào **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL:** `https://<APP_DOMAIN>`
   - **Redirect URLs:** thêm `https://<APP_DOMAIN>/api/auth/callback`
5. Giữ nguyên bật **Authentication → Rate Limits** mặc định cho email/OTP.
6. **Kiểm tra & cấu hình SMTP cho Magic Link:**
   - **Giới hạn email mặc định của Supabase** *(theo tài liệu chính thức [Supabase Auth SMTP](https://supabase.com/docs/guides/auth/auth-smtp) và [Auth Rate Limits](https://supabase.com/docs/guides/auth/rate-limits))*: dịch vụ email dựng sẵn chỉ cho phép **tối đa 2 email/giờ** cho toàn bộ dự án và **chỉ gửi được tới địa chỉ email nằm trong danh sách thành viên Team của tổ chức Supabase** (người dùng bên ngoài sẽ bị từ chối với lỗi `Email address not authorized`). Dịch vụ mặc định này chỉ dùng để thử nội bộ, không dùng cho người dùng beta bên ngoài.
   - **Đường chính cho Beta khi chưa có SMTP riêng:** **Nếu chưa có tên miền riêng & Custom SMTP, bản beta dùng đăng nhập Google OAuth là đường chính** (không tốn hạn mức email của Supabase).
   - **Cách kiểm tra trạng thái SMTP:** Vào **Supabase Dashboard → Authentication → SMTP Settings** (hoặc *Project Settings → Authentication → SMTP Settings*) kiểm tra công tắc **Enable Custom SMTP**; sau khi bật Custom SMTP có thể kiểm tra hạn mức gửi tại **Authentication → Rate Limits** (mặc định khởi điểm 30 email/giờ).
   - **So sánh 2 lựa chọn Custom SMTP có gói miễn phí** *(khi muốn bật Magic Link cho người dùng beta bên ngoài)*:

   | Nhà cung cấp | Gói miễn phí (0 đ) | Yêu cầu tên miền & xác thực DNS | Nguồn chính thức |
   | --- | --- | --- | --- |
   | **Resend Free** | **3.000 email/tháng**, tối đa **100 email/ngày**; hỗ trợ SMTP Relay. | Bắt buộc có tên miền riêng và xác thực DNS **SPF** + **DKIM** trước khi gửi cho người nhận bên ngoài. | [Resend Pricing](https://resend.com/pricing), [Resend Domains](https://resend.com/docs/dashboard/domains/introduction) |
   | **Brevo Free** | **300 email/ngày** (không cần thẻ tín dụng, dùng chung transactional/SMTP & marketing). | Khuyến nghị/yêu cầu xác thực tên miền riêng qua bản ghi DNS **SPF** (`spf.brevo.com`) và **DKIM** để tránh rơi vào Spam. | [Brevo Pricing](https://www.brevo.com/pricing/), [Brevo Authentication](https://help.brevo.com/hc/en-us/articles/209467485) |

   - Khi đã xác thực SPF/DKIM trên Resend hoặc Brevo, nhập `Host`, `Port`, `Username`, `Password` và `Sender email` vào **Supabase Dashboard → Authentication → SMTP Settings** và bật **Enable Custom SMTP**.

### Kết quả mong đợi
- Tạo được file `.vapid.local.env` (xóa sau khi nhập vào Supabase & Vercel).
- Google Provider ở trạng thái **Enabled**; Redirect URLs khớp chính xác `<APP_DOMAIN>` từ **M0**.
- Nếu bật Custom SMTP: công tắc **Enable Custom SMTP** ở trạng thái bật với sender domain đã xác thực SPF/DKIM; nếu chưa có tên miền riêng, ghi nhận rõ Google OAuth là đường đăng nhập chính cho beta.

### Cách kiểm tra đã đúng
- Kiểm tra `NEXT_PUBLIC_VAPID_PUBLIC_KEY` là chuỗi base64url dài ~87 ký tự (bắt đầu bằng `B...`) và không có khoảng trắng/xuống dòng.
- Kiểm tra URL trong Google Console và Supabase Auth URL Configuration khớp từng ký tự (không thừa dấu `/` ở cuối `Site URL`).
- Vào **Supabase Dashboard → Authentication → SMTP Settings** xác nhận trạng thái Custom SMTP (bật hoặc tắt có chủ đích).

### Cách quay lui (Rollback)
- Tắt tạm provider Google tại **Authentication → Providers → Google** hoặc tắt **Enable Custom SMTP** tại **Authentication → SMTP Settings** nếu thông số SMTP bị sai.
- Nếu lộ `VAPID_PRIVATE_KEY`: sinh cặp khóa mới, cập nhật cả Edge Secret lẫn Vercel env, và yêu cầu thiết bị đăng ký lại push.

---

## M3 — Bật Auth Hook (Giới hạn Beta theo email) & thêm danh sách mời

> **Bắt buộc trên Cloud:** `supabase/config.jsonc` chỉ có tác dụng khi chạy local (`supabase start`), **không áp dụng lên Supabase Cloud**.

### Thao tác & lệnh copy-paste
1. Vào **Supabase Dashboard → Authentication → Hooks → Before User Created**:
   - Bật hook → chọn **Postgres Function** → schema `public` → hàm `before_user_created_beta_guard` → **Save**.
2. Chạy trong **Supabase Dashboard → SQL Editor** để mời những tài khoản thử nghiệm đầu tiên (nhập email viết thường):
   ```sql
   insert into public.beta_invites (email)
   values ('<EMAIL_DUOC_MOI_1>'), ('<EMAIL_DUOC_MOI_2>')
   on conflict (email) do nothing;
   ```
3. **Cảnh báo:** **KHÔNG đặt `require_invite = false`** trong `public.beta_config` trong giai đoạn closed beta.

### Kết quả mong đợi
- Hook `Before User Created` hiển thị trạng thái **Enabled** trỏ tới `public.before_user_created_beta_guard`.
- `public.beta_config` có `max_users = 50` và `require_invite = true`.

### Cách kiểm tra đã đúng
Chạy trong **SQL Editor**:
```sql
select max_users, require_invite from public.beta_config where id = 1;
select email, used_at, created_at from public.beta_invites order by created_at desc limit 10;
```
Sau khi deploy web (M6), thử đăng ký bằng một email **chưa mời** trên `/login` — hệ thống phải từ chối và báo *"Email này chưa nằm trong danh sách mời beta..."*.

### Cách quay lui (Rollback)
- Nếu cần tạm dừng đăng ký mới khẩn cấp: đặt trần về `0`:
  ```sql
  update public.beta_config set max_users = 0 where id = 1;
  ```
- Nếu cần mời lại một tài khoản đã xóa:
  ```sql
  update public.beta_invites set used_at = null where email = '<EMAIL_CAN_MOI_LAI>';
  ```

---

## M4 — Đặt Edge Function Secrets & Supabase Vault Secrets

### Thao tác & lệnh copy-paste
1. Sinh chuỗi bí mật ngẫu nhiên 64 ký tự hex cho cron:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Đặt **4 Edge Function Secrets** *(không đặt biến có tiền tố `SUPABASE_` vì Supabase tự bơm)*:
   ```bash
   supabase secrets set \
     VAPID_PUBLIC_KEY="<NEXT_PUBLIC_VAPID_PUBLIC_KEY>" \
     VAPID_PRIVATE_KEY="<VAPID_PRIVATE_KEY>" \
     VAPID_SUBJECT="mailto:<EMAIL_CUA_BAN>" \
     ANGIDAY_CRON_SECRET="<ANGIDAY_CRON_SECRET>"
   ```
3. Vào **Supabase Dashboard → Integrations → Vault → Add new secret** *(không dán secret trực tiếp vào SQL Editor)* và thêm 2 khóa:
   - Tên `angiday_scheduler_url` → giá trị `https://<PROJECT_REF>.supabase.co/functions/v1/scheduler`
   - Tên `angiday_scheduler_secret` → giá trị `<ANGIDAY_CRON_SECRET>` *(phải trùng khớp tuyệt đối với Edge Secret ở bước 2)*

### Kết quả mong đợi
- `supabase secrets list` hiển thị đủ 4 biến ứng dụng.
- Giao diện Vault hiển thị đủ `angiday_scheduler_url` và `angiday_scheduler_secret`.

### Cách kiểm tra đã đúng
```bash
supabase secrets list
```
Và kiểm tra tên khóa trong Vault (không in giá trị):
```sql
select name, created_at from vault.secrets
where name in ('angiday_scheduler_url', 'angiday_scheduler_secret');
```

### Cách quay lui (Rollback)
- Xoay vòng bí mật cron: cập nhật lại đồng thời `ANGIDAY_CRON_SECRET` qua `supabase secrets set` và `angiday_scheduler_secret` trong Vault.
- Xóa file `.vapid.local.env` trên máy cá nhân sau khi hoàn tất M4 và M6.

---

## M5 — Build & Deploy Edge Function `scheduler` + Bật `pg_cron`

### Thao tác & lệnh copy-paste
1. Build bundle Edge Function và deploy (`--no-verify-jwt` là bắt buộc vì hàm xác thực bằng header `x-angiday-cron`):
   ```bash
   pnpm --filter @angiday/scheduler build:edge
   supabase functions deploy scheduler --no-verify-jwt
   ```
2. Kiểm tra thủ công 2 chiều (chưa có header → `401`, đúng header → `202`). **Không gõ trực tiếp secret lên dòng lệnh `curl`** — đọc qua biến môi trường tạm ẩn ký tự rồi xóa khỏi phiên/lịch sử:
   ```bash
   # Bash / Zsh (Linux, macOS, Git Bash)
   curl -i -X POST "https://<PROJECT_REF>.supabase.co/functions/v1/scheduler"

   read -r -s -p "Nhập ANGIDAY_CRON_SECRET: " ANGIDAY_CRON_SECRET; echo
   curl -i -X POST "https://<PROJECT_REF>.supabase.co/functions/v1/scheduler" \
     -H "Content-Type: application/json" \
     -H "x-angiday-cron: ${ANGIDAY_CRON_SECRET}" \
     -d "{}"
   unset ANGIDAY_CRON_SECRET
   history -c
   ```
   ```powershell
   # Windows PowerShell
   $sec = Read-Host "Nhập ANGIDAY_CRON_SECRET" -AsSecureString
   $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
   $env:ANGIDAY_CRON_SECRET = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
   [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
   curl.exe -i -X POST "https://<PROJECT_REF>.supabase.co/functions/v1/scheduler" `
     -H "Content-Type: application/json" `
     -H "x-angiday-cron: $env:ANGIDAY_CRON_SECRET" `
     -d "{}"
   Remove-Item Env:ANGIDAY_CRON_SECRET
   Clear-History
   ```
3. Chỉ sau khi bước 2 trả đúng `401` và `202`, bật lịch chạy `pg_cron` 1 lần trong **SQL Editor**:
   ```sql
   select cron.schedule(
     'angiday-scheduler-every-minute',
     '* * * * *',
     $$select public.trigger_angiday_scheduler();$$
   );
   ```

### Kết quả mong đợi
- `curl` không header trả **HTTP 401**; `curl` có `x-angiday-cron` đúng trả **HTTP 202**.
- Sau 2 phút, `cron.job_run_details` ghi nhận các lượt chạy `status = 'succeeded'`.

### Cách kiểm tra đã đúng
```sql
select jobid, jobname, schedule, active from cron.job;

select status, start_time, return_message
from cron.job_run_details
order by start_time desc
limit 5;
```
Xem thêm **Edge Functions → scheduler → Logs** thấy log JSON `{ "event": "scheduler_batch", ... }`.

### Cách quay lui (Rollback)
Tắt ngay lịch `pg_cron` mà không ảnh hưởng dữ liệu:
```sql
select cron.unschedule('angiday-scheduler-every-minute');
```
Nếu cần quay lại phiên bản Edge Function cũ: `git checkout <COMMIT_CU>`, chạy lại `pnpm --filter @angiday/scheduler build:edge && supabase functions deploy scheduler --no-verify-jwt`.

---

## M6 — Cấu hình 5 biến môi trường trên Vercel Hobby, Deploy & Chạy Smoke Test

### Thao tác & lệnh copy-paste
1. Mở lại project `angiday` đã tạo ở **M0** trên [Vercel Dashboard](https://vercel.com/dashboard) → **Settings → Environment Variables**.
2. Cấu hình đủ **5 biến môi trường** (Production):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NEXT_PUBLIC_APP_URL` *(đúng origin HTTPS `https://<APP_DOMAIN>`, không có dấu `/` cuối)*
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(Secret / Server-only)*
3. Bấm **Deploy** và chờ build xanh.
4. Chạy kiểm tra tự động ngay sau deploy (không cần secret):
   ```bash
   pnpm smoke:deployed https://<APP_DOMAIN>
   ```

### Kết quả mong đợi
- Deployment Vercel ở trạng thái **Ready** với HTTPS hợp lệ.
- `pnpm smoke:deployed https://<APP_DOMAIN>` báo **11/11 kiểm tra đạt** (`/welcome`, `/login`, `/manifest.webmanifest`, `/sw.js` trả `200`; `/api/suggestion`, `/api/settings`, `/api/account` trả `401`; đủ 4 security headers).

### Cách kiểm tra đã đúng
- Mở `https://<APP_DOMAIN>/welcome` và `https://<APP_DOMAIN>/login` trên trình duyệt, kiểm tra DevTools Console không có lỗi đỏ và không có lỗi tải Service Worker.

### Cách quay lui (Rollback)
- Vào **Vercel Dashboard → Deployments** → chọn bản deploy ổn định trước đó → bấm **Promote to Production** (quay lui tức thì < 30 giây).

---

## M7 — Kiểm thử thực địa trên điện thoại thật (Android + iOS)

### Thao tác & lệnh copy-paste
1. Thực hiện đầy đủ [QA-CHECKLIST.md](QA-CHECKLIST.md) (mục 1 → 7: cài PWA Android/iOS, xin quyền thông báo, nhận push + mở `/s/{id}`, đổi tài khoản trên cùng thiết bị, xóa tài khoản với xác thực ≤ 15 phút, kiểm tra giới hạn beta theo email).
2. Thực hiện [PUSH_DEVICE_CHECKLIST.md](PUSH_DEVICE_CHECKLIST.md) trên ít nhất 1 máy **Android Chrome** và 1 máy **iOS 16.4+ PWA (Standalone)**.
3. Chạy truy vấn đo kết quả gửi thật mục 2.1 & 2.6 của [OPERATIONS.md](OPERATIONS.md) sau ≥ 20 lượt gửi thật trên staging.
4. *(Chuyển sang M8)* Nạp danh sách quán thật và gỡ quán minh họa an toàn theo [DATA_CURATION.md](DATA_CURATION.md):
   ```bash
   pnpm data:check
   pnpm data:sql --in=data/restaurants.csv --out=data/restaurants.upsert.sql
   pnpm data:sql --remove-placeholders --out=data/remove-placeholders.sql
   ```

### Kết quả mong đợi
- Cả Android Chrome và iOS 16.4+ PWA đều nhận được thông báo đẩy và mở đúng `/s/{id}`.
- Tỷ lệ gửi đúng giờ trong **±5 phút đạt ≥ 95%** (theo `docs/MASTER_PLAN.md` mục 10).
- `opened_at` và `directions_clicked_at` được ghi nhận trong `public.suggestions`.

### Cách kiểm tra đã đúng
Chạy truy vấn mục **2.6** trong [OPERATIONS.md](OPERATIONS.md) trên Supabase SQL Editor và đối chiếu với các ngưỡng trong `docs/MASTER_PLAN.md` mục 10.

### Cách quay lui (Rollback)
- Nếu phát hiện lỗi gửi lặp hoặc gửi sai giờ trên thiết bị thật: chạy ngay lệnh tắt cron ở M5 (`select cron.unschedule('angiday-scheduler-every-minute');`), kiểm tra log Edge Function và bảng `public.suggestions` (`delivery_status`, `last_error`), sửa lỗi rồi mới bật lại.

---

## Bảng lỗi thường gặp & Cách xử lý

> **Khi gặp lỗi cần hỗ trợ chẩn đoán:** Chạy lệnh chỉ đọc sau rồi dán toàn bộ kết quả vào khung chat:
> ```bash
> pnpm diag
> # Hoặc kèm URL web đã deploy để chạy thêm smoke:deployed:
> pnpm diag https://<APP_DOMAIN>
> ```
> Lệnh `pnpm diag` **tuyệt đối không in giá trị biến môi trường** (chỉ in tên biến kèm trạng thái `CÓ`/`KHÔNG`) và tự động che email, token, khóa bí mật.

| Triệu chứng / Lỗi | Nguyên nhân phổ biến | Cách kiểm tra & xử lý |
| --- | --- | --- |
| **Ai cũng đăng ký được dù chưa nằm trong `beta_invites`** (Auth Hook chưa bật) | `supabase/config.jsonc` chỉ áp dụng local; chưa bật hook trên Supabase Cloud Dashboard. | Vào **Authentication → Hooks → Before User Created**, bật hook và chọn Postgres Function `public.before_user_created_beta_guard`. Kiểm tra `select require_invite from public.beta_config where id = 1;` phải là `true`. |
| **Cron (`pg_cron`) không chạy** | Chưa chạy `cron.schedule(...)` ở M5, hoặc tên job bị trùng/vô hiệu hóa, hoặc dự án vừa mới Restore sau khi Pause. | Chạy `select * from cron.job;` và `select status, start_time, return_message from cron.job_run_details order by start_time desc limit 10;`. Nếu trống, chạy lại câu `cron.schedule` ở M5. |
| **`pg_net` lỗi** (HTTP 401/404/timeout trong `net._http_response`) | Secret `angiday_scheduler_url` hoặc `angiday_scheduler_secret` trong Vault sai chính tả, thiếu `/functions/v1/scheduler`, hoặc quên `--no-verify-jwt` khi deploy Edge Function. | Kiểm tra `select status_code, error_msg, created from net._http_response order by created desc limit 10;`. Nếu `401`: kiểm tra `angiday_scheduler_secret` khớp `ANGIDAY_CRON_SECRET` và deploy lại với `--no-verify-jwt`. Nếu `404`: kiểm tra `angiday_scheduler_url`. |
| **VAPID không khớp** (`401`/`403` từ FCM/APNs/Mozilla hoặc `InvalidAccessError` trên trình duyệt) | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` trên Vercel khác `VAPID_PUBLIC_KEY` trên Supabase Edge Secrets, hoặc cặp public/private không thuộc cùng một khóa, hoặc `VAPID_SUBJECT` thiếu tiền tố `mailto:`. | Đối chiếu lại hai biến public key (phải giống nhau từng ký tự), kiểm tra `VAPID_SUBJECT` bắt đầu bằng `mailto:`, cập nhật lại đồng bộ ở cả Vercel và `supabase secrets set`, sau đó hủy & bật lại thông báo trên thiết bị. |
| **iOS không nhận push** | Người dùng mở trên Safari/Chrome/Zalo thường (chưa **Thêm vào Màn hình chính**), chưa bật quyền trong ứng dụng Standalone, đang bật **Chế độ tập trung (Focus/DND)**, hoặc iOS < 16.4. | Xác nhận trên `/install` hiển thị trạng thái **Standalone** (iOS ≥ 16.4), kiểm tra `Cài đặt iOS → Thông báo → Angiday` đã bật, và kiểm tra `select count(*) from public.push_subscriptions where user_id = '<USER_ID>';` có bản ghi `*.push.apple.com`. |
| **Supabase Free bị pause** (Web trả 503, cron dừng hẳn) | Dự án Free không có hoạt động quá 7 ngày liên tiếp nên Supabase tự tạm dừng. | Mở [Supabase Dashboard](https://supabase.com/dashboard) → chọn dự án → bấm **Restore project** (mất ~2–5 phút). Sau khi khôi phục, chạy lại kiểm tra M5 (`cron.job_run_details`) và `pnpm smoke:deployed https://<APP_DOMAIN>`. |
