// The four marks to remember from the session rules: shown in the rules panel and, in the home
// story, as the four clicks of the mode dial (chapter 04, "Set the dials").
export const ruleMarks = [
  {
    label: 'Đổi lịch',
    value: '03 ngày',
    unit: 'báo trước ít nhất',
    note: 'Hỗ trợ đổi tối đa 01 lần',
    href: '#rule-booking',
  },
  {
    label: 'Chỉnh sửa',
    value: '02 lần',
    unit: 'tối đa',
    note: 'Trong phạm vi đã thống nhất',
    href: '#rule-retouch',
  },
  {
    label: 'Chọn ảnh retouch',
    value: '03 ngày',
    unit: 'sau khi nhận JPG',
    note: 'Gửi danh sách ảnh bạn thích',
    href: '#rule-delivery',
  },
  {
    label: 'Lưu trữ trên Drive',
    value: '01 tháng',
    unit: 'từ ngày gửi link',
    note: 'Nhớ tải về và sao lưu',
    href: '#rule-delivery',
  },
] as const;
