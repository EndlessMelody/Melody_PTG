# Melody — chạy và vận hành portal

Ba khu vực: `/` giới thiệu dịch vụ, `/client/` cho từng booking, `/admin/` cho Melody. Giữ Astro/React; API chạy trên Vercel, dữ liệu và preview dùng Supabase. Nội dung promotion có bản nháp/xuất bản.

## Client Portal v5 — 10 hạng mục

Áp dụng `202612010008_client_upgrade.sql` sau migration 001–007. Migration bổ sung dữ liệu và mở MIME `application/pdf` cho bucket **riêng** `melody-private`; bucket công khai vẫn chỉ nhận ảnh WebP. Không reset database, không chạy lại các migration cũ. Local tự áp dụng khi khởi động server với namespace hiện có.

- **Chuẩn bị:** khách và Melody cùng sửa moodboard tối đa 8 ảnh từ thư viện hoặc ảnh riêng dưới 3 MB. Brief tự lưu có phiên bản, khôi phục nháp và đối chiếu xung đột. Khách gửi brief, Melody xác nhận; sửa tiếp sẽ cần thống nhất lại. Mong muốn về góc chụp, retouch, chi tiết tự nhiên và giới hạn cá nhân đều tùy chọn.
- **Tổng quan:** việc cần phản hồi dẫn tới đúng tab, được suy ra từ trạng thái thực; đánh dấu đọc thông báo không đóng việc.
- **Thu chi:** tạo đề nghị chi phí, khách đồng ý hoặc yêu cầu trao đổi. Khoản chờ duyệt chưa cộng tiền. Sửa đề nghị tạo phiên bản mới; duyệt lại hoặc hủy có lịch sử. Các khoản đã ghi nhận trước nâng cấp giữ nguyên. Phí ảnh thêm vẫn chốt trong bước chọn ảnh.
- **Ảnh:** gán nhóm outfit/concept cho các ảnh đang lọc; khách tìm tên file, lọc đã xem/chưa xem/phân vân, tiếp tục ảnh đang xem. Lưới phân trang 24 ảnh; yêu thích và retouch vẫn độc lập. Tiến độ xem lưu theo tài khoản, hoặc theo mã booking nếu chưa liên kết tài khoản.
- **Người đồng hành:** chủ booking chọn nhóm preview được phép xem rồi tạo link mời 7 ngày. Link chỉ hiển thị lúc tạo, token được đổi sang cookie HttpOnly và gỡ khỏi thanh địa chỉ khi mở. Người được mời chỉ xem và bình chọn, không đọc tài chính/hội thoại/bản duyệt. Chủ booking chốt cuối; khóa chọn ảnh dừng bình chọn; thu hồi link chặn cả ảnh và dữ liệu.
- **Hậu kỳ / bàn giao:** bật duyệt mẫu theo booking, upload bản retouch rồi chọn 1–3 bản mới nhất để gửi. Khách chỉ xem những bản đã chủ động công bố; phản hồi và tọa độ ghi chú gắn đúng phiên bản. Bộ mẫu mới cần duyệt lại. Góp ý mẫu không trừ quota revision sau bàn giao. Booking đã bật phải duyệt mẫu trước bàn giao; tắt yêu cầu cần lý do. Mong muốn của khách có thể xem trong bàn hậu kỳ.
- **Trao đổi:** trả lời một tin cụ thể; mỗi tin tối đa 5 ảnh/PDF, tối đa 3 MB/tệp. PDF được tải xuống; mọi tệp giữ trong kho riêng. Ảnh chuyển khoản không tự xác nhận tiền. Tệp chưa gửi chỉ uploader và admin đọc được; tệp gửi rồi chỉ người có quyền booking đọc được.
- **Hồ sơ của tôi:** tài khoản email liên kết nhiều booking bằng đủ hai mã. Không tự gộp theo tên/email liên hệ. Sở thích chỉ được đưa sang booking khi khách chủ động áp dụng. Album cũ vẫn tuân theo thời hạn lưu ảnh đã thỏa thuận.
- **Chuyển quyền:** admin mở booking → Nhật ký → Tài khoản khách & email. Tài khoản nhận phải từng xác minh email. Chuyển quyền thay mã truy cập, thu hồi phiên dùng mã cũ và các lời mời; mã mới chỉ hiện một lần.

