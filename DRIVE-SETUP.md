# Melody — lưu ảnh trên Google Drive

Ảnh và tệp của khách (preview album, bản retouch, tệp đính kèm, ảnh đã công bố) được lưu trong thư mục **Melody Studio** trên Google Drive cá nhân của Melody. Supabase chỉ giữ dữ liệu: booking, quyền truy cập và việc file nào thuộc booking nào.

Thư viện ảnh mẫu công khai (`Sample/`, `promotion/`) không đổi: vẫn đọc bằng `MELODY_DRIVE_API_KEY` như trước.

## Thiết lập một lần

### 1. Tạo OAuth client trong Google Cloud

1. Mở <https://console.cloud.google.com/>, đăng nhập **đúng tài khoản Gmail sẽ chứa ảnh**, tạo project (ví dụ “Melody Studio”). Có thể dùng chung project đang có API key của Drive.
2. **APIs & Services → Library**: bật **Google Drive API** (nếu chưa bật).
3. **Google Auth Platform → Branding**: tên ứng dụng “Melody Studio”, email hỗ trợ, logo (không bắt buộc). Thêm domain website vào **Authorized domains**.
4. **Data Access → Add or remove scopes**: chỉ chọn `.../auth/drive.file` (“See, edit, create, and delete only the specific Google Drive files you use with this app”). Đây là quyền không nhạy cảm nên Google **không yêu cầu thẩm định**.
5. **Audience**: chọn **External**, sau đó bấm **Publish app** để chuyển sang **In production**.
   > ⚠️ Bắt buộc. Nếu để “Testing”, Google tự hủy quyền sau **7 ngày** và ảnh mới sẽ không lưu được.
6. **Clients → Create client** → loại **Web application**. Ở **Authorized redirect URIs** thêm chính xác:
   - Production: `https://<domain-của-bạn>/api/admin/drive-storage/callback`
   - Chạy thử ở máy (không bắt buộc): `http://127.0.0.1:4380/api/admin/drive-storage/callback`

   Studio Desk → **Cài đặt** cũng hiển thị địa chỉ này kèm nút sao chép khi chưa cấu hình xong.

7. Lưu lại **Client ID** và **Client secret**.

### 2. Biến môi trường trên Vercel

| Biến                          | Giá trị                                                      |
| ----------------------------- | ------------------------------------------------------------ |
| `MELODY_GOOGLE_CLIENT_ID`     | Client ID ở bước trên                                        |
| `MELODY_GOOGLE_CLIENT_SECRET` | Client secret                                                |
| `MELODY_TOKEN_KEY`            | 32 byte ngẫu nhiên dạng base64, tạo bằng lệnh bên dưới       |
| `MELODY_PORTAL_ORIGIN`        | Đã có: `https://<domain-của-bạn>` (dùng để tạo redirect URI) |
| `MELODY_GOOGLE_REDIRECT_URI`  | Không bắt buộc; chỉ đặt khi redirect khác mặc định           |

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

`MELODY_TOKEN_KEY` dùng để mã hóa khóa Google trước khi lưu vào database. Giữ bí mật, không đặt trong biến `PUBLIC_`. Nếu đổi khóa này, cần kết nối lại Drive.

### 3. Database

Áp dụng `supabase/migrations/202612030009_drive_storage.sql` rồi `202612030010_drive_originals.sql` sau migration 001–008, **trước khi** triển khai code mới: kể từ bản này mọi lần upload đều ghi vào bảng `melody_storage_objects`. Không reset database. Local tự áp dụng khi khởi động lại server.

### 4. Kết nối

Studio Desk → **Cài đặt & nhật ký** → **Kết nối Google Drive** → chọn tài khoản Gmail → cho phép quyền tạo và quản lý file. Nếu Google hiện ô chọn quyền, hãy **đánh dấu** ô đó; thiếu quyền thì Melody sẽ từ chối kết nối.

Sau khi kết nối: ảnh và tệp mới lưu vào `Melody Studio/Bookings/<booking>/` và `Melody Studio/Website/`. Ảnh cũ vẫn ở Supabase và hiển thị bình thường (sẽ được chuyển ở bước B5).

## Bản gốc độ phân giải đầy đủ

Khi Drive đã kết nối và bật lưu ảnh mới vào Drive, mỗi lần upload ảnh album hoặc bản retouch trong Studio sẽ lưu **hai** file:

- **Ảnh xem trước** WebP 2200 px (dưới 3 MB) cho khách xem trong portal, như trước.
- **Bản gốc** (JPG, PNG, WebP hoặc AVIF, tối đa 200 MB) gửi **thẳng từ trình duyệt lên Google Drive** theo từng phần 16 MB, có thanh tiến độ và tự gửi tiếp khi mạng chập chờn. File nằm trong `Melody Studio/Bookings/<booking>/originals/` với tên file gốc.

