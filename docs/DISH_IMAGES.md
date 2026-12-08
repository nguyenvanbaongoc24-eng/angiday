# Hướng dẫn thêm ảnh món ăn trong ứng dụng (`dishes.image_url`)

Angiday chỉ hiển thị ảnh món ăn **bên trong ứng dụng** (thẻ gợi ý Trang chủ `/` và bản xem trước thông báo trong ứng dụng), **không** nhúng trường `image` vào payload Web Push vì iOS Safari PWA không hỗ trợ `image`/`actions`.

---

## 1. Quy tắc bản quyền & nguồn ảnh hợp lệ

Để tuân thủ 100% gói miễn phí và bản quyền, cả database (`dishes_image_url_safe_source` CHECK constraint) lẫn giao diện (`sanitizeDishImageUrl`) **chỉ chấp nhận 2 nguồn ảnh** (không kèm query string `?` hay `#`):

1. **Ảnh đóng gói cùng ứng dụng** trong `apps/web/public/dishes/` → đường dẫn `/dishes/<ten-tep>.webp` (ảnh do chủ sản phẩm tự chụp hoặc có giấy phép sử dụng rõ ràng).
2. **Supabase Storage (gói miễn phí, public bucket)** → đường dẫn `https://<project-ref>.supabase.co/storage/v1/object/public/<bucket>/<ten-tep>.webp`.

**KHÔNG** hotlink ảnh từ các trang web ngẫu nhiên bên ngoài — mọi URL ngoài 2 nguồn trên đều bị từ chối ở cả CSDL lẫn trình duyệt.

Khi một món chưa có `image_url` (hoặc ảnh tải lỗi), ứng dụng tự động hiển thị **placeholder theo phong cách Angiday** (nền gradient theo bảng màu món + minh họa bát/đĩa + biểu tượng món ăn).

---

## 2. Cách 1 (Khuyên dùng cho bộ 21 món cố định): Đặt ảnh trong `apps/web/public/dishes/`

1. Chuẩn bị ảnh định dạng `.webp` (hoặc `.jpg`), chiều rộng khuyến nghị `640–800 px`, tỷ lệ ngang `16:10`, dung lượng `≤ 200 KB`.
2. Đặt tệp vào `apps/web/public/dishes/` với tên khớp mã món trong `data/dishes.seed.json`, ví dụ:
   - `apps/web/public/dishes/phobo.webp`
   - `apps/web/public/dishes/bunmangvit.webp`
   - `apps/web/public/dishes/comtam.webp`
3. Thêm trường `"image_url": "/dishes/phobo.webp"` cho món tương ứng trong `data/dishes.seed.json`.
4. Sinh SQL cập nhật idempotent và nạp lên Supabase Cloud:
   ```bash
   pnpm data:sql --dishes --stdout
   ```
   (Chạy kết quả SQL trong Supabase SQL Editor hoặc `supabase db query --remote`, sau khi migration `20261208000000_dishes_image_url.sql` đã được đẩy lên cloud.)
5. Commit ảnh vào repo và deploy lại Vercel.

---

## 3. Cách 2 (Không cần redeploy Vercel): Tải lên Supabase Storage Free

1. Trong **Supabase Dashboard → Storage**, tạo bucket công khai (public) tên `dishes`.
2. Tải ảnh `.webp` lên bucket `dishes` (ví dụ `phobo.webp`).
3. Lấy Public URL có dạng:
   `https://<project-ref>.supabase.co/storage/v1/object/public/dishes/phobo.webp`
4. Cập nhật trực tiếp cột `image_url` trong `public.dishes` (hoặc ghi vào `data/dishes.seed.json` rồi chạy `pnpm data:sql --dishes`):
   ```sql
   update public.dishes
   set image_url = 'https://<project-ref>.supabase.co/storage/v1/object/public/dishes/phobo.webp'
   where id = 'phobo';
   ```
