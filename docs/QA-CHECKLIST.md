# Angiday – Danh sách kiểm thử thủ công trên điện thoại thật (QA Checklist)

> Dành cho chủ sản phẩm kiểm thử bản staging/production (HTTPS) trên thiết bị thật Android và iOS 16.4+.
> **Lưu ý:** Web Push chỉ hoạt động trên HTTPS (hoặc `localhost` khi dev) và trên iOS chỉ hoạt động sau khi đã thêm vào Màn hình chính (chế độ Standalone).

---

## 1. Cài đặt PWA trên Android Chrome

| Bước | Thao tác | Kết quả mong đợi |
|---|---|---|
| 1.1 | Mở URL ứng dụng bằng **Chrome trên Android**, truy cập `/install`. | Trang `/install` hiển thị trạng thái `Android`, không tràn ngang, phông tiếng Việt rõ nét. |
| 1.2 | Quan sát thẻ cài đặt (`InstallGuide`). | Hiện nút **"Cài ứng dụng Angiday"** (nếu Chrome đã phát `beforeinstallprompt`) hoặc hướng dẫn mở menu `⋮ → Cài đặt ứng dụng`. |
| 1.3 | Nhấn **"Cài ứng dụng Angiday"** và xác nhận trong hộp thoại của Chrome. | Biểu tượng **Angiday** xuất hiện trên Màn hình chính Android; toast thông báo cài đặt thành công. |
| 1.4 | Đóng Chrome, mở **Angiday** từ biểu tượng ngoài Màn hình chính, rồi vào lại `/install`. | Ứng dụng mở toàn màn hình không có thanh địa chỉ trình duyệt; thẻ `/install` chuyển sang trạng thái **`Standalone` — "Đã cài trên Màn hình chính"**. |

---

## 2. Cài đặt PWA trên iOS 16.4+ Safari

| Bước | Thao tác | Kết quả mong đợi |
|---|---|---|
| 2.1 | Mở URL ứng dụng bằng **Safari trên iPhone/iPad** (không dùng Chrome/Zalo/Facebook in-app browser), truy cập `/install`. | Thẻ cài đặt tự nhận diện **`iOS Safari`** và hiện hướng dẫn 3 bước có hình minh họa SVG ("Chia sẻ" → "Thêm vào Màn hình chính" → "Mở từ Màn hình chính"). |
| 2.2 | Kiểm tra thẻ xin quyền thông báo ngay bên dưới trên Safari (khi chưa cài). | Không bật hộp thoại hệ thống ngay; hiện cảnh báo **"Cần thêm vào Màn hình chính trước trên iOS"**. |
| 2.3 | (Kiểm tra phụ) Mở cùng URL bằng Chrome hoặc trình duyệt trong Zalo trên iPhone. | Hiện trạng thái `iOS trình duyệt khác` kèm nút **"Sao chép liên kết"** để dán sang Safari. |
| 2.4 | Quay lại Safari, làm theo đúng 3 bước: nhấn **Chia sẻ** → **Thêm vào Màn hình chính** → **Thêm**. | Biểu tượng **Angiday** (nền xanh đậm, không viền đen) xuất hiện trên Màn hình chính iOS. |
| 2.5 | Mở **Angiday** từ Màn hình chính và truy cập `/install`. | Ứng dụng chạy ở chế độ `Standalone`; thẻ cài đặt hiện **"Đã cài trên Màn hình chính"** và nút **"Bật thông báo gợi ý"** ở thẻ dưới đã được mở khóa. |

---

## 3. Bật thông báo (Notification Permission Flow)

| Bước | Thao tác | Kết quả mong đợi |
|---|---|---|
| 3.1 | Trên Android Chrome hoặc iOS PWA đã cài (`Standalone`), mở `/install`. | Thẻ thông báo giải thích rõ 3 lợi ích (nhắc trước 30 phút, 1 món + 1 quán, có chế độ yên lặng) và ghi trung thực rằng thông báo hệ thống dùng giao diện mặc định của iOS/Android. |
| 3.2 | Nhấn **"Để sau"**. | Không bật hộp thoại hệ thống; hiện dòng xác nhận tạm bỏ qua kèm nút **"Xem lại"**. |
| 3.3 | Nhấn **"Xem lại"** → **"Bật thông báo gợi ý"** → chọn **Cho phép (Allow)** trên hộp thoại hệ thống. | Thẻ chuyển sang trạng thái **"Đã bật"** (màu xanh); toast xác nhận thành công; không có lỗi console. |
| 3.4 | (Kiểm tra trường hợp chặn) Thử trên 1 trình duyệt/hồ sơ khác chọn **Chặn (Block)**. | Thẻ chuyển sang trạng thái **"Đang chặn"** và hiển thị hướng dẫn mở Cài đặt trang web để bật lại. |

---

## 4. Nhận Web Push & mở Deep Link (`/s/{id}`)

| Bước | Thao tác | Kết quả mong đợi |
|---|---|---|
| 4.1 | Đảm bảo đã đăng nhập, bật thông báo và hoàn tất đăng ký push (sau khi C2.3 + A4.3 triển khai). | Subscription được lưu cho tài khoản hiện tại trên Supabase; gửi thử 1 push từ staging/scheduler. |
| 4.2 | Khóa màn hình hoặc đưa ứng dụng xuống nền, chờ nhận thông báo push. | Thông báo hệ thống hiển thị đúng **tên món**, **tên quán + khoảng cách + lý do**, icon Angiday; trên iOS không bị lỗi do không chứa `actions`. |
| 4.3 | Chạm vào thông báo trên màn hình khóa / thanh thông báo. | Mở ứng dụng Angiday đúng đường dẫn cùng nguồn `/s/{suggestionId}` (nếu đang mở sẵn tab cùng nguồn thì điều hướng và focus tab đó; nếu chưa mở thì mở cửa sổ mới). |
| 4.4 | Chụp ảnh màn hình thông báo trên **Android Chrome** và **iOS 16.4+ PWA** để lưu bằng chứng nghiệm thu C2.3. | Có đủ ảnh chụp trên cả 2 hệ điều hành. |