### Bật đăng nhập và thông báo email trên production

1. Trong Supabase Auth, bật Email và cho phép tạo user qua OTP; giữ kiểm tra email admin riêng bằng `MELODY_ADMIN_EMAIL`. Tài khoản khách mới chưa có quyền đọc booking nào cho đến khi liên kết đúng hai mã hoặc được admin chuyển quyền.
2. Cấu hình custom SMTP của Supabase bằng tên miền gửi đã xác minh. Đổi template đăng nhập email sang mã `{{ .Token }}` thay vì magic link. Dùng thời hạn OTP 10 phút, giữ cooldown gửi lại ít nhất 60 giây. Thử với một email khách ngoài nhóm Supabase trước khi bật giao diện.
3. Đặt `MELODY_EMAIL_LOGIN_ENABLED=true`. Nếu chưa bật, đăng nhập bằng mã booking vẫn hoạt động và giao diện không mời khách nhập email trên màn đăng nhập.
4. Để gửi cập nhật portal, cấu hình `MELODY_PORTAL_ORIGIN` (origin HTTPS), `MELODY_EMAIL_FROM`, `MELODY_SMTP_HOST`, `MELODY_SMTP_PORT` (465/TLS hoặc 587/STARTTLS), `MELODY_SMTP_USER`, `MELODY_SMTP_PASSWORD` ở server. Không đặt bí mật vào biến `PUBLIC_`. Có thể dùng cùng dịch vụ SMTP đã cấu hình cho Supabase; đây là hai cấu hình riêng.
5. Khách tự chọn nhóm email trong Hồ sơ của tôi, mặc định tắt. Chỉ sự kiện mới sau khi liên kết và bật nhận thư được đưa vào hàng đợi; không gửi bù lịch sử. Nội dung email chỉ có tóm tắt và đường dẫn portal, không có ảnh riêng hoặc mã truy cập.
6. Thử gửi ngay sau thao tác; cron hiện có lúc 08:00 UTC+7 xử lý nhắc hạn và thử lại thư lỗi, tối đa 5 lần tự động. Với hàng đợi lớn, cron xử lý theo lô 5 thư; admin cũng có thể chủ động thử lại từ Nhật ký booking. Trạng thái “Máy chủ email đã nhận” không đảm bảo thư đã tới inbox. Lần gửi có kết quả không rõ cần kiểm tra log SMTP trước khi gửi lại để tránh thư trùng.

Local không gửi email thật. Yêu cầu OTP được giữ trong bộ nhớ và có thể xem qua `/api/admin/email-inbox` **chỉ khi local mode và đã đăng nhập admin**. Không có mã OTP cố định; endpoint không tồn tại trên production. Đăng nhập khách dùng cookie ứng dụng riêng, không thay phiên quản trị.

### Kiểm tra v5

Chạy `pnpm test`, `pnpm check`, `pnpm build`. Với server local trong namespace kiểm thử riêng, đặt `MELODY_VERIFY_URL`, `MELODY_ADMIN_EMAIL`, `MELODY_DEV_PASSWORD` khớp server rồi chạy `pnpm test:client-upgrade`. Script kiểm tra browser → API → PostgreSQL → UI, đăng nhập hai cách, nhiều booking, quyền tệp/bình chọn/bản mẫu, phê duyệt tiền, desktop/laptop thấp/mobile/zoom chữ/bàn phím và accessibility. Ảnh và báo cáo nằm trong `artifacts/client-upgrade/`. Chạy tuần tự với các script portal/journey/operations có ghi dữ liệu. Cần smoke test OTP và SMTP thật sau khi cấu hình production; kiểm tra local không chứng minh khả năng gửi tới inbox thực.

## Chạy local

Yêu cầu Node 22.12+ và pnpm theo `package.json`. Nếu chưa có pnpm, thay lệnh `pnpm` bằng `npx --yes pnpm@11.29.0`.

```powershell
pnpm install --frozen-lockfile
Copy-Item .env.example .env.local
```

Để thử đầy đủ mà chưa cần Supabase, sửa `.env.local`:

```dotenv
MELODY_LOCAL_DEV=true
MELODY_ADMIN_EMAIL=email-ban-chon@example.com
MELODY_DEV_PASSWORD=mat-khau-local-ban-tu-dat
```

