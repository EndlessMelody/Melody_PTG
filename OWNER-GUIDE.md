# Cập nhật website Melody

## Google Drive, điều hướng và tiếng Anh

Header là thanh chữ nhật ở đầu trang, có đường phân cách nhẹ và các nút bo góc vừa phải; thanh này cuộn đi cùng nội dung. Từ 1024px, sáu mục điều hướng luôn hiện; màn hình vừa dùng icon có nhãn hỗ trợ. Khi header rời màn hình, island dạng pill rộng ban đầu xuất hiện, giữ logo, điều hướng, VI / EN và nút gửi yêu cầu. Không còn island nhỏ bổ sung; pill và header chữ nhật là hai bề mặt riêng, không tự biến đổi thành nhau.

Tạo thư mục Drive với cấu trúc chính xác:

```text
Melody's Visual Works/
├── Sample/
│   ├── outdoor/
│   ├── studio/
│   └── fes/
└── promotion/
```

1. Chia sẻ thư mục gốc ở chế độ **Anyone with the link → Viewer**; các thư mục con và ảnh phải đọc được bằng liên kết. Chỉ đặt ảnh dự định công khai trong cây thư mục này.
2. Trong Google Cloud, bật **Google Drive API**, tạo API key và giới hạn key cho API đó. Đặt `MELODY_DRIVE_API_KEY` và `MELODY_DRIVE_ROOT_ID` trên máy chủ. Folder ID là phần sau `/folders/` trong link Drive. Nếu link có `resourcekey=`, đặt thêm `MELODY_DRIVE_ROOT_RESOURCE_KEY`. Không đưa key vào mã frontend hoặc Git.
3. Đặt ảnh JPG, PNG, WebP hoặc AVIF trực tiếp trong ba thư mục Sample. Website phân loại theo thư mục và sắp xếp tự nhiên theo tên; có thể dùng tiền tố `01-`, `02-`. Không quét thư mục lồng, video hoặc tài liệu. Mỗi ảnh cần nhỏ hơn 20 MB và không quá 40 megapixel.
4. Ảnh Sample tự xuất hiện sau tối đa khoảng 5 phút khi website được truy cập lại. Đổi tên không làm mất ID đã lưu trong ý tưởng. Chuyển thư mục đổi thể loại; gỡ ảnh sẽ làm ảnh đó không còn chọn được sau khi cache hết hạn.
5. Vào **Admin → Nội dung website → Google Drive** để xem trạng thái, làm mới và sửa tên, mô tả, credit cho ảnh Sample. Những mô tả này cần lưu và xuất bản như nội dung khác.
6. Đặt ảnh dùng cho trang giới thiệu trong `promotion`. Mỗi ô upload trong admin có mục **Google Drive → Chọn từ promotion**. Chọn ảnh cho hero, chân dung, thiết bị, bộ ảnh hoặc trước/sau, xem nháp rồi xuất bản. Thêm ảnh vào Drive chưa tự đổi vị trí promotion.
7. **Ảnh website bằng kéo-thả (Studio → Nội dung website → Ảnh website).** Mỗi vị trí ảnh trên trang giới thiệu là một ô: kéo ảnh vào ô (hoặc bấm **Chọn ảnh**), bấm/kéo để đặt **điểm nét** (website luôn giữ điểm này trong khung ở mọi màn hình), rồi **Lưu lên Drive**. Studio tải ảnh thẳng lên thư mục `Melody Website` với đúng tên vị trí, website đổi ngay. Ảnh cũ của vị trí đó được chuyển vào `promotion/_cu/`, không bị xoá. Tab **Ảnh mẫu** nhận nhiều ảnh một lần cho `Sample/fes|studio|outdoor`, tự đánh số `01-…`.
   - Tên vị trí: `hero`, `card-cosplay`, `card-portrait`, `card-outdoor`, `about-portrait`, `behind-1…12`, `gear-1…12` (món thiết bị thứ N), `setup-1…6` (setup thứ N), `demo-1…12`.
   - Ở khung preview, bật **Hiện nhãn ảnh** để thấy tên vị trí trên từng ảnh; bấm nhãn để mở đúng ô.
   - Vẫn có thể tự thả file đúng tên vào `promotion/` trên Drive (đuôi `.jpg`, `.png`, `.webp`, `.avif`, không phân biệt hoa thường); file đó hiện sau khoảng 5 phút, nhưng Studio không đổi điểm nét hay gỡ được file thả tay. Ảnh theo tên được ưu tiên hơn ảnh chọn trong admin.

