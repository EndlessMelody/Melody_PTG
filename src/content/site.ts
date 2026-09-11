export const site = {
  url: '', // Leave empty until the public domain is confirmed. Include https:// when set.
  name: 'Melody',
  title: 'Melody — Bảng giá & hướng dẫn đặt lịch chụp',
  description:
    'Bảng giá chụp Cosplay & Portrait cùng Melody. Tìm hiểu gói FES, Studio, Outdoor, cách chuẩn bị, quy định đặt lịch và thời gian nhận ảnh.',
  tagline: 'Không ghi lại những khoảnh khắc. Mình kể lại câu chuyện phía sau chúng.',
  location: 'TP. Hồ Chí Minh',
  logoPath: '/brand/melody-logo.png',
  bookingHref: '#contact',
  owner: 'Melody Visual Work',
  techStack: ['Astro', 'React', 'TypeScript', 'OGL / WebGL'],

  nav: [
    { label: 'Bảng giá', href: '#fees' },
    { label: 'Quy định', href: '#protocol' },
    { label: 'Quy trình', href: '#process' },
    { label: 'Portfolio', href: '#work' },
    { label: 'Behind the lens', href: '#about' },
    { label: 'Hỏi & đáp', href: '#faq' },
  ],

  socials: [
    { label: 'Facebook', href: 'https://www.facebook.com/Endless.Melody' },
    { label: 'Instagram', href: 'https://www.instagram.com/_thendlessmelody/' },
    { label: 'Zalo', href: '' },
  ],
} as const;

export const workflow = [
  {
    id: '01',
    title: 'Kể mình nghe câu chuyện',
    body: 'Về nhân vật, bộ trang phục, một phân cảnh hay chỉ đơn giản là bầu không khí mà bạn muốn truyền tải. Mọi bức ảnh đều bắt nguồn từ những cảm xúc thuần túy.',
  },
  {
    id: '02',
    title: 'Cùng nhau dựng nên nó',
    body: 'Tụi mình chọn gói chụp, thời gian và địa điểm phù hợp với câu chuyện. Khi mọi thứ đã ổn, bạn chỉ cần đọc kỹ rules và cọc để chốt lại buổi chụp của mình.',
  },
  {
    id: '03',
    title: 'Chuẩn bị cho những khoảnh khắc',
    body: 'Pose, makeup, đạo cụ, ánh sáng và những frame quan trọng sẽ được trao đổi trước để khi gặp nhau, tụi mình không phải bắt đầu từ con số không.',
  },
  {
    id: '04',
    title: 'Bước vào nhân vật',
    body: 'Đến lúc chụp, bạn nhập vai bên trong nhân vật của mình. Mình sẽ lo phần còn lại — từ pose, góc mặt đến ánh sáng và từng khoảnh khắc nhỏ giữa những lần bấm máy.',
  },
  {
    id: '05',
    title: 'Lưu giữ lại câu chuyện',
    body: 'Sau buổi chụp, bạn nhận ảnh JPG để chọn những phân đoạn mà mình yêu thích nhất. Những frame ấy sẽ được retouch và hoàn thiện thành câu chuyện cuối cùng của bộ ảnh.',
  },
] as const;

export const workflowResponsibilities = [
  { client: 'Gửi nhân vật và ảnh tham khảo.', photographer: 'Trao đổi hướng chụp phù hợp.' },
  {
    client: 'Chọn gói, xem quy định và đặt cọc.',
    photographer: 'Xác nhận lịch và phạm vi buổi chụp.',
  },
  {
    client: 'Chuẩn bị costume, makeup và đạo cụ.',
    photographer: 'Thống nhất các khung hình cần chụp.',
  },
  {
    client: 'Nhập vai và trao đổi khi xem ảnh.',
    photographer: 'Hướng dẫn pose, góc chụp và ánh sáng.',
  },
  { client: 'Chọn ảnh, tải về và sao lưu.', photographer: 'Retouch và bàn giao theo thỏa thuận.' },
] as const;