```powershell
pnpm dev --host 127.0.0.1
```

Mở URL server in ra; đăng nhập `/admin/` bằng email/mật khẩu đã đặt. Local dùng PGlite (PostgreSQL) và cùng SQL nghiệp vụ với production. Dữ liệu/ảnh nằm trong `.melody-local/`, được bỏ qua trong Git; không dùng dữ liệu Supabase. Không mở server ra mạng khi bật local mode. `MELODY_LOCAL_DEV` chỉ có hiệu lực trong development, bị vô hiệu hóa khi build production.

pnpm dùng `nodeLinker: hoisted` để Vercel adapter đóng gói trên Windows không cần quyền tạo symlink.

## Kết nối production

1. Tạo project Supabase riêng. Chạy migration trong `supabase/migrations/` theo thứ tự `001` → `002` → `003` → `004` → `005` bằng Supabase CLI hoặc SQL Editor. `002` tạo bucket; `003` thêm phiên bản bản nháp/lựa chọn, bản duyệt, điểm ghi chú và tìm kiếm không dấu; `004` giữ đường dẫn bộ ảnh đã xuất bản; `005` thêm hành trình UI/UX v3. Nếu đã chạy migration cũ, chỉ áp dụng migration mới. Không reset database hoặc chạy lại migration cũ.
2. Tạo tài khoản admin bằng email/mật khẩu và đặt `MELODY_ADMIN_EMAIL` trùng email đó. Khôi phục mật khẩu qua Supabase Auth; website không có đăng ký quản trị. Nếu bật đăng nhập email cho khách theo hướng dẫn bên dưới, cho phép tạo user bằng email OTP; tài khoản mới chỉ có quyền client và phải liên kết booking bằng đủ hai mã.
3. Đặt biến server trên Vercel: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `MELODY_ADMIN_EMAIL`, `CRON_SECRET` ngẫu nhiên. Không dùng tiền tố `PUBLIC_`, không đưa khóa vào Git. Đặt `MELODY_LOCAL_DEV=false`; không khai báo mật khẩu local trên production.
4. Build bằng `pnpm build`, framework Astro; giữ adapter và `vercel.json`. Dùng Supabase riêng cho preview có ghi dữ liệu. Build production luôn bỏ qua local mode.
5. Admin → Nội dung website → kiểm tra bản nháp nhập từ nội dung cũ → lưu/xuất bản lần đầu. Điền liên hệ, tài khoản nhận tiền và QR thật, rồi chạy thử một booking.
6. Khi có domain, đặt HTTPS origin trong `src/content/site.ts` để kích hoạt canonical/sitemap. URL Vercel vẫn dùng được để kiểm tra portal trước khi chốt domain.

Nếu thiếu cấu hình, promotion vẫn dùng nội dung cũ; form thông báo chưa cấu hình và khách còn các kênh liên hệ trực tiếp. Portal không báo lưu thành công khi chưa có backend.

`vercel.json` gọi `/api/internal/reminders` lúc 01:00 UTC mỗi ngày (08:00 Việt Nam), bảo vệ bằng `CRON_SECRET`. Dashboard/client cũng cập nhật nhắc việc khi tải dữ liệu. Không gửi thông báo ra mạng xã hội/email.

## Quy trình sử dụng

