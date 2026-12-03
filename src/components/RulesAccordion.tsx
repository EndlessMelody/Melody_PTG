import { ruleGroups as defaultGroups } from '../content/rules';
import type { PromotionContent } from '../lib/portal/types';

export function RulesAccordion({
  ruleGroups = [...defaultGroups].map((g) => ({ ...g, items: [...g.items] })),
}: { ruleGroups?: PromotionContent['rules'] } = {}) {
  return (
    <div className="rules-accordion" id="rules-list">
      {ruleGroups.map((group) => (
        <details
          className="accordion-item"
          id={`rule-${group.id}`}
          name="shoot-rules"
          key={group.id}
        >
          <summary>
            <span className="technical-copy">{group.code.replace('P-', '')}</span>
            <span className="rule-heading">
              <strong>{group.title}</strong>
              <span className="rule-description">{group.summary}</span>
            </span>
            <span className="accordion-icon" aria-hidden="true">
              +
            </span>
          </summary>
          <div className="accordion-body">
            <div className="accordion-body-inner">
              <div className="rule-actions">
                <button type="button" data-copy-rule={`rule-${group.id}`} hidden>
                  Sao chép liên kết ↗
                </button>
                <a href={`/guide/#rule-${group.id}`}>Bản đọc & in</a>
                <span className="rule-copy-status" role="status" data-rule-copy-status />
                <input
                  className="rule-share-url"
                  readOnly
                  hidden
                  aria-label={`Liên kết ${group.title}`}
                />
              </div>
              <ul className="rule-list">
                {group.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}