---

## 5. Đăng xuất & đăng nhập tài khoản khác trên cùng thiết bị (Tách biệt dữ liệu)

| Bước | Thao tác | Kết quả mong đợi |
|---|---|---|
| 5.1 | Đăng nhập bằng **Tài khoản A** (`/login` qua Magic Link hoặc Google). | Chuyển về `/` thành công; vào `/onboarding` hoặc `/settings` lưu món kiêng riêng của A (ví dụ: kiêng `Thịt vịt`, điểm neo `Nhà A`). |
| 5.2 | Đăng xuất **Tài khoản A** (nút Đăng xuất trên `/login` hoặc thanh tiêu đề). | Phiên A kết thúc; truy cập lại `/settings` hoặc `/onboarding` bị chuyển hướng về `/login?next=...`. |
| 5.3 | Trên **cùng trình duyệt/thiết bị đó**, đăng nhập bằng **Tài khoản B**. | Vào `/settings` và `/`: **không** thấy món kiêng, điểm neo, lịch sử món hay gợi ý của Tài khoản A; chỉ thấy dữ liệu mặc định hoặc dữ liệu riêng của B. |
| 5.4 | Bật lại thông báo push ở **Tài khoản B** trên cùng trình duyệt. | Đăng ký push thành công (không báo lỗi 503/RLS); thông báo gửi cho Tài khoản A không còn gửi tới thiết bị này. |

---

## 6. Xóa tài khoản & xác thực lại trong 15 phút

| Bước | Thao tác | Kết quả mong đợi |
|---|---|---|
| 6.1 | Đăng nhập bằng tài khoản thử nghiệm **Tài khoản Test**, vào `/settings#delete-account`. | Khung "Xóa tài khoản và dữ liệu" liệt kê rõ các dữ liệu sẽ bị xóa; nút **"Xóa vĩnh viễn tài khoản"** bị vô hiệu hóa khi chưa gõ đúng `XOA`. |
| 6.2 | (Kiểm tra phiên quá 15 phút) Dùng phiên đã đăng nhập hơn 15 phút, gõ `XOA` và nhấn **"Xóa vĩnh viễn tài khoản"**. | Máy chủ trả `403` (`reauth_required`); giao diện hiện khung cảnh báo **"Cần xác thực lại phiên đăng nhập"** kèm nút **"Đăng nhập lại để tiếp tục"** trỏ về `/login?next=%2Fsettings%23delete-account`; dữ liệu chưa bị xóa. |
| 6.3 | Nhấn **"Đăng nhập lại để tiếp tục"**, đăng nhập lại tài khoản thử nghiệm (phiên mới < 15 phút), quay lại `/settings#delete-account`, gõ `XOA` và nhấn **"Xóa vĩnh viễn tài khoản"**. | `DELETE /api/account` trả `200`; giao diện hiện thông báo xanh **"Tài khoản và dữ liệu đã được xóa"**; dữ liệu cục bộ bị dọn sạch. |
| 6.4 | Tải lại `/settings` và kiểm tra trong Supabase Dashboard (nếu có quyền). | Bị chuyển về `/login`; toàn bộ bản ghi của tài khoản thử nghiệm trong `profiles`, `user_settings`, `anchors`, `eat_history`, `suggestions`, `push_subscriptions` đã bị xóa sạch. |

---

## 7. Giới hạn đăng ký Beta theo email (Auth Hook)

| Bước | Thao tác | Kết quả mong đợi |
|---|---|---|
| 7.1 | Thử đăng ký trên `/login` (Magic Link hoặc Google) bằng một email **chưa có** trong `public.beta_invites`. | Đăng ký bị từ chối; `/login` hiển thị rõ thông báo tiếng Việt *"Email này chưa nằm trong danh sách mời beta. Vui lòng liên hệ quản trị viên để nhận lời mời."* |
| 7.2 | Thêm email thử nghiệm vào `public.beta_invites` (`insert into public.beta_invites (email) values ('...');`) rồi đăng ký lại trên `/login`. | Đăng ký thành công và vào được ứng dụng; trong `public.beta_invites`, dòng tương ứng có `used_at` khác `null`. |
| 7.3 | Tạm đặt `max_users` bằng đúng số tài khoản hiện có trong `auth.users` (hoặc đạt trần 50), thêm một email mới vào `public.beta_invites`, rồi thử đăng ký bằng email đó. | Đăng ký bị từ chối dù đã có lời mời; `/login` hiển thị thông báo tiếng Việt *"Bản thử nghiệm beta hiện đã đủ số lượng người dùng..."* (sau kiểm thử nhớ đặt lại `max_users = 50`). |
| 7.4 | Mở `/login` khi chưa đăng nhập và kiểm tra thứ tự ưu tiên nút + lỗi gửi email (nếu chưa bật Custom SMTP). | Nút **"Tiếp tục với Google (Khuyên dùng)"** nổi bật ở vị trí chính (màu primary) phía trên biểu mẫu Magic Link (nút phụ). Nếu gửi Magic Link thất bại do giới hạn email/SMTP, khung lỗi tiếng Việt nêu rõ khả năng chạm giới hạn gửi email và gợi ý bấm **"Tiếp tục với Google"**. |
