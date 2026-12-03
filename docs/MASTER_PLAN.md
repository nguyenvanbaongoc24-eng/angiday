# ANGIDAY – MASTER PLAN

> Phiên bản 1.0 · 02/12/2026 · Chủ sản phẩm: Ngọc (Nacencomm)
> Đọc trước: `README.md` → file này → `docs/TASKS.md`. Prototype tham chiếu: `prototype/angiday-demo.html`.

## 1. Tầm nhìn sản phẩm

Angiday giải quyết một câu hỏi lặp lại mỗi ngày: **"Hôm nay ăn gì?"**. App chủ động gửi gợi ý một món cụ thể, kèm quán tốt ở gần và nút chỉ đường, trước giờ ăn 30 phút (mặc định 07:30, 12:00, 19:00).

Gợi ý dựa trên: thời tiết, ngày âm lịch (mùng 1, rằm, kiêng vịt/chó), sở thích và món kiêng, lịch sử để không lặp (mặc định theo tuần, có thể theo tháng), và chất lượng quán (chỉ quán 4–5 sao).

**Nguyên tắc sản phẩm:** gợi ý đúng giờ, ít chạm, đáng tin. Một thông báo chỉ có một món, một quán, một nút chỉ đường.

## 2. Phạm vi

### MVP (Phase 1, web app / PWA, chi phí vận hành = 0 đồng)
- Đăng nhập, onboarding (món kiêng, giờ ăn, điểm neo vị trí, chu kỳ tránh lặp).
- Engine gợi ý (thuần TypeScript, có test).
- Trang chủ hiển thị gợi ý hiện tại + lý do + đổi món + "Tôi chọn món này".
- Màn hình lockscreen preview + 5 theme có thể chỉnh (blur, bo góc, bố cục).
- Web Push đúng giờ (Android Chrome, iOS 16.4+ khi đã cài PWA).
- Nút chỉ đường Google Maps / Apple Maps bằng deep link.
- Dữ liệu quán curated cho **TP.HCM** (khoảng 300 quán ở bản đầu, tối thiểu 80 quán để demo).

### Ngoài phạm vi MVP (không làm trừ khi chủ sản phẩm yêu cầu)
- App native, widget lockscreen, Live Activity (Phase 3).
- Gọi Google Places hàng loạt, cào review.
- Thanh toán, quán trả phí quảng bá, đa thành phố, đa ngôn ngữ.

## 3. Quyết định kỹ thuật (đã chốt)

| Hạng mục | Quyết định | Lý do |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript strict | Người dùng yêu cầu, hệ sinh thái lớn |
| UI | TailwindCSS + shadcn/ui + lucide-react | Nhẹ, enterprise, tùy biến theme dễ |
| Backend | Supabase (Postgres + Auth + RLS) | Free tier, đủ cho MVP |
| Hosting | Cloudflare Pages hoặc Vercel Hobby | Free |
| Scheduler | Cloudflare Workers Cron (ưu tiên) hoặc GitHub Actions cron | Free, sai lệch vài phút chấp nhận được |
| Push | Web Push chuẩn VAPID (thư viện `web-push` hoặc WebCrypto trên Worker) | Free, không phụ thuộc bên thứ ba |
| Thời tiết | Open-Meteo (không cần key) | Free. **Gói free chỉ cho phi thương mại**; đánh dấu nợ kỹ thuật, xem mục 8 |
| Âm lịch | Thư viện âm lịch Việt Nam chạy offline | Không phụ thuộc mạng |
| Test | Vitest (unit), Playwright (e2e) | |
| Package manager | pnpm | |

## 4. Kiến trúc

```
apps/web (Next.js PWA)
  ├─ UI: onboarding, home, theme editor, settings
  ├─ API routes: /api/push/subscribe, /api/feedback, /api/suggestion
  └─ Service Worker: nhận push, click → deep link
packages/engine (TypeScript thuần, không phụ thuộc React/DB)
  └─ evaluate(), pick(), reasons(), lunar rules
workers/scheduler (Cloudflare Worker cron mỗi 5 phút)
  └─ tìm user tới giờ nhắc → gọi engine → gửi Web Push
supabase/
  ├─ migrations/ (schema + RLS)
  └─ seed/ (dishes.seed.json → bảng dishes + restaurants)
```

