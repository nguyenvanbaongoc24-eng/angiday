# Vận hành & Giám sát Hạn mức Miễn phí (C3.2)

Tài liệu này cung cấp các truy vấn SQL chạy trực tiếp trên **Supabase SQL Editor** và quy trình kiểm tra thủ công hằng tuần để vận hành Angiday hoàn toàn trên gói miễn phí — **không dùng bất kỳ dịch vụ giám sát/APM trả phí nào**.

Mọi ngưỡng cảnh báo đặt ở mức **70% hạn mức miễn phí** theo [FREE_TIER_BUDGET.md](FREE_TIER_BUDGET.md).

---

## 1. Bảng ngưỡng cảnh báo 70% hạn mức miễn phí

| Tài nguyên | Hạn mức Free | Ngưỡng cảnh báo (70%) | Cách kiểm tra |
| --- | --- | --- | --- |
| **Dung lượng Database (Supabase)** | 500 MB / dự án | **≥ 350 MB** | Truy vấn SQL mục 2.3 + Supabase Dashboard → *Settings → Usage* |
| **Database Egress (Supabase)** | 5 GB uncached + 5 GB cached / tháng | **≥ 3,5 GB** mỗi loại | Supabase Dashboard → *Settings → Usage* |
| **Edge Function Invocations** | 500.000 lượt / tháng (cả org) | **≥ 350.000 lượt / tháng** | Supabase Dashboard → *Edge Functions → Usage* (1 phút/lần ≈ 43.200 lượt/tháng = ~8,6%) |
| **Open-Meteo (phi thương mại)** | 10.000 đơn vị / ngày · 5.000 / giờ · 600 / phút | **≥ 7.000 / ngày** · **≥ 3.500 / giờ** | Truy vấn SQL mục 2.4 (`public.weather_daily_usage`) |
| **Tạm dừng dự án Supabase Free** | Có thể pause sau 7 ngày ít hoạt động | Kiểm tra 2 lần/tuần | Theo dõi email cảnh báo từ Supabase và mở Dashboard |

---

## 2. Truy vấn SQL kiểm tra hằng ngày / hằng tuần

Chạy trực tiếp các truy vấn dưới đây trong **Supabase Dashboard → SQL Editor** (vai trò `postgres` / owner; các bảng nội bộ không mở cho `anon`/`authenticated`).

### 2.1. Thống kê lượt gửi thông báo theo ngày & tỷ lệ lỗi

```sql
select
  local_date,
  count(*) as total_scheduled,
  count(*) filter (where delivery_status = 'sent') as sent_ok,
  count(*) filter (where delivery_status = 'failed') as failed,
  count(*) filter (where delivery_status = 'missed') as missed_over_20m,
  count(*) filter (where delivery_status = 'unknown') as unknown_timeout,
  count(*) filter (where delivery_status = 'deferred') as deferred,
  round(
    100.0 * count(*) filter (where delivery_status = 'sent') / nullif(count(*), 0),
    1
  ) as success_rate_pct
from public.suggestions
where notify_at is not null
  and local_date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date - 14
group by local_date
order by local_date desc;
```

### 2.2. Top lỗi gửi push trong 7 ngày gần nhất

```sql
select
  delivery_status,
  coalesce(last_error, '(none)') as error_code,
  count(*) as occurrences,
  max(notify_at) as last_seen_at
from public.suggestions
where notify_at >= now() - interval '7 days'
  and delivery_status in ('failed', 'missed', 'unknown')
group by delivery_status, coalesce(last_error, '(none)')
order by occurrences desc;
```

### 2.3. Dung lượng cơ sở dữ liệu & cảnh báo > 70% (350 MB / 500 MB)

