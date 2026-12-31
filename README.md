# Hệ thống tuần tra

Giao diện **Next.js**, dữ liệu và đăng nhập ở **Supabase**, ảnh ở **Cloudinary**, web chạy trên **GitHub Pages**.

- Nhân viên (điện thoại): https://tranhoangk41.github.io/tuan-tra/
- Quản lý (máy tính): https://tranhoangk41.github.io/tuan-tra/admin.html

## Chạy trên máy của anh

Cài [Node.js](https://nodejs.org) bản 22 trở lên, mở Terminal trong thư mục này:

| Lệnh | Tác dụng |
|---|---|
| `npm install` | Cài thư viện, chỉ cần một lần |
| `npm run demo` | Chạy với dữ liệu mẫu. Nên dùng khi sửa giao diện, vì không đụng dữ liệu thật |
| `npm run dev` | Chạy với **dữ liệu thật** trên Supabase |
| `npm run check` | Kiểm tra lỗi mã trước khi đưa lên |
| `npm run build` | Dựng web ra thư mục `out/` |

- `npm run demo`: mở http://localhost:3000 (điện thoại) và http://localhost:3000/admin (quản lý).
- `npm run dev`: mở http://localhost:3000/tuan-tra và http://localhost:3000/tuan-tra/admin.

Sửa file rồi lưu, trang tự cập nhật.

## Muốn sửa gì thì mở file nào

| Muốn sửa | File |
|---|---|
| Tên đơn vị, địa chỉ Supabase, nơi lưu ảnh | `src/lib/config.ts` |
| Màu sắc, cỡ chữ, khoảng cách | `src/app/globals.css` (màu nằm ở đầu file) |
| Tên trạng thái, mức độ, cách ghi ngày giờ | `src/lib/format.ts` |
| App điện thoại | `src/components/mobile/` |
| Form báo bất thường 3 bước | `src/components/mobile/report.tsx` |
| Trang quản lý | `src/components/admin/` |
| Trang Tổng quan | `src/components/admin/dashboard.tsx` |
| Trang Tổng kết và so sánh | `src/components/admin/summary.tsx` |
| Báo cáo tháng, dọn ảnh | `src/components/admin/archive.tsx` |
| Đọc và ghi dữ liệu | `src/lib/db.ts` |
| AI nhận diện bất thường (câu lệnh cho AI, model) | `supabase/functions/analyze/index.ts` |
| Tải ảnh lên, xem ảnh | `src/lib/photos.ts` |
| Biểu đồ (đường, cột, bản đồ nhiệt) | `src/components/admin/charts.tsx` |
| Số liệu cho trang Tổng kết | `src/lib/report.ts` |
| Lưu tạm trên máy để mở app nhanh | `src/lib/cache.ts`, `public/sw.js` |
| Nội dung ô nhắc bật thông báo | `src/components/push.tsx` |
| Câu chữ trong thông báo | hàm `create_incident`, `add_update` trong SQL trên Supabase |
| Biểu tượng app | `public/icon.svg`, `public/icon-192.png`, `public/icon-512.png` |
| Tiền tố địa chỉ web khi đổi tên kho hoặc dùng tên miền riêng | `next.config.ts` |

## Đưa bản sửa lên web

Đẩy mã lên nhánh `main`, GitHub tự dựng và đưa web lên. Xem tiến trình ở thẻ **Actions**.

Cần bật một lần: **Settings › Pages › Source › GitHub Actions**.

## Cloudinary

Khóa bí mật không nằm trong kho này. Hàm `cloudinary` trên Supabase giữ khóa và ký cho từng ảnh.

1. Supabase › Edge Functions › Secrets, thêm `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. Hoặc thêm một dòng `CLOUDINARY_URL` dạng `cloudinary://API_KEY:API_SECRET@CLOUD_NAME` với khóa thật.
2. Supabase › Edge Functions, tạo hàm tên `cloudinary` và tắt **Verify JWT** (hàm tự kiểm tra đăng nhập).
3. Trong `src/lib/config.ts`, đặt `photoStore: 'cloudinary'`.

Nếu Cloudinary không nhận ảnh (khóa sai, hết hạn mức), app tự lưu ảnh đó ở Supabase để nhân viên vẫn báo được. Trang **Báo cáo tháng, dọn ảnh** sẽ ghi rõ lý do.

Muốn quay về kho ảnh Supabase thì đặt `photoStore: 'supabase'`. Ảnh đã lưu ở nơi nào vẫn xem được ở nơi đó.

## AI nhận diện bất thường

Chụp ảnh xong, AI (Google Gemini) xem ảnh và điền sẵn tên, loại bất thường. Người báo kiểm tra lại, điền vị trí và phần còn lại. AI lỗi hoặc hết lượt thì vẫn tự điền và gửi bình thường. Loại lấy từ trang **Vị trí, bộ phận, loại**.

Cài một lần:

1. Tạo khóa ở https://aistudio.google.com/apikey.
2. Supabase › Edge Functions › Secrets, thêm `GEMINI_API_KEY`.
3. Supabase › Edge Functions, tạo hàm tên `analyze` với mã trong `supabase/functions/analyze/index.ts`, tắt **Verify JWT** (hàm tự kiểm tra đăng nhập).

Gói miễn phí của Gemini: Google được dùng ảnh gửi lên để cải tiến sản phẩm và người của họ có thể xem. Bật thanh toán cho dự án Google thì không còn vậy, mã giữ nguyên. Muốn tắt AI, đặt `aiAnalyze: false` trong `src/lib/config.ts`.

## Thông báo về điện thoại

Khi giao việc, điện thoại người nhận hiện thông báo dù không mở app. Mỗi người cần bấm **Bật thông báo** một lần trên máy của mình. iPhone phải thêm app vào màn hình chính trước (iOS 16.4 trở lên). Trang **Nhân viên và quyền** cho biết ai đã bật.

Cài một lần trên Supabase:

1. Edge Functions, tạo hàm tên `push` với mã trong `supabase/functions/push/index.ts`, tắt **Verify JWT** (hàm không nhận nội dung từ bên ngoài, chỉ gửi thông báo đang chờ).
2. SQL Editor, chạy `supabase/thong-bao-day.sql`.

Không cần thêm khóa nào: hàm tự tạo khóa và cất trong cơ sở dữ liệu.

## Lưu ý

Kho này là Public: không đưa API Secret, khóa `service_role` hay mật khẩu vào bất kỳ file nào.