**Luồng gửi thông báo:** cron mỗi 5 phút → lấy user có `notify_at` rơi vào cửa sổ hiện tại và chưa gửi → lấy thời tiết theo điểm neo của bữa đó (cache 1 giờ theo ô lưới) → engine chọn món (xác định theo seed `user_id + ngày + bữa` để lần gửi lại không đổi món) → ghi bảng `suggestions` → gửi Web Push → click mở `/s/{suggestion_id}`.

**Giới hạn cần nhớ:** web app không đọc được GPS khi chạy nền. Vì vậy mỗi bữa gắn với một **điểm neo** do người dùng đặt (Nhà, Công ty), quán gần nhất tính từ điểm neo, không phải vị trí tức thời.

## 5. Engine gợi ý (nguồn sự thật: prototype)

Logic đã chạy trong `prototype/angiday-demo.html` (hàm `evaluate`, `pick`, `reasonsFor`). Agent phải **port nguyên hành vi** sang `packages/engine`, không tự đổi luật.

**Loại cứng (hard filter), áp dụng theo thứ tự:**
1. Món thuộc nhóm kiêng của người dùng.
2. Mùng 1 âm: loại món có tag `vit` hoặc `thitcho`.
3. Món đã ăn trong cửa sổ tránh lặp (`window` = 7 hoặc 30 ngày).
4. Quán dưới ngưỡng sao người dùng đặt (mặc định 4.0, cho chỉnh 3.5–4.8), ít hơn số review tối thiểu (mặc định 50, cấu hình trong settings), hoặc thiếu số review.

**Chấm điểm:** điểm nền 10; cộng/trừ theo thời tiết (mưa: món nóng +4, trung tính +1, mát −1; nắng nóng: món mát +4, trung tính +1, nóng −2; dịu mát: nóng +2, trung tính +2, mát +1); món chay +6 vào mùng 1 và rằm; cộng `(rating − 4) × 4`; điểm tối thiểu 1.

**Chọn:** lấy mẫu có trọng số `điểm²`, dùng PRNG có seed (mulberry32) để kết quả tái lập được. "Đổi món khác" tăng seed và thử tối đa 12 lần để ra món khác món hiện tại. Nếu vẫn trùng và còn ít nhất hai ứng viên, lấy mẫu có trọng số từ danh sách đã loại món hiện tại bằng PRNG có seed, đảm bảo tái lập.

**Giải thích:** mọi gợi ý phải kèm danh sách lý do bằng tiếng Việt (thời tiết, âm lịch, chu kỳ lặp, sao quán, món kiêng, khoảng cách). Đây là tính năng tạo niềm tin, không được bỏ.

## 6. Dữ liệu quán và nguồn review (rủi ro lớn nhất)

- **Phase 1:** danh sách curated (con người duyệt). `data/dishes.seed.json` là dữ liệu mẫu, **tên quán là minh họa, phải thay bằng quán thật đã được kiểm chứng** trước khi ra mắt.
- Nguồn khám phá quán: OpenStreetMap (Overpass API). OSM không có rating, nên rating do đội ngũ nhập và có trường `verified_at`.
- **Không** dùng Google Places để cào hàng loạt và lưu lại. Điều khoản Google giới hạn lưu cache nội dung Places, và hạn mức free của SKU có rating rất thấp. Nếu dùng sau này: chỉ gọi để xác thực lại quán sắp gửi, có hạn mức cứng trong code, và chỉ lưu `place_id`.
- **Phase 2:** feedback 👍/👎 của người dùng thành điểm riêng của Angiday, thay dần rating nhập tay.
- Ảnh món: ảnh minh họa chung (SVG/ảnh có license rõ ràng), không dùng ảnh người dùng/ảnh Google của quán.

## 7. Giao diện

