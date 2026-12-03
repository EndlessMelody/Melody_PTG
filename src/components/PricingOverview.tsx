import { pricing as defaultPricing, type ShootMode } from '../content/pricing';
import { ArrowIcon } from './ui/ArrowIcon';

const modes = Object.keys(defaultPricing) as ShootMode[];

export function PricingOverview({
  pricing = defaultPricing,
}: { pricing?: typeof defaultPricing } = {}) {
  return (
    <>
      <div
        className="price-mode-picker"
        role="group"
        aria-label="Chọn không gian chụp"
        data-price-picker
        hidden
      >
        {modes.map((mode) => (
          <button
            type="button"
            data-price-mode={mode}
            aria-controls={`shoot-${mode}`}
            aria-pressed={mode === 'fes'}
            key={mode}
          >
            {pricing[mode].label.replace('Shoot ', '')}
          </button>
        ))}
      </div>
      <div className="pricing-overview">
        {modes.map((mode) => {
          const group = pricing[mode];

          return (
            <article
              id={`shoot-${mode}`}
              className="price-panel"
              data-accent={group.accent}
              data-reveal
              key={mode}
            >
              <header className="price-panel-header">
                <div>
                  <p className="eyebrow">{group.eyebrow}</p>
                  <h3>{group.label}</h3>
                </div>
                <p>{group.setting}</p>
              </header>

              <div className="package-list">
                {group.packages.map((item, index) => {
                  const Tag = index < 2 ? 'a' : 'div';
                  return (
                    <Tag
                      className="package-row"
                      key={item.name}
                      {...(index < 2
                        ? {
                            href: '#contact',
                            'data-package-link': mode,
                            'data-package-people': index,
                            'aria-label': `${group.label} · ${item.name}, ${item.price} — chuẩn bị tin nhắn`,
                          }
                        : {})}
                    >
                      <div>
                        <h4>
                          {item.name}
                          <span className="package-meta technical-copy">{item.meta}</span>
                        </h4>
                        <p>{item.summary ?? item.description}</p>
                      </div>
                      <strong>{item.price}</strong>
                    </Tag>
                  );
                })}
              </div>

              <details className="price-details">
                <summary>
                  Thông tin buổi chụp <span aria-hidden="true">+</span>
                </summary>
                <p className="price-full-intro">{group.intro}</p>
                <p className="price-duration">
                  {mode === 'fes'
                    ? 'Gói Solo: khoảng 20 phút.'
                    : 'Thời gian dự kiến: khoảng 2–3 giờ.'}
                </p>
                <ul className="price-notes">
                  {group.packages.map((item) => (
                    <li key={item.name}>
                      <b>{item.name}:</b> {item.description}
                    </li>
                  ))}
                  {group.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </details>

              <div className="price-cta">
                <a className="button button--outline" href="#contact" data-booking-mode={mode}>
                  Chọn {group.label} <ArrowIcon />
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