Máy chủ chỉ chấp nhận bản gốc khi file trên Drive đúng lần upload đó (cùng mã, kích thước, loại, thư mục và nội dung thật là ảnh). Mở bản gốc từ Studio: thẻ ảnh trong album có liên kết **Bản gốc trên Drive ↗**; bàn hậu kỳ có **Ảnh gốc từ máy ↗** và **Bản N độ phân giải đầy đủ ↗**. Các liên kết mở trong Google Drive, nơi Melody đã đăng nhập.

Nếu ảnh xem trước đã lưu mà bản gốc lỗi: trong album bấm **Thử lại N bản gốc** (đừng chọn lại file, sẽ bị trùng tên); trong upload retouch theo lô chỉ cần bấm gửi lại. Khi Drive chưa kết nối, Studio chỉ lưu ảnh xem trước như trước.

Hiện bản gốc chỉ dành cho Studio; khách chưa tải được bản gốc trong portal. Bản gốc của ảnh đã xóa khỏi album vẫn còn trên Drive cho tới khi có bước dọn dẹp (B6).

## Thư viện ảnh website (công khai) — tạo bằng một nút

Trang ảnh mẫu và ảnh giới thiệu đọc từ một thư mục Drive **công khai** bằng API key chỉ đọc. API key không tạo được thư mục, nên Studio dùng kết nối Google Drive ở trên để dựng sẵn:

1. Kết nối Google Drive (mục 4 ở trên).
2. Studio Desk → **Cài đặt & nhật ký** → **Thư viện ảnh website (công khai)** → bấm **Tạo thư mục website**. Studio tạo `Melody Website/` với `Sample/fes`, `Sample/studio`, `Sample/outdoor`, `promotion/`, tệp `HUONG-DAN.txt` và vài ảnh thử trong `_mau-thu/`, rồi chia sẻ “Bất kỳ ai có đường liên kết đều xem được”. Bấm lại an toàn: không tạo trùng, không thêm ảnh thử lần hai.
3. Trên Vercel đặt `MELODY_DRIVE_API_KEY` (Google Cloud → Credentials → API key, **giới hạn chỉ dùng Google Drive API**) và `MELODY_DRIVE_ROOT_ID` = ID thư mục Studio hiển thị (có nút **Chép ID**). Triển khai lại.
4. Mở lại mục này: bốn bước đều có dấu ✓ khi website đã đọc được thư viện.

Từ đó tải ảnh trong **Nội dung website → Ảnh website** (kéo-thả, chọn điểm nét); Studio chỉ ghi được vào thư mục do chính nó tạo (quyền `drive.file`), nên `MELODY_DRIVE_ROOT_ID` phải là thư mục `Melody Website` này — thư mục tạo tay trên Drive chỉ đọc được, không tải lên được.

Website **không** đọc `_mau-thu/`. Muốn thử, kéo một ảnh thử vào `Sample/...` hoặc `promotion/` (ví dụ `about-portrait.jpg`), đợi khoảng 5 phút, rồi kéo ra lại. Không để ảnh riêng tư hay ảnh của khách trong `Melody Website/`: ai có ID thư mục cũng xem được danh sách file.

## Vận hành

- **Ứng dụng chỉ thấy file do chính nó tạo.** Không đọc được các file khác trong Drive của Melody.
- **Không đổi tên, di chuyển ra ngoài hay xóa** file trong thư mục Melody Studio bằng tay; portal tham chiếu theo ID file. Di chuyển trong cùng Drive vẫn được, xóa thì ảnh sẽ mất khỏi portal.
- **Dung lượng** dùng chung với Gmail và Google Photos (15 GB miễn phí). Cài đặt hiển thị mức đã dùng; khi đầy, upload mới báo lỗi rõ ràng.
- **Đổi mật khẩu Google hoặc gỡ quyền ứng dụng** sẽ ngắt kết nối: ảnh trên Drive tạm không tải được, Cài đặt hiện cảnh báo và nút **Kết nối lại**. Phải kết nối lại **đúng tài khoản cũ**; tài khoản khác bị từ chối để không làm mất ảnh đang lưu.
- **Tắt “Lưu ảnh và tệp mới vào Google Drive”** để tạm lưu ảnh mới ở Supabase (ví dụ khi Drive đầy). Ảnh đã ở Drive vẫn hiển thị.
- **Ngắt kết nối** chỉ thu hồi quyền của ứng dụng, không xóa file nào trên Drive.
