import {
  BACKGROUND_PRESETS,
  backgroundColors,
  type BackgroundColors,
} from '../../lib/portal/background';
import { Field } from './ui';

const fields: { key: keyof BackgroundColors; label: string; hint: string }[] = [
  { key: 'base', label: 'Nền gốc', hint: 'Màu tối phía sau cùng' },
  { key: 'line', label: 'Sợi', hint: 'Màu các sợi chạy' },
  { key: 'glow', label: 'Ánh sáng', hint: 'Quầng sáng quanh sợi, ảnh hưởng tông nhiều nhất' },
];

/** Studio → Giới thiệu: colours of the animated Ghost Fibers background. */
export default function BackgroundColorsEditor({
  value,
  onChange,
}: {
  value?: Partial<BackgroundColors>;
  onChange: (colors: BackgroundColors) => void;
}) {
  const colors = backgroundColors(value);
  const same = (other: BackgroundColors) =>
    (Object.keys(other) as (keyof BackgroundColors)[]).every(
      (key) => other[key].toLowerCase() === colors[key].toLowerCase(),
    );
  return (
    <section className="p-stack studio-background">
      <h3>Màu nền website</h3>
      <p>
        Màu của nền sợi chuyển động phía sau mọi trang. Lưu bản nháp để xem trong khung preview, rồi
        xuất bản để đưa lên website.
      </p>
      <div
        className="studio-background-sample"
        aria-hidden="true"
        style={{
          background: `radial-gradient(at 70% 35%, ${colors.glow}, transparent 70%), linear-gradient(115deg, transparent 40%, ${colors.line} 50%, transparent 60%), ${colors.base}`,
        }}
      />
      <div className="studio-background-presets" role="group" aria-label="Bảng màu có sẵn">
        {BACKGROUND_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            className="p-button p-button--quiet"
            aria-pressed={same(preset.colors)}
            onClick={() => onChange({ ...preset.colors })}
          >
            <span className="studio-background-dots" aria-hidden="true">
              {(['base', 'line', 'glow'] as const).map((key) => (
                <i key={key} style={{ background: preset.colors[key] }} />
              ))}
            </span>
            {preset.label}
          </button>
        ))}
      </div>
      <div className="p-form-grid">
        {fields.map((field) => (
          <Field key={field.key} label={`${field.label} · ${colors[field.key].toUpperCase()}`}>
            <input
              type="color"
              value={colors[field.key].toLowerCase()}
              title={field.hint}
              onChange={(e) => onChange({ ...colors, [field.key]: e.target.value })}
            />
          </Field>
        ))}
      </div>
    </section>
  );
}
