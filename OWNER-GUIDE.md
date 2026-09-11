# Cập nhật website Melody

Website có hai trang: `/` để xem dịch vụ và chuẩn bị tin nhắn, `/guide/` để đọc đầy đủ hoặc in.
Nội dung được tạo lúc build. Sau khi sửa file hoặc thêm ảnh, chạy `pnpm build` để cập nhật bản phát hành.

## Giá và quy định

1. Sửa gói FES, Studio, Outdoor trong `src/content/pricing.ts`. `price` là giá hiển thị;
   `description` là quyền lợi đầy đủ, `summary` là bản ngắn trên card. Khi đổi quyền lợi, cập nhật
   cả hai để phần so sánh, bản in và tin nhắn đồng nhất.
2. Sửa điều khoản trong `src/content/rules.ts`; giữ nguyên `id` của nhóm để các liên kết đã chia sẻ
   tiếp tục hoạt động. `essentials` là bản tóm tắt; `preparationTasks` là checklist khách tự đánh dấu.
3. Cập nhật các mốc tóm tắt tương ứng trong `src/components/sections/RulesSection.astro` và
   `src/components/sections/ProcessSection.astro` khi đổi chính sách. Các mốc này là nội dung biên tập,
   không được tự phân tích từ câu chữ của điều khoản.
4. Sửa FAQ trong `src/content/faq.ts`. Nếu thêm hoặc sắp lại câu hỏi, cập nhật nhóm chủ đề và
   liên kết điều khoản trong `src/components/FaqAccordion.tsx`.
5. Đặt ngày hiệu lực đã xác nhận vào `profile.policyEffectiveDate` trong `src/content/profile.ts`.
   Không có ngày thì bản hướng dẫn không hiển thị ngày hiệu lực.

## Hình ảnh và giới thiệu

- Đặt một ảnh chính vào `src/assets/photos/hero/`, một chân dung vào `about/`. Nếu có nhiều file,
  website lấy file đầu theo tên. Dùng ảnh JPG/WebP/PNG/AVIF, sRGB, cạnh dài khoảng 1600px trở lên.
- Đặt 6–12 ảnh chọn lọc vào `featured/`, `fes/`, `studio/`, `outdoor/` dưới cùng thư mục photos.
  Website hiện tối đa 18 ảnh và tự tạo ảnh responsive WebP/AVIF.
- Trong `src/content/photos.ts`, dùng đúng tên file làm khóa và ghi `alt`, `title`, `category`,
  `order`, `credit`, `objectPosition`. Số `order` nhỏ xuất hiện trước; `objectPosition: '50% 30%'`
  giúp giữ chủ thể ở phần trên khung crop. Tránh trùng tên file giữa các thư mục.
- Chỉnh lời giới thiệu, phạm vi di chuyển và ghi chú lịch nhận chụp trong `src/content/profile.ts`.
  Thành phố đang là **TP. Hồ Chí Minh** trong `site.ts`.
- `clientQuotes` và `projectStories` đã có component; chỉ điền nội dung thật đã được đồng ý sử dụng.
  Dự án dùng tên file ảnh từ portfolio. Để mảng trống sẽ ẩn phần tương ứng.

Hero và chân dung hiện dùng mô tả tổng quát trong component section. Khi chọn được ảnh cụ thể,
cập nhật `alt` ở `HeroSection.astro` và `AboutSection.astro` để mô tả chính xác ảnh đó.

## Domain, liên hệ và chia sẻ

`src/content/site.ts` chứa owner, mạng xã hội, menu và domain. **Giữ `url: ''` cho đến khi chốt domain.**
Khi đã có domain, dùng origin như `https://your-domain.com` và build lại. Canonical, Open Graph URL,
`/sitemap.xml` và tham chiếu sitemap trong robots sẽ được tạo. Không dùng URL localhost hoặc preview
trong cấu hình công khai.

Đặt ảnh chia sẻ đã duyệt vào `public/brand/`, rồi điền đường dẫn vào `profile.socialImage`.
Nếu chưa có ảnh chia sẻ, metadata dùng logo sau khi cấu hình domain. Kiểm tra link preview sau khi phát hành.
Zalo đang trống nên chưa có liên kết công khai; chỉ điền đường dẫn khi đã có kênh phù hợp.

Khách soạn và sao chép tin nhắn trên thiết bị, rồi tự gửi qua Facebook/Instagram. Website không gửi
tin nhắn, không giữ lịch tự động và không lưu nội dung của khách lên máy chủ. Chỉ tùy chọn giảm chuyển động
được lưu trong trình duyệt. Chưa cài analytics.

## Kiểm tra trước khi cập nhật bản phát hành

Chạy `pnpm test`, `pnpm build`. Với dev server đang chạy, chạy `pnpm test:e2e`.
Mở production preview ở cổng 4322 rồi chạy `pnpm test:production` và `pnpm test:accessibility`.
Khi đã có domain, đặt `MELODY_PUBLIC_ORIGIN` theo domain đã cấu hình cho kiểm tra production.

Kiểm tra thêm trên điện thoại thật: mở menu, chọn gói, đọc quy định dài, sao chép tin nhắn, xem ảnh
và bật giảm chuyển động. Mở `/guide/`, chọn **In / Lưu PDF** và xem preview. Kiểm tra lại mốc giá,
cọc, chỉnh sửa và bàn giao trước khi công bố thay đổi. Báo cáo tự động nằm trong `artifacts/visual/`.
