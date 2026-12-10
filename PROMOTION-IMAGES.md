# Ảnh trên trang promotion — vị trí và tên file

## Cách thêm ảnh (kéo-thả trong Studio)

1. Studio Desk → **Nội dung website** → tab **Ảnh website**.
2. Chọn nhóm (Trang chủ / Behind the lens / Thiết bị / Setup / Demo chọn ảnh / Ảnh mẫu).
3. Kéo ảnh vào ô, hoặc bấm **Chọn ảnh**.
4. Bấm hoặc kéo lên ảnh để đặt **điểm nét** (mắt, khuôn mặt…). Ba khung bên cạnh cho thấy ảnh bị cắt thế nào ở dọc 4:5, ngang 4:3 và điện thoại.
5. Bấm **Lưu lên Drive**. Ảnh được lưu thẳng vào thư mục `Melody Website` trên Google Drive với đúng tên vị trí, và website đổi ngay.

- **Đổi điểm nét** của ảnh đang dùng: nút **Điểm nét** trên ô.
- **Gỡ** ảnh: ảnh được chuyển vào `promotion/_cu/` trên Drive, không bị xoá.
- **Xem vị trí ở đâu**: ở khung preview bên phải, bật **Hiện nhãn ảnh**. Mỗi vị trí có một nhãn tên file (đặc = đã có ảnh, viền gạch = còn trống). Bấm nhãn để mở đúng ô.

Ảnh: JPG, PNG, WebP hoặc AVIF. Website chỉ hiển thị được ảnh dưới 20 MB và 40 megapixel; ảnh lớn hơn được Studio tự thu nhỏ (JPEG chất lượng cao) trước khi lưu lên Drive. Ảnh quá lớn thả thẳng trên Drive sẽ bị website bỏ qua, và tab Ảnh website liệt kê chúng.

## Việc cần làm một lần

Studio chỉ ghi được vào thư mục do chính nó tạo, nên website phải đọc thư mục **Melody Website** (không phải `Photography_Folder` tạo tay):

1. Studio Desk → **Cài đặt & nhật ký** → kết nối Google Drive (nếu chưa).
2. Cùng trang → **Thư viện ảnh website (công khai)** → **Tạo thư mục website**, rồi **Chép ID**.
3. Vercel → melody-ptg → Settings → Environment Variables → sửa `MELODY_DRIVE_ROOT_ID` thành ID vừa chép → Redeploy.
4. Chuyển ảnh cũ: tải lại qua Studio (không kéo trên Drive) để Studio quản lý được điểm nét và nút Gỡ.

Khi `MELODY_DRIVE_ROOT_ID` chưa trỏ đúng, tab Ảnh website hiện cảnh báo kèm ID cần đặt.

## Cấu trúc thư mục Drive

```
Melody Website/              ← MELODY_DRIVE_ROOT_ID
├── Sample/
│   ├── fes/                 ← ảnh mẫu FES (01-…, 02-…)
│   ├── studio/
│   └── outdoor/
└── promotion/               ← ảnh theo vị trí (hero.jpg, behind-3.png…)
    └── _cu/                 ← ảnh đã thay hoặc đã gỡ (website không đọc)
```

---

## Tất cả vị trí ảnh

| Tên file | Nhóm trong Studio | Vị trí trên website | Khung |
|---|---|---|---|
| `hero` | Trang chủ | Màn hình đầu trang chủ, khung bên phải (thay thẻ “The session guide”) | Dọc 4:5 |
| `card-cosplay` | Trang chủ | Thẻ **Cosplay** ở “Những câu chuyện bằng hình” | Ngang |
| `card-portrait` | Trang chủ | Thẻ **Portrait** ở “Những câu chuyện bằng hình” | Ngang |
| `card-outdoor` | Trang chủ | Thẻ **Outdoor** ở “Những câu chuyện bằng hình” | Ngang |
| `about-portrait` | Behind the lens | Ảnh chân dung: mục “Behind the lens / 01” trên trang chủ và đầu trang `/about/` | Dọc 4:5 |
| `behind-1` … `behind-12` | Behind the lens | Lưới “Ngoài khung hình” trên `/about/`, theo thứ tự số | Ngang 4:3 |
| `gear-1` … `gear-12` | Thiết bị | Ảnh món thiết bị thứ N (theo thứ tự trong Studio → Về Melody & thiết bị) | Ngang 4:3 |
| `setup-1` … `setup-6` | Setup | Ảnh setup ánh sáng thứ N trên `/about/` | Ngang 4:3 |
| `demo-1` … `demo-12` | Demo chọn ảnh | 12 khung trên trang thử chọn ảnh `/demo/` | Dọc 4:5 |
| `Sample/fes`, `Sample/studio`, `Sample/outdoor` | Ảnh mẫu | Trang ảnh mẫu `/sample/` và ô “Ý tưởng của bạn” | Theo ảnh |

Ghi chú:

- **Ảnh Drive được ưu tiên** hơn ảnh chọn tay trong admin ở cùng vị trí. Vị trí `behind-N` và `demo-N` giữ mô tả đã nhập trong Studio.
- **Thiết bị và setup**: chỉ hiện khi món thiết bị / setup thứ N đã được tạo trong Studio → Về Melody & thiết bị. Ảnh setup không dùng điểm nét, vì các điểm đánh dấu thiết bị phải nằm đúng chỗ trên ảnh.
- **3 thẻ Cosplay / Portrait / Outdoor** chỉ hiện khi chưa có bộ ảnh Portfolio nào. Khi đã có bộ ảnh (Studio → Portfolio / Ảnh mẫu), lưới bộ ảnh sẽ thay cho 3 thẻ này.
- **Demo**: ô nào chưa có ảnh thì dùng khung minh họa dựng sẵn.
- **Ảnh mẫu**: thả nhiều ảnh cùng lúc. Studio tự đánh số theo thứ tự thả (`03-ten-anh.jpg`). Tiêu đề lấy từ tên file và sửa được ở tab Google Drive.

## Không đổi bằng tab Ảnh website

Các ảnh này vẫn chọn trong Studio như trước:

| Vị trí | Chọn ở đâu |
|---|---|
| Bộ ảnh “Những câu chuyện bằng hình”: ảnh bìa, ảnh trong bộ, trước/sau retouch | Portfolio / Ảnh mẫu → từng bộ ảnh |
| Bộ ảnh nổi bật ở hero (thay ảnh `hero`) | Portfolio → chọn bộ ảnh hiện ở hero |
| Mã QR nhận tiền | Liên hệ & nhận tiền |

Không để ảnh riêng tư hay ảnh của khách trong `Melody Website`: ai có đường liên kết thư mục cũng xem được mọi file trong đó.