```sql
-- Tổng dung lượng database và trạng thái cảnh báo 70%
select
  pg_size_pretty(pg_database_size(current_database())) as db_size,
  round(pg_database_size(current_database()) / (1024.0 * 1024.0), 1) as db_size_mb,
  round(100.0 * pg_database_size(current_database()) / (500.0 * 1024.0 * 1024.0), 1) as free_quota_pct,
  case
    when pg_database_size(current_database()) >= 350 * 1024 * 1024
    then 'CANH_BAO_TREN_70_PHAN_TRAM'
    else 'OK'
  end as status;

-- Top 10 bảng chiếm dung lượng lớn nhất
select
  schemaname || '.' || relname as table_name,
  pg_size_pretty(pg_total_relation_size(relid)) as total_size
from pg_catalog.pg_statio_user_tables
order by pg_total_relation_size(relid) desc
limit 10;
```

### 2.4. Lượt gọi Open-Meteo theo ngày & cảnh báo > 70% (7.000 / 10.000 ngày)

```sql
select
  usage_day,
  units,
  round(100.0 * units / 10000.0, 1) as daily_quota_pct,
  case
    when units >= 7000 then 'CANH_BAO_TREN_70_PHAN_TRAM'
    else 'OK'
  end as status
from public.weather_daily_usage
order by usage_day desc
limit 14;
```

### 2.5. Lịch sử chạy `pg_cron`, Structured Logs & lượt gọi Edge Function

*(Lưu ý: Vì mục 3 dọn `cron.job_run_details` cũ hơn 14 ngày, hãy dùng **Supabase Dashboard → Edge Functions → Usage** làm nguồn chính cho tổng lượt gọi 30 ngày so với ngưỡng 350.000/500.000; log JSON có cấu trúc `{event, claimed, processed}` xem trực tiếp tại **Edge Functions → scheduler → Logs**. Tỷ lệ mở thông báo đẩy `push open rate` hiện chưa lưu cột `opened_at` để tối giản dữ liệu và bảo vệ quyền riêng tư — có thể bổ sung sau nếu cần.)*

```sql
-- Số lượt pg_cron gọi Edge Function trong kỳ lưu giữ gần nhất
select
  count(*) as cron_runs,
  count(*) filter (where status <> 'succeeded') as cron_errors,
  round(100.0 * count(*) / 500000.0, 2) as est_edge_quota_pct,
  case
    when count(*) >= 350000 then 'CANH_BAO_TREN_70_PHAN_TRAM'
    else 'OK'
  end as status
from cron.job_run_details
where start_time >= now() - interval '30 days';
```

---

## 3. Dọn dẹp định kỳ để không phình dung lượng 500 MB Free

Chạy mỗi tháng 1 lần (hoặc khi `db_size_mb` vượt 250 MB) để tránh log cron/HTTP chiếm dung lượng:

```sql
-- Xóa lịch sử chạy pg_cron cũ hơn 14 ngày
delete from cron.job_run_details
where start_time < now() - interval '14 days';

-- Xóa phản hồi pg_net cũ hơn 7 ngày
delete from net._http_response
where created < now() - interval '7 days';

-- Xóa bộ nhớ đệm thời tiết đã hết hạn
delete from public.weather_cache
where expires_at < now();
```

---

## 4. Xử lý nhanh khi chạm ngưỡng cảnh báo

1. **DB ≥ 350 MB:** Chạy mục 3 để dọn log `cron.job_run_details` và `net._http_response`; kiểm tra bảng `suggestions` và `eat_history`.
2. **Open-Meteo ≥ 7.000 đơn vị/ngày:** Xác nhận `weather_cache` đang hoạt động (TTL 1 giờ, làm tròn tọa độ 3 chữ số) và không có vòng lặp gọi bất thường. Khi thương mại hóa, phải chuyển sang nhà cung cấp thời tiết có điều khoản thương mại.
3. **Edge Invocations ≥ 350.000/tháng:** Kiểm tra có cron bị lặp hay chạy ngoài khung giờ ăn không (có thể thu hẹp lịch cron từ `* * * * *` sang chỉ các khung giờ ăn Việt Nam nếu cần).
4. **Dự án Supabase bị Pause:** Mở Supabase Dashboard → bấm **Restore project**, sau đó chạy lại truy vấn mục 2.5 để xác nhận `pg_cron` hoạt động trở lại.
