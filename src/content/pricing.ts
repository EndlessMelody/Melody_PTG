export type ShootMode = 'fes' | 'studio' | 'outdoor';

export type Package = {
  name: string;
  price: string;
  meta: string;
  description: string;
  summary?: string;
};

export const pricing: Record<
  ShootMode,
  {
    label: string;
    code: string;
    eyebrow: string;
    setting: string;
    accent: 'event' | 'studio' | 'outdoor';
    intro: string;
    packages: Package[];
    notes: string[];
  }
> = {
  fes: {
    label: 'Shoot Fes',
    code: 'EVENT_MODE',
    eyebrow: '01 / Giữa không khí sự kiện',
    setting: 'Nhanh, gọn, nhưng vẫn phải đúng chất nhân vật.',
    accent: 'event',
    intro:
      'Một buổi chụp ngắn ngay tại FES, dành cho những lúc bạn muốn có vài frame thật ổn mà không cần tách khỏi không khí sự kiện quá lâu.',
    packages: [
      {
        name: 'Solo / Đơn',
        price: '125K',
        meta: '~20 phút',
        summary: '04 ảnh retouch · Toàn bộ JPG',
        description:
          'Bạn nhận 04 ảnh retouch cơ bản cùng toàn bộ JPG của buổi chụp để giữ lại những frame mình thích.',
      },
      {
        name: 'Couple / Đôi',
        price: '250K',
        meta: '02 nhân vật',
        summary: '06 ảnh solo + 02 ảnh couple · Toàn bộ JPG',
        description: 'Gồm 06 ảnh solo, 02 ảnh couple được retouch và toàn bộ JPG của cả hai.',
      },
      {
        name: 'Retouch thêm',
        price: '25K',
        meta: '/ ảnh',
        summary: 'Retouch cơ bản cho ảnh ngoài gói.',
        description:
          'Nếu sau khi xem JPG bạn có thêm một frame không nỡ bỏ, mình có thể retouch thêm cho bạn.',
      },
    ],
    notes: [
      'FES thường khá đông nên mình sẽ ưu tiên chụp gọn và giữ nhịp để bạn còn thời gian đi chơi sự kiện.',
      'Thời gian thực tế cho mỗi người thường khoảng 10 phút pose chính, phần còn lại dành cho di chuyển, xem ảnh và đổi góc.',
      'Bạn không cần phải pose giỏi sẵn đâu. Nếu bí dáng, mình sẽ gợi ý trong lúc chụp.',
    ],
  },

  studio: {
    label: 'Shoot Studio',
    code: 'CONTROLLED_MODE',
    eyebrow: '02 / Khi mình có thể làm chủ ánh sáng',
    setting: 'Nhiều thời gian hơn cho từng frame.',
    accent: 'studio',
    intro:
      'Studio hợp với những concept cần ánh sáng có chủ đích, pose kỹ hơn và một không gian đủ yên để tụi mình chăm chút từng chi tiết.',
    packages: [
      {
        name: 'Solo / Đơn',
        price: '500K',
        meta: '01 nhân vật',
        summary: '10 ảnh retouch · Toàn bộ JPG',
        description: 'Bạn nhận 10 ảnh retouch cơ bản cùng toàn bộ JPG của buổi chụp.',
      },
      {
        name: 'Couple / Đôi',
        price: '800K',
        meta: '02 nhân vật',
        summary: '14 ảnh solo + 06 ảnh couple · Toàn bộ JPG',
        description: 'Gồm 14 ảnh solo, 06 ảnh couple được retouch và toàn bộ JPG của cả hai.',
      },
      {
        name: 'Retouch thêm',
        price: '25K',
        meta: '/ ảnh',
        summary: 'Retouch cơ bản cho ảnh ngoài gói.',
        description:
          'Dành cho những frame ngoài số lượng của gói mà bạn vẫn muốn mình hoàn thiện thêm.',
      },
    ],
    notes: [
      'Một buổi studio thường kéo dài khoảng 2–3 giờ, tùy số setup, outfit và mức độ phức tạp của concept.',
      'Giá trên là phí chụp và chưa bao gồm tiền studio, makeup, thuê đồ hoặc những chi phí phát sinh khác.',
      'Nếu có thể, bạn đến sớm một chút để chỉnh lại wig, makeup và costume trước giờ bắt đầu. Như vậy tụi mình đỡ phải lấy thời gian chụp để sửa những thứ đáng ra có thể chuẩn bị trước.',
    ],
  },

  outdoor: {
    label: 'Shoot Outdoor',
    code: 'OUTDOOR_MODE',
    eyebrow: '03 / Để câu chuyện bước ra ngoài',
    setting: 'Không gian cũng là một phần của nhân vật.',
    accent: 'outdoor',
    intro:
      'Outdoor dành cho những concept cần bối cảnh thật, ánh sáng tự nhiên và cảm giác nhân vật đang tồn tại trong chính thế giới của mình.',
    packages: [
      {
        name: 'Solo / Đơn',
        price: '600K',
        meta: '01 nhân vật',
        summary: '14 ảnh retouch · Toàn bộ JPG',
        description: 'Bạn nhận 14 ảnh retouch cơ bản cùng toàn bộ JPG của buổi chụp.',
      },
      {
        name: 'Couple / Đôi',
        price: '1.000K',
        meta: '02 nhân vật',
        summary: '20 ảnh solo + 08 ảnh couple · Toàn bộ JPG',
        description: 'Gồm 20 ảnh solo, 08 ảnh couple được retouch và toàn bộ JPG của cả hai.',
      },
      {
        name: 'Retouch thêm',
        price: '25K',
        meta: '/ ảnh',
        summary: 'Retouch cơ bản cho ảnh ngoài gói.',
        description: 'Nếu có thêm frame bạn thật sự thích ngoài gói, mình vẫn có thể retouch thêm.',
      },
    ],
    notes: [
      'Một buổi outdoor thường khoảng 2–3 giờ, tùy số địa điểm, lượng đồ mang theo và độ phức tạp của concept.',
      'Giá gói chưa gồm phí địa điểm, makeup, di chuyển, vé vào cửa hoặc các khoản phát sinh nếu có.',
      'Outdoor phụ thuộc khá nhiều vào thời tiết. Nếu hôm chụp mưa lớn, gió mạnh hoặc ánh sáng không còn hợp concept, tụi mình sẽ cùng chọn phương án đổi địa điểm hoặc dời lịch.',
    ],
  },
};