Ảnh được đọc từ Drive qua máy chủ của website, tối ưu thành WebP và cache ngắn; không sao chép lâu dài sang Supabase. Google Drive vẫn là nguồn ảnh. Khi chưa cấu hình Drive, thư viện hiện tại vẫn hoạt động. Khi đã cấu hình, Sample dùng ảnh Drive; các trang câu chuyện đã biên tập vẫn giữ nguyên. Nếu Drive lỗi hoặc bị giới hạn, website hiện trạng thái phù hợp và các kênh liên hệ vẫn sử dụng được.

Nút **VI / EN** chuyển giữa URL hiện tại và `/en/…`, giữ lựa chọn gói, ý tưởng đã lưu và yêu cầu đang soạn. Bản nháp form được giữ trong phiên trình duyệt tối đa 24 giờ; ý tưởng vẫn dùng thời hạn 7 ngày như trước. Bảng giá luôn tính bằng VND.

Vào tab **English** để tìm và chỉnh bản dịch. Mục thiếu bản dịch được báo riêng; có thể mở bản nháp tiếng Anh đã lưu. Bản dịch dùng cùng lịch sử nháp/xuất bản. Nếu sửa câu tiếng Việt, thêm bản dịch cho câu mới; khi chưa dịch, trang tiếng Anh hiển thị câu tiếng Việt đó. Admin và portal thật vẫn dùng tiếng Việt. Không cần migration database mới vì dữ liệu được lưu trong nội dung JSON hiện có.

Website có trang giới thiệu `/`, bản đọc/in `/guide/`, khu vực khách `/client/` và quản trị `/admin/`. Hướng dẫn hệ thống mới: [PORTAL-SETUP.md](PORTAL-SETUP.md).

Khi đã kết nối Supabase, sửa nội dung ở **Admin → Nội dung website**, lưu nháp, xem trước rồi xuất bản. Trang chủ và bản in đọc cùng phiên bản công khai. Các file nội dung bên dưới là dữ liệu khởi tạo/dự phòng; sửa file không ghi đè nội dung đã xuất bản trong database.

## Behind the lens và thư viện ảnh mẫu

### Các component promotion mới

