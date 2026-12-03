import { faqs as defaultFaqs } from '../content/faq';
import type { PromotionContent } from '../lib/portal/types';

const categories = [
  { id: 'prepare', label: 'Chuẩn bị & đặt lịch', indices: [0, 1, 4, 7, 8, 9] },
  { id: 'photos', label: 'Ảnh & retouch', indices: [5, 6, 10, 11, 12] },
  { id: 'delivery', label: 'Bàn giao & riêng tư', indices: [2, 3, 13, 14] },
];
const relatedRules = [
  'capture',
  'booking',
  'delivery',
  'delivery',
  'prepare',
  'retouch',
  'capture',
  'prepare',
  'capture',
  'capture',
  'retouch',
  'retouch',
  'retouch',
  'delivery',
  'delivery',
];

export function FaqAccordion({
  faqs = defaultFaqs,
}: { faqs?: Readonly<PromotionContent['faqs']> } = {}) {
  return (
    <div className="faq-browser">
      <div className="faq-topics" role="group" data-faq-topics hidden aria-label="Chủ đề câu hỏi">
        {categories.map((category, index) => (
          <button
            type="button"
            data-faq-topic={category.id}
            aria-pressed={index === 0}
            aria-controls="faq-list"
            key={category.id}
          >
            {category.label}
          </button>
        ))}
      </div>
      <div className="faq-accordion" id="faq-list">
        {faqs.map((item, index) => (
          <details
            className="accordion-item"
            name="shoot-faq"
            data-topic={
              item.topic ||
              categories.find((category) => category.indices.includes(index))?.id ||
              'prepare'
            }
            key={item.question}
          >
            <summary>
              <span className="technical-copy">{String(index + 1).padStart(2, '0')}</span>
              <strong>{item.question}</strong>
              <span className="accordion-icon" aria-hidden="true">
                +
              </span>
            </summary>
            <div className="accordion-body">
              <div className="accordion-body-inner">
                <p className="faq-answer">{item.answer}</p>
                <a
                  className="faq-rule-link"
                  href={`#rule-${item.ruleId || relatedRules[index] || 'booking'}`}
                >
                  Xem điều khoản liên quan ↗
                </a>
              </div>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
