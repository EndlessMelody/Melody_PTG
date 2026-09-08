import { faqs } from '../content/faq';

export function FaqAccordion() {
  return (
    <div className="faq-accordion">
      {faqs.map((item, index) => (
        <details className="accordion-item" name="shoot-faq" key={item.question}>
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
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}