- **Hero chọn concept:** trong tab **Giới thiệu**, chọn tối đa 5 bộ ảnh trong **Concept trên hero**, rồi dùng “Đưa concept lên trước” để sắp xếp. Khi chưa chọn, hero dùng các bộ nổi bật; khi chưa có bộ ảnh, dùng ảnh hero riêng như trước. Hero đổi ảnh bằng thumbnail và không tự chạy.
- **Card và trình xem ảnh:** ảnh thứ hai khác ảnh bìa trong bộ sẽ dùng làm ảnh hover. Trình xem có filmstrip, vuốt ngang trên mobile, thông tin ảnh, lưu ý tưởng và mở yêu cầu từ mood đang xem.
- **Bảng ý tưởng:** hiển thị thumbnail ảnh đã lưu; khách có thể đổi thứ tự, ghi chú hoặc chọn nhanh ánh sáng/màu/cách pose. Trên desktop mở bảng cạnh bên; mobile mở từ phía dưới.
- **Chọn gói và gửi yêu cầu:** bảng giá có bộ chọn không gian + số người, lấy giá/số ảnh từ catalog hiện tại. Nút gửi yêu cầu mở drawer dùng cùng form ba bước; trên trang chủ, đóng drawer sẽ trả form về phần liên hệ. Trên một trang, dữ liệu được giữ khi đóng/mở. Khi chuyển sang trang khác, ảnh trong bảng ý tưởng vẫn được giữ trên thiết bị; các trường form không tự lưu liên trang.
- **Câu chuyện hậu kỳ:** trang chủ tự giới thiệu một bộ nổi bật có cặp trước/sau; ưu tiên bộ được đánh dấu nổi bật và chỉ hiển thị feedback thuộc chính bộ đó. Chưa có cặp ảnh thì phần này được ẩn.
- **Setup tương tác:** trong **Về Melody & thiết bị → Setup thiết bị tương tác**, thêm ảnh setup, mô tả, chọn tối đa 8 thiết bị rồi đặt điểm bằng thanh ngang/dọc. Chọn các bộ ảnh thành phẩm để nối tới kết quả. Tối đa 6 setup; dữ liệu dùng chung lưu nháp/preview/xuất bản. Gỡ thiết bị sẽ gỡ các điểm liên quan trong bản nháp.
- Các trang công khai có chuyển cảnh bằng tính năng trình duyệt khi được hỗ trợ. Chế độ giảm chuyển động giữ việc điều hướng và tương tác bình thường.

- `/about/` giới thiệu Melody, cách chụp, thiết bị và hậu trường. Trong **Nội dung website → Về Melody & thiết bị**, sửa lời giới thiệu chung, câu chuyện, cách chụp và upload chân dung. Lời giới thiệu và chân dung được dùng chung với section trên trang chủ.
- Thêm thiết bị theo Máy ảnh / Ống kính / Ánh sáng / Phụ kiện, điền tên và cách sử dụng, upload ảnh rồi sắp xếp. Thiết bị chưa có ảnh vẫn hiển thị phần giới thiệu. Khi gỡ thiết bị, liên kết của nó trong các bộ ảnh được bỏ cùng bản nháp.
- Thêm ảnh hậu trường với mô tả và lời kể; phần chưa có nội dung được ẩn. Chỉ upload hình thật đã được phép công khai.
- `/sample/` hiển thị toàn bộ bộ ảnh và ảnh lẻ từ **Portfolio / Ảnh mẫu**. Chọn gói FES / Studio / Outdoor và mood cho từng bộ để khách lọc đúng nội dung; chọn thêm thiết bị đã sử dụng để nối bộ ảnh với trang about. Ảnh trước hậu kỳ không tự xuất hiện trong thư viện ảnh lẻ.
- Trang chủ hiển thị tối đa 6 bộ nổi bật; trang sample hiển thị đầy đủ, ưu tiên bộ nổi bật trước rồi theo thứ tự đã sắp xếp. URL `/work/...` đã xuất bản vẫn giữ nguyên.
- Trong **Trang đang preview**, chọn trang chủ, Behind the lens, Portfolio hoặc từng bộ ảnh; đổi Desktop / Tablet / Mobile để xem. Lịch sử nội dung cũng hỗ trợ preview hai trang mới. Chỉ khi bấm **Lưu & xuất bản**, nội dung mới xuất hiện công khai; cả hai trang dùng chung lần xuất bản với trang chủ.
- Phiên bản này không cần migration mới ngoài các migration portal `001`–`005` đã có. Snapshot cũ tự nhận giá trị mặc định cho phần about và thiết bị.

Kiểm thử luồng mới bằng `pnpm test:promotion` với server **local** riêng tại `MELODY_VERIFY_URL` (mặc định `http://127.0.0.1:4333/`), `MELODY_ADMIN_EMAIL` và `MELODY_DEV_PASSWORD`. Dùng `MELODY_LOCAL_DEV=true` và namespace thử nghiệm riêng; script tạo nội dung giả cục bộ và khôi phục nội dung ban đầu sau khi chạy. Ảnh kiểm tra và báo cáo ở `artifacts/promotion/`.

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

