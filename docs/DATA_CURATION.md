# Quy trình kiểm duyệt & điền dữ liệu quán ăn thật (TP.HCM)

> Tài liệu dành cho chủ sản phẩm và cộng tác viên xây dựng danh sách quán ăn curated trong `data/restaurants.csv` (dựa trên mẫu `data/restaurants.template.csv`).

## 1. Quy tắc pháp lý & điều khoản (BẮT BUỘC)

- **KHÔNG sao chép hàng loạt đánh giá, điểm số, hình ảnh hoặc nội dung từ Google Maps, Foody, ShopeeFood, GrabFood hay bất kỳ nền tảng bên thứ ba nào vào cơ sở dữ liệu.**
- Điểm `angiday_rating` và nhận xét `review_note` **phải do chính đội ngũ Angiday hoặc cộng tác viên tự chấm và tự viết** sau khi ăn thử hoặc xác minh thực tế.
- Tọa độ chỉ lấy từ **OpenStreetMap (OSM / Overpass API)** hoặc **khảo sát thực địa** (GPS điện thoại tại quán).
- Ảnh món ăn trong ứng dụng dùng minh họa SVG chung, không lấy ảnh quán của người dùng trên Google.

---

## 2. Tiêu chí chọn quán

1. **Khu vực Phase 1:** Thành phố Hồ Chí Minh (khung tọa độ vĩ độ `10.3 – 11.2`, kinh độ `106.3 – 107.1`).
2. **Chất lượng:** Ưu tiên quán đạt **`angiday_rating ≥ 4.0`** (thang `1.0 – 5.0`), sạch sẽ, ổn định, dễ tìm đường.
3. **Độ tin cậy:** Ưu tiên quán đã **ăn thử trực tiếp** hoặc có ít nhất một người trong nhóm xác nhận đang còn hoạt động.
4. **Độ tươi dữ liệu:** Mỗi dòng bắt buộc có `verified_at` (`YYYY-MM-DD`) và `verified_by`. Dữ liệu quá **90 ngày** chưa xác minh lại sẽ bị `pnpm data:check` báo lỗi để rà soát định kỳ.

---

## 3. Bảng mô tả các cột (`data/restaurants.template.csv`)

Lưu file dạng **UTF-8** (giữ nguyên dấu tiếng Việt). Nếu giá trị chứa dấu phẩy (`,`), bọc trong dấu ngoặc kép (`"..."`).

| Cột | Bắt buộc | Quy cách & kiểm tra tự động |
|---|---|---|
| `slug` | Có | Mã duy nhất của quán, chỉ gồm chữ thường không dấu, số và dấu gạch ngang (`^[a-z0-9-]+$`). |
| `name` | Có | Tên quán bằng tiếng Việt có dấu. Không trùng `(name + district)`. |
| `district` | Có | Quận / Huyện / TP. Thủ Đức tại TP.HCM (ví dụ: `Quận 1`, `Quận 3`, `TP. Thủ Đức`). |
| `address` | Có | Địa chỉ đầy đủ dễ tìm. |
| `lat` | Có | Vĩ độ dạng số thập phân, **tối thiểu 5 chữ số thập phân** (ví dụ `10.77689`), nằm trong `[10.3, 11.2]`. |
| `lng` | Có | Kinh độ dạng số thập phân, **tối thiểu 5 chữ số thập phân** (ví dụ `106.70091`), nằm trong `[106.3, 107.1]`. Không trùng vị trí `< 30 m` với quán khác. |
| `angiday_rating` | Có | Điểm do đội Angiday tự chấm, số trong khoảng `1.0 – 5.0` (mặc định khuyến nghị `≥ 4.0`). |
| `review_note` | Nên có | Nhận xét ngắn (1–2 câu tiếng Việt) do người điền tự viết, không sao chép từ nền tảng khác. |
| `source_notes` | Có | Nguồn xác minh vị trí/thông tin (ví dụ: `OSM Overpass + ăn thử`, `Khảo sát thực địa`). |
| `verified_at` | Có | Ngày xác minh định dạng `YYYY-MM-DD`, không vượt quá hiện tại và không cũ hơn **90 ngày**. |
| `verified_by` | Có | Tên hoặc mã người xác minh (ví dụ: `ngoc`, `minh`). |
| `dish_ids` | Có | Danh sách mã món cách nhau bằng dấu chấm phẩy `;` (ví dụ `comchay;launam`). Mọi mã phải tồn tại trong `data/dishes.seed.json`. |
| `price_range` | Tùy chọn | Khoảng giá tham khảo VND (ví dụ `45000-75000`). |
| `is_placeholder` | Có | `false` cho quán thật đã xác minh; `true` cho dữ liệu mẫu. |

