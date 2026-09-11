# Melody Photography

Website **Dark Editorial** của Melody, gồm bảng giá FES / Studio / Outdoor, quy định và hướng
dẫn đặt lịch. Project dùng Astro, React, Be Vietnam Pro và pnpm. Nền GhostFibers từ React Bits
dùng OGL/WebGL2; nội dung được render sẵn, nền tải sau khi trang đã sẵn sàng.

## Chạy project

```bash
pnpm install
pnpm dev
```

Build production:

```bash
pnpm build
pnpm preview
```

## Logo và giao diện

Đặt logo PNG tại `public/brand/melody-logo.png`. Header, hero, giới thiệu và liên hệ tự nhận
logo; nếu thiếu file sẽ hiển thị tên Melody. Logo header rộng 96px desktop / 84px mobile;
logo hero thay đổi theo viewport. Khung hiển thị xử lý viền trống của PNG gốc mà không sửa file ảnh.
Nếu thay logo bằng ảnh cắt sát, đổi `.brand-logo` về `left: 0; top: 0; width: 100%`.

- Bố cục, responsive và giao diện đã hợp nhất: `src/styles/site.css`.
- Màu, khoảng cách, bo góc và thời lượng: `src/styles/tokens.css`.
- Khung ảnh, bảng so sánh, checklist và các component mới: `src/styles/components.css`.
- Từng section: `src/components/sections/`; thứ tự trang: `src/pages/index.astro`.
- Nền GhostFibers và cấu hình màu / hiệu năng: `src/components/backgrounds/`, `src/scripts/background.ts`.
- Trạng thái section, reveal, timeline, pause và parallax: `src/scripts/motion.ts`.

Desktop dùng `min-height: calc(100svh - var(--header-height))`; ba gói chụp cùng hàng từ 1024px.
Mobile, màn hình thấp và khi phóng to chữ tự tăng chiều cao để không cắt nội dung. Không ép cuộn.
GhostFibers dùng một canvas, tối đa 1,6 triệu pixel; giới hạn 30 FPS desktop / 24 FPS mobile,
giảm còn 18 FPS nếu bật tiết kiệm dữ liệu. Nền dừng khi tab bị ẩn; `prefers-reduced-motion`
giữ một khung hình tĩnh. Nút **Giảm chuyển động** trong menu/footer ghi nhớ lựa chọn trên thiết bị;
thiết lập giảm chuyển động của hệ điều hành luôn được tôn trọng. CSS dự phòng vẫn hiện khi không có WebGL2. Parallax tối đa 8px, chỉ
trên desktop dùng chuột. Các chi tiết khẩu độ SVG chỉ chuyển động trong section đang xem.
Nội dung vẫn hiện khi JavaScript bị tắt; quy định và FAQ dùng accordion native.

Mobile có chọn gói theo tab; FAQ chia 3 chủ đề. Quy định hỗ trợ tìm không dấu và liên kết
từng mục như `#rule-delivery`, kèm nút sao chép liên kết. Chọn dòng Solo/Couple tự điền cả
không gian và số người vào tin nhắn ở phần liên hệ. Có thể thêm concept, ngày và địa điểm.
Tin nhắn được soạn trên trình duyệt; người dùng sao chép rồi gửi qua Facebook / Instagram.
Footer lấy thông tin owner và tech stack từ `src/content/site.ts`.

## Font tiếng Việt

Toàn trang dùng Be Vietnam Pro, self-host bằng Fontsource ở weight 400/500/600/700.
Import `@fontsource/be-vietnam-pro/400.css` và các weight tương ứng để nạp đủ Latin,
Latin mở rộng và tiếng Việt. Không chỉ import `vietnamese-400.css`: thiếu Latin sẽ làm các
ký tự trong cùng một từ hiển thị bằng những font khác nhau.

## Thêm ảnh

```text
src/assets/photos/hero/       Ảnh hero, lấy file đầu tiên theo tên
src/assets/photos/about/      Ảnh chân dung giới thiệu, lấy file đầu tiên theo tên
src/assets/photos/featured/   Portfolio chung, mặc định thể loại Cosplay
src/assets/photos/fes/        Ảnh FES
src/assets/photos/studio/     Ảnh Studio
src/assets/photos/outdoor/    Ảnh Outdoor
```

Hero và ảnh giới thiệu không tự đưa vào gallery. Portfolio lấy tối đa 18 ảnh từ bốn thư mục
portfolio; ưu tiên `order` tăng dần, sau đó đường dẫn/tên file. Dùng tên file duy nhất để tránh trùng metadata.
Hỗ trợ JPG, JPEG, PNG, WebP, AVIF. Gallery cuộn ngang, có lightbox và bộ lọc các thể loại
thực sự có ảnh. Chưa có ảnh sẽ hiện thiết kế trừu tượng và liên kết Facebook.

Thêm mô tả, tên concept, thể loại và điểm căn ảnh trong `src/content/photos.ts`:

```ts
export const photoDetails: Record<string, PhotoDetail> = {
  '01-your-concept.jpg': {
    alt: 'Mô tả nội dung thật của bức ảnh',
    title: 'Tên concept',
    category: 'Portrait',
    objectPosition: '50% 35%',
    order: 1,
    credit: 'Credit đã thống nhất với người trong ảnh',
  },
};
```

