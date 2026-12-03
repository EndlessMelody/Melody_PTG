export const env = (name: string): string =>
  process.env[name] || (import.meta.env as Record<string, string>)[name] || '';
export const localEnabled = () => import.meta.env.DEV && env('MELODY_LOCAL_DEV') === 'true';
export const configured = () =>
  localEnabled() ||
  !!(
    env('SUPABASE_URL') &&
    env('SUPABASE_SERVICE_ROLE_KEY') &&
    env('SUPABASE_PUBLISHABLE_KEY') &&
    env('MELODY_ADMIN_EMAIL')
  );
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string,
  ) {
    super(message || code);
  }
}
export const errorMessages: Record<string, string> = {
  SAMPLE_REQUIRED:
    'Bản mẫu retouch chưa được khách duyệt. Hãy hoàn tất duyệt mẫu trước khi bàn giao.',
  OWNER_REQUIRED:
    'Booking đã liên kết với tài khoản khác. Hãy nhờ Melody kiểm tra và chuyển quyền.',
  POST_LIMIT:
    'Đã có 5 bài đang theo dõi. Hãy lưu trữ một bài trước khi thêm hoặc khôi phục bài khác.',
  CAMPAIGN_CAPACITY: 'Campaign đã hết suất hoặc giới hạn mới nhỏ hơn số suất đã sử dụng.',
  CAMPAIGN_UNAVAILABLE: 'Campaign chưa chạy, đã kết thúc, tạm dừng hoặc không áp dụng cho gói này.',
  INVALID_INPUT: 'Dữ liệu chưa phù hợp. Giá gói sau giảm phải còn ít nhất 1 VNĐ.',
  CONSENT_REQUIRED:
    'Ảnh này chưa được đồng ý giới thiệu hoặc quyền sử dụng đã thay đổi. Hãy gỡ ảnh khỏi nội dung trước khi xuất bản.',
  PUBLICATION_IN_USE:
    'Ảnh vẫn còn trên website. Hãy gỡ các vị trí đang dùng, xuất bản thay đổi rồi xác nhận đã gỡ.',
  UPLOAD_CONFLICT: 'Lần upload này đã dùng cho file khác. Hãy chọn lại file để tạo lần upload mới.',
  VERSION_CONFLICT: 'Bản trên máy chủ đã thay đổi. Hãy đối chiếu trước khi lưu tiếp.',
  SLUG_FROZEN: 'Đường dẫn của bộ ảnh đã xuất bản cần được giữ nguyên.',
  NOT_CONFIGURED:
    'Hệ thống đang được cấu hình. Bạn có thể liên hệ Melody qua mạng xã hội bên dưới.',
  UNAUTHORIZED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  LOGIN_FAILED: 'Thông tin đăng nhập không đúng hoặc tài khoản chưa được cấp quyền.',
  RATE_LIMIT: 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau ít phút.',
  NOT_FOUND: 'Không tìm thấy dữ liệu.',
  SCHEDULE_CONFLICT: 'Khoảng thời gian này trùng lịch đã giữ hoặc thời gian bận.',
  DATES_REQUIRED: 'Hãy chốt giờ bắt đầu và kết thúc trước khi giữ lịch.',
  DEPOSIT_REQUIRED: 'Cần xác nhận đủ tiền cọc trước khi giữ lịch.',
  INVALID_TRANSITION: 'Thao tác chưa phù hợp với tiến độ hiện tại.',
  QUOTE_FROZEN: 'Báo giá đã chốt; hãy trao đổi khoản phát sinh riêng.',
  USE_CHANGE_REQUEST:
    'Hãy dùng yêu cầu đổi lịch để thay đổi lịch đã xác nhận và lưu lại thỏa thuận.',
  SELECTION_LOCKED: 'Danh sách ảnh đã khóa hoặc chưa đến bước chọn ảnh. Hãy nhờ Melody mở lại.',
  SELECTION_REQUIRED: 'Cần chọn và chốt ảnh trước.',
  ALBUM_REQUIRED: 'Hãy upload và công bố album preview trước.',
  INVALID_PHOTO: 'Danh sách có ảnh không thuộc booking này.',
  DELIVERY_REQUIRED: 'Cần link bàn giao và trạng thái đã bàn giao.',
  REFUND_EXCEEDS_PAID: 'Số tiền hoàn vượt khoản đã thu.',
  REVISION_OPEN: 'Hãy xử lý đợt chỉnh sửa đang mở trước.',
  REVISION_LIMIT: 'Đã đạt số đợt chỉnh sửa theo thỏa thuận. Hãy trao đổi thêm với Melody.',
  CHANGE_OPEN: 'Đã có yêu cầu đổi / hủy lịch đang chờ xử lý.',
  OVERRIDE_REASON_REQUIRED: 'Đổi lịch ngoài giới hạn cần ghi rõ lý do ngoại lệ (ít nhất 10 ký tự).',
  DRAFT_REQUIRED: 'Hãy lưu bản nháp trước khi xuất bản.',
  DUPLICATE: 'Dữ liệu này đã tồn tại. Hãy tải lại hoặc kiểm tra tên file.',
};
