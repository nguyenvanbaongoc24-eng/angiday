# Free-tier budget and prerequisites

Checked against provider documentation on 2026-12-03. This is a planning budget, not a measurement of the linked cloud project or a guarantee of availability. No paid service or billing setup is required by this design.

| Resource | Official evidence | Planning consequence |
| --- | --- | --- |
| Postgres scheduler (`pg_cron`) | [Supabase Cron](https://supabase.com/docs/guides/cron) uses `pg_cron`; [hosted Postgres](https://supabase.com/solutions/hosted-postgres) lists the extension ecosystem for Free without a paid-only qualification. | One once-per-minute job is within the documented recommendation of at most eight concurrent jobs. Verify the extension and permissions on the actual project before installation; this has not been verified against cloud. |
| Asynchronous HTTP (`pg_net`) | [pg_net documentation](https://supabase.com/docs/guides/database/extensions/pg_net) describes enabling it and invoking Edge Functions, without a paid-plan prerequisite. | Supported as documented, subject to project extension/permission verification. Default HTTP timeout is **2,000 ms**; use `EdgeRuntime.waitUntil` for work after a response. Queues are unlogged and may be lost in an unclean shutdown. |
| Vault | [Supabase announced Vault for all projects](https://supabase.com/blog/supabase-beta-update-may-2023); [Vault documentation](https://supabase.com/docs/guides/database/vault) describes encrypted secrets and privileged access. | Available on Free according to the provider announcement; verify access on the actual project. Only a restricted owner/admin should read decrypted secrets. Never put secret values in migrations, seed, output or Git. |
| Edge Function calls | [Invocation quota](https://supabase.com/docs/guides/platform/manage-your-usage/edge-function-invocations): Free **500,000 per month**, shared at organization level. | Every-minute invocation is 40,320–44,640 calls per calendar month, before other functions/retries; 70% of the quota is 350,000. Provider grace/fair-use rules apply if exceeded; do not assume paid overage is available. |
| Edge runtime | [Edge limits](https://supabase.com/docs/guides/functions/limits) state Free wall-clock lifetime **150 seconds**, CPU **2 seconds per worker**, memory 256 MB. [Background tasks](https://supabase.com/docs/guides/functions/background-tasks) require `EdgeRuntime.waitUntil`. | A 202 response can precede background work, subject to worker lifetime, cold starts, CPU and memory. Capacity for 200 real deliveries must be measured; limits are not a guarantee that this workload fits. Local background tasks require `edge_runtime.policy = "per_worker"`. |
| Weather | [Open-Meteo terms](https://open-meteo.com/en/terms) specify fewer than 600/minute, 5,000/hour and 10,000/day; [pricing](https://open-meteo.com/en/pricing) also lists 300,000/month for non-commercial Free use. | The application reserves one unit per location in rolling minute/hour/day windows and caches rounded cells. This is conservative accounting for the selected current-weather fields, not a provider-issued counter; other traffic sharing an IP or changes to provider weighting can still consume quota. No uptime guarantee; commercial use needs a separately approved solution. |
| Database and egress | [Supabase pricing](https://supabase.com/pricing) lists 500 MB database per Free project and 5 GB uncached plus 5 GB cached egress per organization. | Alert at 350 MB database and 3.5 GB of each egress category; measure real platform counters. Cron/job and response logs need retention so they do not grow without bound. |

Supabase may pause a Free project after insufficient activity over seven days. Its [pause policy](https://supabase.com/docs/guides/platform/free-project-pausing) says some user database activity generally helps but does not guarantee that an automated keep-alive query prevents a pause. Monitor project status and owner emails and restore a paused project through the dashboard; a cron inside a paused database cannot unpause it.

Verify the actual plan, availability, provider accounting and limits again before deploying. The checked-in proof and tests do not authorize or perform a cloud deployment.

## T2 — Kết quả đo công suất (200 người dùng cùng đến giờ 11:30)

Đo cục bộ ngày 2026-12-05 bằng bài kiểm thử tích hợp `workers/scheduler/src/capacity.benchmark.test.ts` (chạy `@angiday/engine` thật + mã hóa Web Push RFC 8291 thật bằng `@block65/webcrypto-web-push`, mock HTTP 5 ms/lượt):

| Chỉ số | Giá trị đo được (`limit = 40, concurrency = 10`) | So với giới hạn Free |
| --- | --- | --- |
| Tổng số người dùng mô phỏng (11:30) | 200 người (5 lô × 40 người) | — |
| CPU trung bình mỗi lượt gửi | **2,73 ms** | — |
| CPU tối đa 1 lô 40 người | **187 ms** (lô lạnh đầu tiên; các lô sau 62–142 ms) | **~9,3%** trần 2.000 ms CPU / Edge Worker |
| Tổng thời gian xử lý 5 lô (mock I/O 5 ms) | **415,7 ms** wall-clock (`547 ms` tổng CPU) | Rất xa trần 150 s wall-clock |
| Thời gian hoàn tất 100 người (1 cron/phút) | `ceil(100 / 40) = 3` nhịp (**~2–3 phút**) | Đạt mục tiêu **< 5 phút** |
| Thời gian hoàn tất 200 người (1 cron/phút) | `ceil(200 / 40) = 5` nhịp (**~4–5 phút**) | Nằm trong cửa sổ ±5 phút |
| Lượt gọi Edge Function / tháng (1 cron/phút) | **40.320 – 44.640 lượt/tháng** | **~8,9%** hạn mức 500.000/tháng |

**Kết luận & cấu hình áp dụng:**
- Nâng `limit` từ `20` lên **`40`**, giữ `concurrency: 10`, `timeoutMs: 5000` trong `workers/scheduler/src/edge-entry.ts`. Ngay cả khi Edge vCPU trên cloud chậm hơn máy đo 4–5 lần và cộng thêm thời gian serialize PostgREST, mỗi lô 40 người vẫn nằm an toàn dưới ~1.000 ms CPU (< 50% trần 2.000 ms).
- **Chưa cần thêm cron thứ hai** cho giai đoạn beta kín (≤ 200 người trùng giờ 11:30). Nếu sau này vượt 200 người trùng giờ cao điểm, có thể thêm 1 job cron thứ hai lệch pha 30 giây (`limit: 40`), nâng công suất lên 80 người/phút với tổng mức tiêu thụ ~89.280 lượt/tháng (~17,9% hạn mức 500.000 Free).
- **Giới hạn đo đạc:** Số đo trên dùng mock push endpoint (không gồm độ trễ mạng thật tới FCM/APNs/WNS và độ trễ DB cloud); cần đối chiếu lại bằng ≥ 20 lượt gửi thật trên staging trước khi mở rộng quy mô.

