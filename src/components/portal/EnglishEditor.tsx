import { useState } from 'react';
import type { PromotionContent } from '../../lib/portal/types';
import { normalizeText } from '../../lib/i18n';
import { defaultEnglish } from '../../lib/i18n-english';
import { Field, Notice } from './ui';
export default function EnglishEditor({
  content,
  update,
}: {
  content: PromotionContent;
  update: (value: Record<string, string>) => void;
}) {
  const [query, setQuery] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const texts = new Set(Object.keys(defaultEnglish));
  const walk = (value: unknown) => {
    if (typeof value === 'string' && /[à-ỹÀ-ỸđĐ]/u.test(value) && !value.startsWith('/'))
      texts.add(normalizeText(value));
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object')
      Object.entries(value).forEach(([key, item]) => {
        if (
          ![
            'english',
            'settings',
            'id',
            'slug',
            'url',
            'image',
            'cover',
            'before',
            'after',
          ].includes(key)
        )
          walk(item);
      });
  };
  walk(content);
  const missing = [...texts].filter((key) => !content.english?.[key] && !defaultEnglish[key]);
  const filtered = [...texts].filter(
    (key) =>
      (!onlyMissing || missing.includes(key)) &&
      `${key} ${content.english?.[key] || defaultEnglish[key] || ''}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <section className="p-card p-stack">
      <h3>Nội dung tiếng Anh</h3>
      <Notice>
        {missing.length} nội dung chưa có bản dịch. Bản dịch đi cùng bản nháp và lịch sử xuất bản.
        Khi sửa câu tiếng Việt, câu mới cần bản dịch mới; chưa có sẽ dùng tiếng Việt.
      </Notice>
      <a
        href="/admin/preview/?lang=en"
        className="p-button"
        target="_blank"
        rel="noopener noreferrer"
      >
        Xem bản nháp tiếng Anh đã lưu ↗
      </a>
      <Field label="Tìm câu tiếng Việt hoặc bản dịch">
        <input value={query} onChange={(event) => setQuery(event.target.value)} />
      </Field>
      <label>
        <input
          type="checkbox"
          checked={onlyMissing}
          onChange={(event) => setOnlyMissing(event.target.checked)}
        />{' '}
        Chỉ hiện nội dung thiếu bản dịch
      </label>
      <p>{filtered.length} mục phù hợp · hiện tối đa 30 mục; tìm kiếm để chỉnh mục khác.</p>
      {filtered.slice(0, 30).map((source) => (
        <Field
          key={source}
          label={source}
          hint={
            defaultEnglish[source]
              ? 'Để trống để dùng bản dịch mặc định.'
              : 'Cần bản dịch tiếng Anh.'
          }
        >
          <textarea
            rows={3}
            maxLength={10000}
            value={content.english?.[source] || ''}
            placeholder={defaultEnglish[source] || 'English translation'}
            onChange={(event) => update({ ...content.english, [source]: event.target.value })}
          />
        </Field>
      ))}
    </section>
  );
}