---

## 4. Ví dụ 3 dòng hợp lệ

```csv
slug,name,district,address,lat,lng,angiday_rating,review_note,source_notes,verified_at,verified_by,dish_ids,price_range,is_placeholder
pho-le-nha-q1,Phở Lệ Nhà (Mẫu),Quận 1,"123 Đường Mẫu, Phường Bến Nghé, Quận 1, TP.HCM",10.77689,106.70091,4.6,"Nước dùng thanh, thịt tái mềm, phục vụ nhanh buổi sáng.",OSM Overpass + khảo sát mẫu,2026-12-03,ngoc,phobo,55000-75000,true
com-tam-ba-ghien-q1,Cơm Tấm Ba Ghiền (Mẫu),Quận 1,"45 Đường Mẫu, Phường Đa Kao, Quận 1, TP.HCM",10.78842,106.69514,4.5,"Sườn nướng vừa lửa, cơm tơi, ăn trưa rất no.",Khảo sát thực địa mẫu,2026-12-03,ngoc,comtam,50000-70000,true
chay-tinh-tam-q3,Chay Tịnh Tâm (Mẫu),Quận 3,"88 Đường Mẫu, Phường Võ Thị Sáu, Quận 3, TP.HCM",10.78315,106.68742,4.7,"Đồ chay thanh đạm, nhiều món mặn chay cho mùng 1 và rằm.",OSM Overpass + ăn thử mẫu,2026-12-03,ngoc,comchay;launam,45000-85000,true
```

---

## 5. Quy trình sử dụng bộ công cụ

### Bước 1: Tạo danh sách ứng viên từ OpenStreetMap (tùy chọn)
```bash
node scripts/osm-candidates.mjs --bbox=10.76,106.68,10.79,106.71 --out=data/candidates.csv
```
Script xuất file CSV ứng viên chỉ có `name`, `district`, `address`, `lat`, `lng`, `source_notes=OSM Overpass`. Các cột `angiday_rating`, `review_note`, `verified_at`, `verified_by`, `dish_ids`, `price_range` được để **TRỐNG** để con người duyệt và điền.

### Bước 2: Duyệt quán & lưu vào `data/restaurants.csv` (Quy trình 5 phút/quán — M8)
Sao chép `data/restaurants.template.csv` thành `data/restaurants.csv`. Mỗi quán thật mất khoảng **5 phút** để nhập tay (mục tiêu đợt đầu: **80 quán**):

1. **Phút 1 — Chọn quán:** Lấy 1 quán từ danh sách ứng viên OSM (`data/candidates.csv`) hoặc quán quen tại TP.HCM đã ăn thử / xác nhận còn mở cửa.
2. **Phút 2 — Xác minh vị trí:** Lấy tọa độ từ OpenStreetMap hoặc GPS điện thoại tại quán (**tối thiểu 5 chữ số thập phân**, nằm trong khung TP.HCM `10.3–11.2`, `106.3–107.1`). Điền `slug`, `name`, `district`, `address`, `lat`, `lng`, `source_notes`.
3. **Phút 3 — Tự đánh giá (KHÔNG sao chép):** Chủ sản phẩm tự chấm `angiday_rating` (`1.0–5.0`), tự viết `review_note` (1–2 câu ngắn), chọn `dish_ids` khớp `data/dishes.seed.json` và `price_range`. **Tuyệt đối không sao chép sao, số lượng review hay giờ mở cửa từ Google Maps/Foody/ShopeeFood và không gọi Google Places.**
4. **Phút 4 — Đánh dấu xác minh:** Điền `verified_at` (`YYYY-MM-DD` hôm nay), `verified_by`, và đặt `is_placeholder=false`.
5. **Phút 5 — Kiểm tra tiến độ `x/80` & rà lỗi ngay:**
   ```bash
   pnpm data:next
   ```
   Lệnh `pnpm data:next` (chỉ đọc, không tự sửa file) sẽ in tiến độ `x/80` quán hoàn chỉnh, liệt kê từng dòng còn thiếu cột nào, cảnh báo tọa độ ngoài TP.HCM hoặc chưa đủ 5 chữ số thập phân, trùng tên/địa chỉ, và `verified_at` quá hạn 90 ngày.