Thể loại: `Cosplay`, `Portrait`, `Studio`, `FES`, `Outdoor`. Bộ lọc xuất hiện khi có ít nhất
hai thể loại. Lightbox chỉ chuyển giữa ảnh thuộc bộ lọc đang chọn, hỗ trợ mũi tên, Escape,
phóng to và phục hồi focus. Ảnh preview vẫn hiển thị khi JavaScript chưa tải.

```bash
pnpm photos:check
```

## Giá và nội dung

- Giá, nhãn và màu card: `src/content/pricing.ts`.
- Điều kiện dịch vụ: `src/content/rules.ts`.
- FAQ: `src/content/faq.ts`.
- Liên hệ và điều hướng: `src/content/site.ts`.
- Giới thiệu, phạm vi di chuyển, lịch nhận chụp, ngày hiệu lực quy định, phản hồi và câu chuyện dự án: `src/content/profile.ts`.
- Giao diện hiện tại dùng `src/styles/tokens.css` và `site.css`. Theme Astryx trong `src/themes/`
  được giữ cho component Astryx tùy chọn; trang hiện tại chỉ tải reset, không tải toàn bộ thư viện CSS.

Outdoor: Solo **600K**, Couple **1.000K**, retouch thêm **25K/ảnh**. Số ảnh, thời lượng,
cọc, chỉnh sửa và bàn giao tương tự Studio. Địa điểm, makeup, di chuyển và phát sinh tính
riêng; khi thời tiết bất lợi, cùng trao đổi địa điểm hoặc lịch chụp. Không thêm chính sách
hoàn cọc riêng. Giá và quyền lợi FES/Studio được giữ nguyên.

## Thông tin công khai và bản in

Địa điểm đã xác nhận: **TP. Hồ Chí Minh**. `site.url` để trống theo yêu cầu của owner.
Website chưa tạo canonical, URL Open Graph hay sitemap khi chưa có domain. Khi chốt domain,
đặt origin HTTPS vào `site.url` (không có đường dẫn hoặc tham số), rồi build lại: `/sitemap.xml`,
robots sitemap reference và metadata của cả hai trang tự cập nhật. Favicon đã có sẵn.

`/guide/` là bản đọc/in độc lập, lấy cùng dữ liệu giá, quy định, checklist, quy trình và FAQ với
trang chính. Nút **In / Lưu PDF** mở hộp thoại in của trình duyệt. Trang này không tải React
hay GhostFibers. Script được xuất thành file riêng để đáp ứng CSP.

Các trường tùy chọn trong `profile.ts` để trống sẽ không hiển thị. `policyEffectiveDate` dùng
`YYYY-MM-DD` sau khi owner xác nhận; `socialImage` là đường dẫn ảnh trong `public/`.
`clientQuotes` nhận tên, trích dẫn thật, bối cảnh và liên kết nguồn tùy chọn. `projectStories`
nhận tiêu đề, brief, cách thực hiện, kết quả và tên file ảnh trong portfolio. Dự án chỉ hiện
khi có ảnh khớp. Ảnh thật, feedback và case study vẫn đang chờ nội dung từ Melody.

Xem [OWNER-GUIDE.md](OWNER-GUIDE.md) để cập nhật nội dung từng bước.

## Kiểm tra

```bash
pnpm test
pnpm build
pnpm exec playwright install chromium
# Cần dev server đang chạy cho các kiểm tra dưới:
pnpm test:visual
pnpm test:motion
pnpm test:gallery
pnpm test:guide
pnpm test:upgrade
# Cần production preview ở cổng 4322:
pnpm preview --host 127.0.0.1 --port 4322
pnpm test:production
pnpm test:accessibility
```

`test:visual` kiểm tra 9 kích thước 320–1920px, font, logo, ba card, chiều cao section,
tràn ngang, menu, accordion và liên kết Facebook. `test:motion` kiểm tra nền chuyển động,
dừng ngoài màn hình, mô phỏng tín hiệu tab ẩn, giảm chuyển động và giới hạn parallax.
Hai script này hỗ trợ URL khác qua biến môi trường `MELODY_VERIFY_URL`.

`test:gallery` tạo 7 ảnh fixture có tên duy nhất để thử hero, giới thiệu, bộ lọc, lightbox và
focus trên desktop/mobile; khối `finally` xóa chính xác các file đó. Không dùng fixture
trong nội dung bàn giao. `pnpm test:e2e` chạy visual, motion, gallery, guide và upgrade theo thứ tự.

`test:upgrade` kiểm tra 6 lựa chọn gói, địa điểm, liên kết quy định, checklist, bản in,
chế độ giảm chuyển động và trường hợp trình duyệt không cho lưu cài đặt. `test:production`
kiểm tra CSP, nền, header và metadata sau build. Khi đã cấu hình domain, đặt biến
`MELODY_PUBLIC_ORIGIN` theo domain đó trước khi chạy kiểm tra production.
`test:accessibility` dùng axe ở trạng thái thu gọn, mở rộng, menu và trang hướng dẫn.
Đây là kiểm tra tự động bằng Chromium; vẫn cần kiểm tra trên thiết bị thật trước khi phát hành.

Screenshot và báo cáo lưu ở `artifacts/visual/` (đã bỏ qua trong Git).