1. Tiếp nhận yêu cầu hoặc tạo booking từ khách nhắn trực tiếp. Có thể gắn vào hồ sơ khách cũ. Chọn mức cọc: FES 50%, Studio/Outdoor 25% hoặc 60% theo thỏa thuận.
2. Kiểm tra báo giá, số ảnh solo/couple, khoản ngoài gói và quy định. Mã truy cập chỉ hiện lúc tạo/cấp lại; gửi riêng cho khách. Server lưu mã dạng băm. Đổi mã thu hồi các phiên portal cũ.
3. Chốt giờ bắt đầu/kết thúc theo giờ Việt Nam. Xác nhận khoản thu sau khi đối soát ngân hàng. Chuyển Đã xác nhận khi đủ cọc; hệ thống chặn trùng lịch/khung bận. Chờ cọc chưa giữ slot.
4. Sau chụp, chuyển Đã chụp, upload preview theo lô. Browser/server thu nhỏ WebP, loại metadata, giữ tên file để làm hậu kỳ. Phân loại solo/couple, sắp xếp, công bố album. Chọn lại các file báo lỗi để thử upload lại.
5. Khách chọn ảnh, mở ảnh để ghi chú, so sánh hai frame nếu cần. Lựa chọn tự lưu sau 800 ms ngừng thao tác. Khách xem lại số ảnh, phí dự kiến và ghi chú trước khi chốt. Admin sao chép danh sách cho hậu kỳ hoặc mở lại theo trao đổi. Ảnh thêm chỉ tính khi admin xác nhận đã thỏa thuận.
6. Đặt hạn hậu kỳ, chuyển Đang hậu kỳ. Trong Bàn giao & chỉnh sửa, upload bản retouch nhẹ cho từng frame đã chọn; mỗi upload tạo một phiên bản riêng. Nhập link Drive đã kiểm tra quyền; chuyển Đã bàn giao để khách xem bản duyệt và nhận link. Ảnh chất lượng cao vẫn bàn giao qua Drive, không có bước bắt buộc khách duyệt trước khi nhận link. Thu hồi mã portal không thu hồi một link Drive đã chia sẻ.
7. Sau bàn giao, khách đặt điểm ghi chú lên bản duyệt hoặc mô tả bằng tên file khi chưa có bản duyệt. Gom điều chỉnh thành từng đợt, tối đa 02 đợt theo quy định. Điểm gắn với đúng phiên bản ảnh. Admin xử lý yêu cầu mở trước khi hoàn tất.

Đổi lịch đã xác nhận qua mục Đổi/hủy lịch để lưu lịch sử. Ngoại lệ cho giới hạn 03 ngày/tối đa 01 lần cần lý do rõ ràng từ admin. Hủy không tự hoàn tiền. Khoản hoàn không vượt khoản thực thu còn lại.

## Nội dung và giới hạn vận hành

- Promotion có form Gói chụp → Ý tưởng → Liên hệ, hỗ trợ “cần tư vấn”. CMS → Portfolio tạo câu chuyện từ ảnh đã upload, sắp xếp ảnh, chọn feedback và gói gợi ý. Trang `/work/[slug]/` chuyển concept sang form; đường dẫn giữ nguyên sau lần xuất bản đầu. Chưa có nội dung thật thì giữ trống.
- Client mobile có Tổng quan / Ảnh / Trao đổi / Thêm. Checklist, thanh toán, bàn giao và cập nhật ở Thêm. Link `?tab=photos`/`?tab=delivery` mở đúng mục; hỗ trợ Back/Forward.
- Admin có việc quá hạn/hôm nay/sắp tới, bộ lọc từ thẻ thống kê, danh sách/bảng tiến độ và khung chi tiết giữ ngữ cảnh danh sách. Chuyển tiến độ trong booking vẫn kiểm tra cọc, lịch và các điều kiện cũ. Mobile mở lịch ở chế độ danh sách. Ctrl/⌘ K tìm từ hai ký tự, tối đa 20 kết quả.
- Mẫu nhắc cọc/chọn ảnh/bàn giao/cập nhật có ô chỉnh trước khi sao chép; không tự gửi ra kênh ngoài.
- CMS tự lưu chữ đang viết dở; xuất bản kiểm tra đầy đủ và kiểm tra đúng phiên bản. Preview có Desktop/Tablet/Mobile. `/admin/preview/` cần đăng nhập, không cache/index, chỉ cho nhúng cùng origin và chặn gửi form/điều hướng ra ngoài preview.
- Hai tab cùng sửa sẽ yêu cầu đối chiếu bản máy chủ và bản trên thiết bị. Không tự ghi đè nội dung khác nhau; nếu máy chủ đã có đúng nội dung nhưng mất phản hồi lưu, hệ thống nhận lại phiên bản đã lưu. Chốt ảnh kiểm tra phiên bản trong giao dịch SQL.
- Ghi chú/lựa chọn chưa đồng bộ được khôi phục bằng IndexedDB trên thiết bị, hết hạn sau 07 ngày từ lần sửa. Không lưu mật khẩu, mã truy cập hoặc file ảnh. Xóa bản khôi phục khi đăng xuất, đổi booking hoặc nhận phản hồi phiên bị thu hồi. Nếu trình duyệt chặn lưu trên thiết bị, giao diện thông báo; đợi “Đã lưu” trước khi đóng trang.
- Local có lịch sử migration, nâng cấp dữ liệu hiện có khi khởi động, không xóa namespace cũ. Sau khi cập nhật mã nguồn, khởi động lại dev server để áp dụng migration mới.

