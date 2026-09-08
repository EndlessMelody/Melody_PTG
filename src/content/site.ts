export const site = {
  name: 'Melody',
  title: 'Melody — Cosplay & Portrait Photographer',
  description:
    'Những câu chuyện được kể bằng ánh sáng, màu sắc và khoảnh khắc. Cosplay & Portrait photography tại Fes, Studio và Outdoor.',
  tagline: 'Không ghi lại những khoảnh khắc. Mình kể lại câu chuyện phía sau chúng.',
  location: 'Vietnam',
  logoPath: '/brand/melody-logo.png',
  bookingHref: '#contact',

  nav: [
    { label: 'Bảng giá', href: '#fees' },
    { label: 'Những câu chuyện', href: '#work' },
    { label: 'Hành trình', href: '#process' },
    { label: 'Trước buổi chụp', href: '#protocol' },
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
