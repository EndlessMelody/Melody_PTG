import { pricing, type ShootMode } from '../content/pricing';
import { ArrowIcon } from './ui/ArrowIcon';

const modes = Object.keys(pricing) as ShootMode[];

export function PricingOverview() {
  return (
    <>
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
                <p>{group.intro}</p>
              </header>

              <div className="package-list">
                {group.packages.map((item) => (
                  <div className="package-row" key={item.name}>
                    <div>
                      <h4>
                        {item.name}
                        <span className="package-meta technical-copy">{item.meta}</span>
                      </h4>
                      <p>{item.description}</p>
                    </div>
                    <strong>{item.price}</strong>
                  </div>
                ))}
              </div>

              <ul className="price-notes">
                {group.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>

              <div className="price-cta">
                <a className="button button--outline" href="#contact">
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