- Bản nháp chỉ admin xem được. Promotion và `/guide/` đọc cùng bản đã xuất bản; booking cũ giữ bản giá/điều khoản đã chốt.
- Giá số/quyền lợi trong CMS là nguồn cho booking mới và giá hiển thị; số tiền phát sinh trong booking cần thỏa thuận riêng.
- Mục Thanh toán hỗ trợ các khoản ngoài gói sau khi hai bên thống nhất. Hủy một khoản giữ lại lịch sử và lý do, không sửa báo giá cơ sở; hoàn tiền vẫn là giao dịch riêng.
- Logic hiện giữ chính sách cũ: chọn ảnh 03 ngày, tối đa 02 revision, đổi lịch trước 03 ngày/tối đa 01 lần, nhắc sao lưu sau 25 ngày bàn giao. Đổi các mốc nghiệp vụ trong tương lai cần đồng bộ SQL, kiểm thử và nội dung; sửa văn bản không tự đổi logic.
- Upload riêng ảnh promotion có quyền sử dụng/credit. Hệ thống không tự đưa album riêng của khách vào portfolio. Chưa có ảnh/feedback thật thì giữ trống.
- Không tự xóa preview hoặc file Drive. Theo dõi dung lượng Supabase trước khi vận hành lâu dài. Gỡ ảnh khỏi album bỏ bản ghi/quyền truy cập qua portal; file không còn dùng có thể được dọn trong Supabase sau khi kiểm tra.
- Báo cáo tính tiền thu/hoàn trong kỳ; khoản còn phải thu là dư nợ hiện tại của booking đang hoạt động. Tỷ lệ chuyển đổi là yêu cầu đã tạo booking, không phải khách đã đến chụp. CSV theo bộ lọc ngày Việt Nam.
- Khách dùng một mã truy cập chung cho mỗi booking; không có tài khoản tự đăng ký hoặc trang gộp mọi booking của khách. Không có tích hợp Drive OAuth, đối soát ngân hàng, email hay nhắn tin tự động.

## Kiểm tra

```powershell
pnpm check
pnpm test
pnpm build
```

Với server local đang bật, đặt `MELODY_ADMIN_EMAIL`/`MELODY_DEV_PASSWORD` trong terminal kiểm thử khớp server:

```powershell
pnpm test:portal
pnpm test:portal-ui
pnpm test:experience
pnpm test:journey
```

Script portal từ chối server không có header local-development. Chúng tạo dữ liệu thử trong `.melody-local/`. `test:experience` kiểm tra nhiều tab, mất mạng/khôi phục, phiên bản ảnh/điểm ghi chú, bảng tiến độ, preview, dự án và wizard ở 320/390/768/1440 px; khôi phục nội dung công khai trong `finally`. Không chạy song song các bài có sửa dữ liệu/nội dung. Unit test dùng PostgreSQL bộ nhớ riêng để kiểm tra nâng cấp dữ liệu cũ, nghiệp vụ và quyền SQL.

Đặt `MELODY_LOCAL_NAMESPACE=verification` khi khởi động server kiểm thử để tách dữ liệu test khỏi dữ liệu local của bạn. Mặc định là `v1`; mỗi namespace có database và thư mục ảnh riêng trong `.melody-local/`.

Các script website cũ dùng `MELODY_VERIFY_URL`/`MELODY_PREVIEW_URL`. Sau build, `pnpm preview` phục vụ handler Vercel và static asset ở cổng 4322; production preview luôn vô hiệu hóa local mode. Có thể dùng thêm `vercel dev`/preview deployment để kiểm tra hạ tầng hosting. Trước phát hành, kiểm tra kết nối Supabase thật, quyền bucket, tài khoản admin, link Drive và các luồng quyền truy cập chéo booking.