### Bước 3: Kiểm tra chất lượng dữ liệu trước khi commit
```bash
pnpm data:check
```
Lệnh sẽ kiểm tra `data/restaurants.template.csv` và `data/restaurants.csv` (nếu có), báo lỗi chi tiết theo từng số dòng bằng tiếng Việt và làm fail CI nếu có lỗi.

### Bước 4: Nạp danh mục món (`dishes`) & xuất SQL quán lên Supabase Cloud
1. **Nạp danh mục 21 món chuẩn (`public.dishes`) trước (bắt buộc chạy 1 lần trên Cloud mới):**
   ```bash
   pnpm data:sql --dishes --out=data/dishes.upsert.sql
   # Hoặc in thẳng ra stdout:
   pnpm data:sql --dishes --stdout
   ```
2. *(Tùy chọn cho giai đoạn thử nghiệm khi chưa có đủ quán thật)* **Nạp 21 quán minh họa từ seed** (được đánh dấu cứng `is_placeholder = true`, `lat/lng = NULL`, `verified_at = NULL`, giao diện tiếp tục hiện nhãn **"Quán mẫu xem thử"** và **"Chưa có bản đồ quán (dữ liệu mẫu)"**):
   ```bash
   pnpm data:sql --demo-restaurants --out=data/demo-restaurants.upsert.sql
   ```
   > **Quan trọng:** Khi đã có danh sách quán thật (bước 3 dưới đây), hãy chạy `pnpm data:sql --remove-placeholders` ở **Bước 5** để xóa hẳn (hoặc ẩn nếu còn lịch sử `suggestions`/`feedback`) toàn bộ quán minh họa.
3. **Xuất SQL upsert idempotent cho quán thật từ `data/restaurants.csv`:**
   ```bash
   # Kiểm tra CSV trước
   pnpm data:check
   # Sinh file SQL upsert idempotent theo `restaurants.slug`
   pnpm data:sql --in=data/restaurants.csv --out=data/restaurants.upsert.sql
   # Hoặc chạy thử với 3 dòng mẫu (is_placeholder=true):
   pnpm data:sql --template --stdout
   ```
- Script chỉ sinh SQL quán thật khi CSV vượt qua `pnpm data:check` với 0 lỗi.
- Câu lệnh dùng `INSERT ... ON CONFLICT (slug) DO UPDATE` (và `ON CONFLICT (id) DO UPDATE` cho `dishes`) nên có thể dán chạy lại nhiều lần trong **Supabase Dashboard → SQL Editor** mà không tạo bản ghi trùng.
- **Không sửa `supabase/seed.sql`** (file đó chỉ dành cho database local & CI pgTAP).

### Bước 5: Gỡ quán minh họa an toàn sau khi đã nạp quán thật
Chỉ chạy **sau khi** Bước 4 đã nạp xong danh sách quán thật (`is_placeholder=false`):
```bash
pnpm data:sql --remove-placeholders --out=data/remove-placeholders.sql
# Hoặc in trực tiếp ra màn hình để copy vào SQL Editor:
pnpm data:sql --remove-placeholders --stdout
```
- Script chỉ tác động tới các bản ghi có `is_placeholder = true`:
  - Quán minh họa **chưa bị tham chiếu** bởi `suggestions` hoặc `feedback` sẽ được xóa hẳn (tự động xóa liên kết `dish_restaurants`).
  - Quán minh họa **đang được tham chiếu** bởi `suggestions` hoặc `feedback` sẽ giữ lại để không hỏng lịch sử/khóa ngoại, đồng thời đánh dấu `is_hidden = true` để engine gợi ý và scheduler không bao giờ chọn lại.
- Quán thật (`is_placeholder = false`) hoàn toàn không bị ảnh hưởng; có thể chạy lại nhiều lần (idempotent).

### Bước 6: Xuất sang cấu trúc JSON tương thích `dishes.seed.json` (tùy chọn)
```bash
node scripts/restaurants-to-seed.mjs --in=data/restaurants.csv --out=data/curated.seed.json
```
Script chỉ chạy khi file CSV đầu vào vượt qua `data:check` với 0 lỗi.

### Ảnh món ăn trong ứng dụng (`dishes.image_url`)
Xem hướng dẫn thêm ảnh món ăn (chỉ dùng ảnh chủ sản phẩm cung cấp tại `apps/web/public/dishes/` hoặc Supabase Storage gói miễn phí, không hotlink web ngoài) tại [DISH_IMAGES.md](DISH_IMAGES.md).
