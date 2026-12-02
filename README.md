# Angiday – Hồ sơ bàn giao cho AG (Antigravity) và Codex

## Development

Install Node.js 24 and pnpm 11.25.0, then run `pnpm install` and `pnpm --filter @angiday/web dev`. Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` before opening a PR. Copy `.env.example` to `.env.local` when configuration is needed; never commit secrets.

## Gói này có gì

| File | Dành cho | Nội dung |
|---|---|---|
| `docs/MASTER_PLAN.md` | Cả hai agent + chủ sản phẩm | Tầm nhìn, phạm vi, quyết định kỹ thuật, kiến trúc, luật engine, rủi ro, lộ trình |
| `docs/TASKS.md` | Cả hai agent | Task chia 2 lane, tiêu chí nghiệm thu, thứ tự phụ thuộc |
| `AGENTS.md` | Codex (và mọi agent) | Luật làm việc, sở hữu file, Definition of Done |
| `GEMINI.md` | Antigravity | Phần riêng cho lane UI và kiểm thử trên trình duyệt |
| `prototype/angiday-demo.html` | Cả hai | Demo chạy được, mở bằng trình duyệt, là chuẩn tham chiếu UI và logic engine |
| `data/dishes.seed.json` | Codex | 21 món + quán minh họa để seed database |
| `docs/REVIEWER_PROMPT.md` | Agent thứ ba | Prompt kiểm tra từng PR trước khi bạn merge |

## Cách dùng

1. Tạo repo GitHub trống (ví dụ `angiday`). Giải nén gói này vào gốc repo, commit lên `main`.
2. Giữ nguyên `AGENTS.md` và `GEMINI.md` ở gốc repo vì agent tự đọc các file này.
3. **Codex:** mở repo, giao prompt khởi động bên dưới. Bắt đầu từ task `C0.1`.
4. **Antigravity:** mở cùng repo ở workspace riêng (clone riêng hoặc worktree), giao prompt khởi động bên dưới. Chờ `C0.1` merge rồi bắt đầu `A1.1`.
5. Mỗi agent làm trên nhánh riêng (`c/...`, `a/...`), mở PR, bạn duyệt rồi merge.

## Prompt khởi động – Codex

```
Bạn là Lane C (Codex) của dự án Angiday. Đọc AGENTS.md, docs/MASTER_PLAN.md và docs/TASKS.md.
Làm lần lượt C0.1 → C0.2 → C1.1 → C1.2. Mỗi task một nhánh c/<id>-slug và một PR.
Port nguyên hành vi engine từ prototype/angiday-demo.html (hàm evaluate, pick, reasonsFor), không tự đổi luật.
Dừng và hỏi tôi khi gặp giới hạn free tier, xung đột giữa kế hoạch và task, hoặc cần nội dung pháp lý.
Cuối mỗi task báo: đã làm gì, chạy lệnh nào, kết quả, câu hỏi còn mở.
```

## Prompt khởi động – Antigravity

```
Bạn là Lane A (Antigravity) của dự án Angiday. Đọc AGENTS.md, GEMINI.md, docs/MASTER_PLAN.md và docs/TASKS.md.
Mở prototype/angiday-demo.html trong trình duyệt, thử mọi điều khiển, rồi dựng lại thành component React có kiểu dữ liệu.
Làm A1.1 → A1.2 → A1.3 sau khi C0.1 đã merge. Mỗi task một nhánh a/<id>-slug và một PR kèm ảnh chụp 360 px và 1280 px, sáng và tối.
Không sửa file thuộc lane Codex. Cần đổi contract thì mở issue cross-lane.
Giao diện tiếng Việt, tông dark navy / cyan / tím, glassmorphism nhẹ.
```

## Trước khi ra mắt, chủ sản phẩm cần tự làm

- Thay toàn bộ quán minh họa trong `dishes.seed.json` bằng quán thật đã kiểm chứng (sao, số review, giờ mở cửa, địa chỉ, tọa độ).
- Cung cấp văn bản pháp lý cuối cùng (chính sách quyền riêng tư, điều khoản, đồng ý vị trí theo Nghị định 13/2023/NĐ-CP).
- Quyết định giải pháp thời tiết khi thương mại hóa (gói Open-Meteo thương mại hoặc nguồn khác).