- Tông: dark navy / cyan / tím, glassmorphism nhẹ, dashboard chuyên nghiệp, minimal cao cấp. Có light mode.
- Ngôn ngữ giao diện: **tiếng Việt**, giọng thân thiện, câu ngắn, chủ động.
- Prototype là **tham chiếu bố cục và thẩm mỹ**, không phải code để copy nguyên. Phải viết lại thành component React có kiểu dữ liệu.
- 5 theme lockscreen: Aurora Cyan, Neon Tím, Kính sáng, Hoàng hôn, Mono. Lưu lựa chọn theme vào hồ sơ người dùng.
- **Trung thực với giới hạn hệ điều hành:** thông báo hệ thống thật không đổi được giao diện. Theme chỉ áp dụng cho màn hình preview/trang trong app ở Phase 1. Không được quảng cáo "tùy biến pop-up lockscreen" trong copy của sản phẩm cho tới khi có widget native.
- Mobile-first (rộng 360–430px), sau đó tablet/desktop. Đạt WCAG AA về tương phản và focus.

## 8. Quyền riêng tư, pháp lý, chi phí

- Lưu tối thiểu: email, cài đặt, điểm neo (tọa độ làm tròn 3 chữ số thập phân), lịch sử món. Không lưu vị trí thời gian thực.
- Trang Chính sách quyền riêng tư và nút **Xóa tài khoản và dữ liệu** có trong MVP.
- Tuân thủ Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân: có đồng ý rõ ràng khi thu thập vị trí, cho phép rút lại.
- Nợ kỹ thuật cần theo dõi trước khi thương mại hóa: Open-Meteo (cần gói thương mại hoặc nguồn khác), ToS của Google Maps nếu dùng Places, ngưỡng free của Supabase/Cloudflare.
- Supabase free tạm dừng dự án sau 1 tuần không hoạt động: cron của scheduler nên có một truy vấn nhẹ để giữ dự án hoạt động, hoặc cảnh báo khi dự án bị tạm dừng.

## 9. Lộ trình

| Phase | Nội dung | Thời lượng gợi ý | Kết quả |
|---|---|---|---|
| 0 | Bootstrap repo, CI, schema | 2–3 ngày | Repo chạy được, CI xanh |
| 1 | Engine + seed + UI cốt lõi | 1–2 tuần | Dùng được trong app, chưa có push |
| 2 | Auth, cài đặt, Web Push, scheduler | 1–2 tuần | Nhận thông báo đúng giờ |
| 3 | Feedback, QA, a11y, chính sách | 1 tuần | Bản beta kín 20–50 người |
| 4 | (Sau beta) Capacitor/native, widget | Quyết định sau | Chỉ khi có số liệu giữ chân |

## 10. Chỉ số thành công (beta)

- ≥ 60% người dùng đã đăng ký vẫn mở thông báo ít nhất 3 lần/tuần ở tuần thứ 2.
- ≥ 50% gợi ý được bấm vào xem hoặc chỉ đường.
- Tỷ lệ 👎 do quán/món không phù hợp < 20%.
- Thông báo đến trong ±5 phút so với giờ hẹn ở ≥ 95% lần gửi.

## 11. Rủi ro chính

| Rủi ro | Mức | Cách giảm |
|---|---|---|
| Chất lượng/độ phủ dữ liệu quán | Cao | Curated trước, feedback loop, giới hạn 1 thành phố |
| iOS PWA khó cài, thông báo bị tắt | Cao | Màn hướng dẫn cài đặt rõ, giới hạn 1–2 thông báo/ngày theo mặc định mềm |
| Mệt vì thông báo | Trung bình | Chế độ yên lặng, bỏ qua bữa, tự giảm tần suất khi người dùng bỏ qua liên tiếp |
| Giới hạn free tier | Trung bình | Theo dõi dung lượng, tài liệu hóa đường nâng cấp |
| Kỳ vọng "pop-up lockscreen tùy biến" | Trung bình | Nói rõ phạm vi ở mục 7, hẹn widget native ở Phase 4 |
