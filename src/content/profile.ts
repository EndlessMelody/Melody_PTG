/** Public information controlled by Melody. Empty optional fields are not displayed. */
export const profile = {
  introduction:
    'Một bức ảnh đẹp bắt đầu từ sự thoải mái. Mình sẽ cùng bạn tìm góc mặt, dáng đứng và ánh sáng phù hợp — để từng khung hình vừa đúng chất nhân vật, vừa là chính bạn.',
  travelCoverage: '',
  availability: '',
  policyEffectiveDate: '', // YYYY-MM-DD, only after the owner confirms the effective date.
  socialImage: '', // Public image path, e.g. /brand/social-cover.jpg.
};

export interface ClientQuote {
  name: string;
  quote: string;
  context: string;
  sourceUrl?: string;
}
/** Add only real, approved testimonials. */
export const clientQuotes: ClientQuote[] = [];

export interface ProjectStory {
  title: string;
  brief: string;
  approach: string;
  outcome: string;
  photos: string[]; // Exact portfolio filenames with metadata in photos.ts.
}
/** Leave empty until a real project and its photographs are ready. */
export const projectStories: ProjectStory[] = [];
