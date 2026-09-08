import { ruleGroups } from '../content/rules';

export function RulesAccordion() {
  return (
    <div className="rules-accordion">
      {ruleGroups.map((group) => (
        <details className="accordion-item" name="shoot-rules" key={group.id}>
          <summary>
            <span className="technical-copy">{group.code.replace('P-', '')}</span>
            <strong>{group.title}</strong>
            <span className="accordion-icon" aria-hidden="true">
              +
            </span>
          </summary>
          <div className="accordion-body">
            <div className="accordion-body-inner">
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
