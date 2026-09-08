# Melody Photography

Portfolio **Cinematic Editorial** của Melody, gồm bảng giá FES / Studio / Outdoor và quy trình
đặt lịch. Project dùng Astro, React, Be Vietnam Pro và pnpm. Nền động dùng CSS; tương tác cuộn
dùng IntersectionObserver và requestAnimationFrame, không cần WebGL hoặc video nền.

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
logo; nếu thiếu file sẽ hiển thị tên Melody. Header rộng 96px desktop / 84px mobile; hero
khoảng 240px / 170px. Khung hiển thị xử lý viền trống của PNG gốc mà không sửa file ảnh.
Nếu thay logo bằng ảnh cắt sát, đổi `.brand-logo` về `left: 0; top: 0; width: 100%`.

- CSS nền tảng: `src/styles/global.css`.
- Bố cục Cinematic, nền, khung ảnh và responsive: `src/styles/cinematic.css`.
- Trạng thái section, reveal, timeline, pause và parallax: `src/scripts/motion.ts`.

Desktop dùng `min-height: calc(100svh - var(--header-height))`; ba gói chụp cùng hàng từ 1024px.
Mobile, màn hình thấp và khi phóng to chữ tự tăng chiều cao để không cắt nội dung. Không ép cuộn.
Ánh sáng nền chạy chu kỳ 23–26 giây, dừng khi section ngoài màn hình hoặc tab bị ẩn. Parallax
tối đa 8px, chỉ trên desktop dùng chuột. `prefers-reduced-motion` tắt chuyển động; nội dung vẫn
hiện khi JavaScript bị tắt. FAQ và lưu ý dùng accordion native.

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
portfolio; sắp theo đường dẫn/tên file. Dùng tên file duy nhất để tránh trùng metadata.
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
  },
};
```

Thể loại: `Cosplay`, `Portrait`, `Studio`, `FES`, `Outdoor`. Bộ lọc xuất hiện khi có ít nhất
hai thể loại. Lightbox chỉ chuyển giữa ảnh thuộc bộ lọc đang chọn, hỗ trợ mũi tên, Escape,
phóng to và phục hồi focus. Nếu JavaScript chưa tải, liên kết ảnh vẫn mở ảnh lớn trực tiếp.

```bash
pnpm photos:check
```

## Giá và nội dung

- Giá, nhãn và màu card: `src/content/pricing.ts`.
- Điều kiện dịch vụ: `src/content/rules.ts`.
- FAQ: `src/content/faq.ts`.
- Liên hệ và điều hướng: `src/content/site.ts`.
- Theme nền tảng: `src/themes/melody.ts`; chạy `pnpm theme:build` sau khi sửa theme.

Outdoor: Solo **600K**, Couple **1.000K**, retouch thêm **25K/ảnh**. Số ảnh, thời lượng,
cọc, chỉnh sửa và bàn giao tương tự Studio. Địa điểm, makeup, di chuyển và phát sinh tính
riêng; khi thời tiết bất lợi, cùng trao đổi địa điểm hoặc lịch chụp. Không thêm chính sách
hoàn cọc riêng. Giá và quyền lợi FES/Studio được giữ nguyên.

## Kiểm tra

```bash
pnpm test
pnpm build
pnpm exec playwright install chromium
# Cần dev server đang chạy cho các kiểm tra dưới:
pnpm test:visual
pnpm test:motion
pnpm test:gallery
```

`test:visual` kiểm tra 8 kích thước 320–1920px, font, logo, ba card, chiều cao section,
tràn ngang, menu, accordion và liên kết Facebook. `test:motion` kiểm tra nền chuyển động,
dừng ngoài màn hình, mô phỏng tín hiệu tab ẩn, giảm chuyển động và giới hạn parallax.
Hai script này hỗ trợ URL khác qua biến môi trường `MELODY_VERIFY_URL`.

`test:gallery` tạo 7 ảnh fixture có tên duy nhất để thử hero, giới thiệu, bộ lọc, lightbox và
focus trên desktop/mobile; khối `finally` xóa chính xác các file đó. Không dùng fixture
trong nội dung bàn giao. `pnpm test:e2e` chạy cả ba script theo thứ tự.

Screenshot và báo cáo lưu ở `artifacts/visual/` (đã bỏ qua trong Git).