Trong **Studio Desk**, trang **Hôm nay** ưu tiên việc quá hạn, buổi chụp trong ngày và phản hồi
đang chờ anh. **Anh cần xử lý** tách riêng **Đang chờ khách**. Bốn thẻ số liệu mở bộ lọc tương ứng.
Thông báo chuyển khoản chỉ là yêu cầu đối soát; mở thông báo không ghi nhận thanh toán.

Booking mở trong vùng làm việc chính, gồm Tổng quan, Chuẩn bị, Ảnh & hậu kỳ, Thu chi,
Trao đổi và Nhật ký. Thanh tiến độ chỉ chuyển mục xem; đổi trạng thái tại **Cập nhật tiến độ**.
Nút **Về danh sách booking** khôi phục bộ lọc và vị trí trước đó. Form nhập tay cần bấm Lưu;
khi rời mục chưa lưu, chọn Hủy trong hộp xác nhận để giữ nội dung. Chọn ảnh vẫn tự lưu.
Tìm nhanh bằng Ctrl/⌘ K; điện thoại có nút mở menu, tablet dùng thanh biểu tượng.

**Hồ sơ công việc** gom từng booking thành thẻ: đã chọn/chốt bao nhiêu ảnh, vượt gói, hạn xử lý và khoản còn thu. Bấm thẻ để xem ảnh đã chọn, lưu ý, chat portal và lịch sử xác nhận. **Sẵn sàng hậu kỳ** gom khách đã chốt ảnh. **Mở hồ sơ đầy đủ** tiếp tục các thao tác booking/hậu kỳ như trước.

Khách chốt ảnh sẽ xác nhận cả tổng tiền; ảnh vượt gói tự cập nhật hóa đơn theo đơn giá đã chốt. Thả tim và bản chọn tạm chưa tăng tiền. Khi mở lại, hóa đơn giữ nguyên tới lần chốt tiếp theo. Nếu khách đã trả dư, anh đối soát và ghi nhận khoản hoàn trong Thanh toán.

**Thu nhập & chi phí** có biểu đồ và chi phí theo booking/chi phí chung. **Promotion → Campaign** tạo nháp, lịch chạy, giảm giá/tặng ảnh và giới hạn suất; chọn campaign khi tạo booking để giữ nguyên ưu đãi cho khách. **Bài Facebook** lưu tối đa 5 link đang theo dõi cùng các mốc số liệu anh nhập; lưu trữ bài để thay bài khác. Gắn nguồn Facebook vào yêu cầu/booking để theo dõi bài mang khách về.

Nút bảng màu mở ảnh nền, độ mờ kính và preset làm việc. Trong **Cài đặt & nhật ký**, trợ lý nhắc khách tự động qua portal và cho phép tạm dừng toàn cục/từng booking. Facebook tiếp tục trả lời trong Meta Business Suite qua nút mở inbox.

Chạy `pnpm test`, `pnpm build`. Với dev server đang chạy, chạy `pnpm test:e2e`.
Mở production preview ở cổng 4322 rồi chạy `pnpm test:production` và `pnpm test:accessibility`.
Khi đã có domain, đặt `MELODY_PUBLIC_ORIGIN` theo domain đã cấu hình cho kiểm tra production.

Kiểm tra thêm trên điện thoại thật: mở menu, chọn gói, đọc quy định dài, sao chép tin nhắn, xem ảnh
và bật giảm chuyển động. Mở `/guide/`, chọn **In / Lưu PDF** và xem preview. Kiểm tra lại mốc giá,
cọc, chỉnh sửa và bàn giao trước khi công bố thay đổi. Báo cáo tự động nằm trong `artifacts/visual/`.