## Hành trình UI/UX v3

Áp dụng migration `202611280005_journey.sql` sau 001–004 trên Supabase. Local tự áp dụng khi khởi động lại; không cần xóa database hiện có.

- Khách lưu tối đa 8 ảnh công khai vào **Ý tưởng của bạn**, kèm ghi chú. Bản nháp giữ 7 ngày trên thiết bị; server kiểm tra lại ảnh còn công khai khi nhận yêu cầu. Khi tạo booking từ yêu cầu, bảng ý tưởng được chuyển nguyên vẹn vào booking.
- CMS → Portfolio chọn tối đa 6 bộ ảnh chủ lực, thứ tự kể chuyện, cặp trước/sau và tối đa 12 ảnh công khai cho demo. Ảnh đã nằm trong project được loại khỏi mục ảnh lẻ. `/demo/` dùng dữ liệu minh họa, không tạo booking hay ghi thanh toán; chưa có ảnh thì dùng khung đồ họa có nhãn minh họa.
- **Yêu thích** và **Retouch** là hai danh sách độc lập, đều hỗ trợ tự lưu, đối chiếu phiên bản và khôi phục khi mất kết nối. Chọn retouch trực tiếp được phép; yêu thích không phát sinh phí. Chốt ảnh khóa cả hai danh sách; Melody có thể mở lại theo luồng hiện có.
- Booking đã xác nhận hiện thẻ ngày chụp từ 24 giờ trước đến 4 giờ sau buổi hẹn, có bản đồ, lịch `.ics` và lời dặn riêng. Đổi lịch cần tải lại sự kiện để cập nhật; checklist chung và riêng nằm trong Chuẩn bị.
- Admin → booking → **Retouch desk** quản lý trạng thái/ghi chú nội bộ từng frame. Thao tác này không đổi tiến độ booking hoặc khoản thu. Upload lô tối đa 50 file, chạy 2 file đồng thời; đối chiếu chính xác tên file không phân biệt hoa/thường và phần mở rộng. File chưa khớp hoặc trùng frame cần xử lý trước. Thử lại file lỗi trong cùng hàng chờ không tạo trùng phiên bản; đóng trang sẽ bỏ hàng chờ chưa xong.
- Bàn giao có bìa/tên/lời nhắn, so sánh phiên bản và changelog. Điểm ghi chú gắn đúng bản duyệt; các bản đã bàn giao vẫn xem được khi booking quay lại hậu kỳ. Drive chất lượng cao vẫn dùng luồng cũ.
- Góp ý sau chụp là riêng tư. Quyền giới thiệu ảnh áp dụng **từng bản retouch**, mặc định không cho phép; khách chọn credit, owner duyệt rồi chủ động đưa bản đó vào thư viện promotion. Sau đó vẫn cần thêm vào bản nháp và xuất bản. Không tự công khai album riêng.
- Khách rút đồng ý: ảnh đang công khai chờ owner gỡ thủ công khỏi bản nội dung đã xuất bản rồi xác nhận. Hệ thống chặn xuất bản có ảnh đang chờ gỡ/đã rút quyền. Quyền không tự chuyển sang phiên bản mới; credit thay đổi cần duyệt lại.
- **Hộp cần phản hồi** gom yêu cầu mới, hội thoại, báo chuyển khoản, đổi lịch, revision, quyền ảnh và góp ý. Đọc thông báo không đóng công việc. Đối soát cần liên kết giao dịch thực đã kiểm tra hoặc ghi lý do chưa thấy giao dịch; trả lời ngoài portal cần ghi nhận trong booking.
- CMS lưu điểm khôi phục tối đa mỗi 5 phút khi nội dung thay đổi và trước mỗi lần xuất bản/khôi phục. Giữ 50 điểm/90 ngày. Khôi phục tạo bản nháp mới, giữ slug đã cố định, không tự xuất bản. Preview trang chủ/project/lịch sử cần đăng nhập và chỉ nhúng cùng origin.

`test:journey` kiểm tra các luồng v3 bằng ảnh tổng hợp ở 320/390/768/1440 px, có kiểm tra WCAG AA tự động. Chạy tuần tự với các script có sửa CMS; script luôn khôi phục nội dung ban đầu trong `finally`. Dữ liệu thử chỉ tạo trong namespace local kiểm thử.

