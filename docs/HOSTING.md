# Phương án Host Next.js Miễn phí (Angiday)

Tài liệu đối chiếu các phương án host ứng dụng web Next.js 15 (App Router + Middleware + API Routes `/api/*`) hoàn toàn miễn phí cho giai đoạn **beta kín**, cùng các điều kiện bắt buộc phải thay đổi khi **thương mại hóa**.

---

## 1. So sánh các phương án miễn phí

| Nền tảng | Chi phí | Khả năng chạy Next.js SSR + Middleware + API | Giới hạn kỹ thuật & điều khoản cần lưu ý | Nguồn chính thức |
| --- | --- | --- | --- | --- |
| **Vercel Hobby** *(Khuyến nghị cho beta kín)* | **0 đ** | Hỗ trợ gốc 100% Next.js 15 App Router, `middleware.ts`, SSR, Route Handlers, HTTPS tự động. | **Chỉ dành cho mục đích cá nhân / phi thương mại** (không thu phí, không quảng cáo, không phục vụ doanh nghiệp). Giới hạn băng thông/Edge Requests theo Fair Use; Serverless Function tối đa 10–60s tùy cấu hình. | [Vercel Pricing](https://vercel.com/pricing), [Hobby Plan Limits](https://vercel.com/docs/limits/overview), [Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines) |
| **Cloudflare Workers Free** *(qua `@opennextjs/cloudflare`)* | **0 đ** | Chạy được Next.js qua adapter OpenNext, cho phép mục đích thương mại. | **Giới hạn CPU chỉ `10 ms` mỗi lượt gọi** trên gói Free (gói Paid 5 USD/tháng mới mở rộng lên 30s). Các route Next.js có SSR + xác thực cookie Supabase + Zod + Open-Meteo **rất dễ vượt 10 ms CPU** và trả lỗi `1102 Worker exceeded CPU time limit`. | [Cloudflare Workers Limits](https://developers.cloudflare.com/workers/platform/limits/), [Workers Pricing](https://developers.cloudflare.com/workers/platform/pricing/) |
| **Netlify Free** | **0 đ** | Hỗ trợ Next.js App Router qua OpenNext adapter. | Gói Free giới hạn credit/băng thông hằng tháng và điều khoản phi thương mại/cá nhân tương tự; độ ổn định Next.js 15 App Router kém trực tiếp hơn Vercel. | [Netlify Pricing](https://www.netlify.com/pricing/) |
| **Render Free Web Service** | **0 đ** | Chạy trực tiếp `next start` (Node.js chuẩn). | **Ngủ đông (spin down) sau 15 phút không có truy cập** → cold start 30–50 giây khi người dùng mở thông báo bữa ăn, làm hỏng trải nghiệm mở nhanh 1 chạm từ màn hình khóa. | [Render Free Instances](https://docs.render.com/free) |

---

## 2. Khuyến nghị cho giai đoạn Beta kín (Phi thương mại)

**Chọn: Vercel Hobby (0 đ)** kết hợp với **Supabase Free (0 đ)** (Database + Auth + Edge Function `scheduler` + `pg_cron`/`pg_net`).

Lý do:
1. **Không vướng trần 10 ms CPU** của Cloudflare Workers Free khi xử lý SSR, `middleware.ts`, và các API route `/api/suggestion`, `/api/settings`, `/api/push/subscribe`.
2. **Không bị ngủ đông 30–50 giây** như Render Free khi người dùng bấm vào thông báo đẩy lúc gần giờ ăn.
3. **Triển khai tự động từ GitHub**, có HTTPS sẵn (bắt buộc cho Service Worker và Web Push trên Android/iOS).
4. **Hoàn toàn phù hợp điều khoản** trong giai đoạn beta kín thử nghiệm cá nhân, chưa thu tiền, chưa gắn quảng cáo.

---

## 3. Những việc BẮT BUỘC phải làm trước khi Thương mại hóa

Khi Angiday chuyển sang hoạt động có doanh thu (thu phí, quảng cáo, hợp tác quán, hoặc vận hành dưới tư cách doanh nghiệp), **phải hoàn tất cả 4 mục sau** trước ngày ra mắt:

1. **Chuyển khỏi Vercel Hobby:**
   - Nâng cấp lên **Vercel Pro** (có phí), **hoặc** chuyển sang **Cloudflare Workers Paid** (5 USD/tháng, mở trần CPU khỏi 10 ms) / VPS Node.js chạy `next start`.
2. **Thay nguồn thời tiết Open-Meteo Free:**
   - Gói miễn phí của [Open-Meteo](https://open-meteo.com/en/terms) chỉ cho phép sử dụng **phi thương mại**. Cần mua gói Open-Meteo Commercial hoặc đổi sang nhà cung cấp thời tiết có giấy phép thương mại.
3. **Hoàn thiện văn bản pháp lý (`TODO(legal)`):**
   - Thay thế toàn bộ chỗ giữ chỗ `[TODO(legal)]` trong `/privacy`, `/terms`, và hộp đồng ý lưu tọa độ (Nghị định 13/2023/NĐ-CP) bằng văn bản đã được rà soát pháp lý.
4. **Xác minh dữ liệu quán thật & nâng hạ tầng nếu vượt 70% hạn mức Free:**
   - Thay toàn bộ quán mẫu (`is_placeholder = true`) bằng danh sách quán đã kiểm chứng qua `pnpm data:check` (`docs/DATA_CURATION.md`).
   - Đánh giá nâng cấp **Supabase Pro** nếu DB vượt 350 MB, Egress vượt 3,5 GB/tháng, hoặc cần cam kết không pause dự án.