## Studio operations v4

Áp dụng `202611300006_studio_operations.sql`, sau đó `202611300007_studio_attribution.sql` sau các migration 001–005. Local tự áp dụng khi khởi động lại; giữ nguyên database hiện tại. Các migration không tự tăng phí các danh sách ảnh đã chốt từ trước.

- **Hồ sơ công việc** là grid các booking, có bộ lọc chọn ảnh/vượt gói/sẵn sàng hậu kỳ. Bấm thẻ mở cửa sổ preview; URL giữ booking và tab đang xem. Đóng trả về vị trí trong grid. Đường dẫn booking đầy đủ vẫn hoạt động.
- Khách thấy tổng tiền và phí ảnh thêm trước nút chốt. Chốt ảnh và ghi nhận phí diễn ra trong cùng giao dịch, dùng đơn giá/định mức đã lưu trong báo giá. Mở lại chỉ đổi hóa đơn khi chốt lại; số tiền đã trả được giữ nguyên. Khoản dư cần đối soát/hoàn thủ công. Admin vẫn có thao tác xác nhận phí cho danh sách cũ chưa tính phí.
- **Thu nhập & chi phí** dùng giao dịch thực đã xác nhận. Thu nhập ròng = tiền nhận − hoàn tiền − chi phí đã thanh toán. Chi phí chung không tự phân bổ vào booking. Sửa/hủy có lịch sử; chi phí không được gửi xuống portal khách.
- **Campaign** lưu nháp và xuất bản riêng, có lịch UTC+7, số suất, giảm tiền/phần trăm và ảnh tặng. Giá sau giảm còn ít nhất 1 VNĐ. Chọn campaign khi tạo booking; inquiry chưa giữ suất, hủy booking trả suất. Mỗi booking có một ưu đãi được lưu cùng báo giá. Campaign được chọn làm banner tự xuất hiện theo thời gian/số suất; banner website cũ làm dự phòng.
- **Bài Facebook** theo dõi tối đa 5 bài hoạt động. Dán link, nhập số liệu và thumbnail tùy chọn; lưu trữ giữ lịch sử. Chưa nhập số liệu hiển thị “—”. Gắn bài nguồn vào yêu cầu hoặc booking; chuyển yêu cầu thành booking giữ nguồn. Chat Facebook mở Meta Business Suite; app không kết nối Graph API hoặc tự lấy số liệu.
- **Website** có checklist trên bản nháp đã lưu, dẫn tới mục cần sửa. Lỗi cấu trúc/quyền ảnh chặn xuất bản; cảnh báo nội dung cần xác nhận. Máy chủ kiểm tra lại phiên bản được xuất bản.
- Preset workspace lưu trên trình duyệt: panel, thứ tự, trạng thái thu gọn, bộ lọc và kiểu xem hồ sơ. Có thể lưu tối đa 20 preset có tên, cùng ảnh nền/độ mờ kính hiện có.
- **Trợ lý vận hành** tạo tin hệ thống và thông báo trong portal: cọc sau 24 giờ chờ, chọn ảnh trước/sau hạn 24 giờ, chụp trong 24 giờ, bàn giao và sao lưu sau 25 ngày. Mỗi điều kiện nhắc một lần và tối đa một tin/booking/ngày; tạm dừng toàn cục hoặc theo booking trong Cài đặt. Cron 08:00 UTC+7 và việc tải portal cùng dùng khóa chống trùng. Đánh dấu hoàn tất/hủy dừng nhắc. Không gửi email, push hay tin Facebook.

Kiểm tra trên namespace local riêng với `pnpm test:operations` (URL mặc định `http://127.0.0.1:4350`), `pnpm test:workspace`, `pnpm test` và `pnpm check`. Đặt `MELODY_VERIFY_URL`, `MELODY_ADMIN_EMAIL`, `MELODY_DEV_PASSWORD` khớp server; không chạy song song các script ghi dữ liệu. Ảnh kiểm tra và báo cáo ở `artifacts/operations/`. Integration test PostgreSQL trong `operations.integration.test.ts` kiểm tra migration, quyền truy cập, tranh suất cuối, ảnh vượt gói, chi phí, nguồn Facebook và nhắc tự động.
