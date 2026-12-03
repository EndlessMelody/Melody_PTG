import { useState } from 'react';
import { dateTime } from '../../lib/portal/types';
import { ActionButton, CopyButton, Field, Form, value } from './ui';
import type { UpgradeProps } from './upgrade-ui';
export default function CompanionPanel({ detail, command }: UpgradeProps) {
  const [link, setLink] = useState('');
  const groups = [...new Set(detail.photos.map((p) => p.group_name || ''))];
  const editable =
    detail.booking.status === 'selecting' &&
    !detail.booking.selection_locked &&
    detail.booking.album_published;
  return (
    <section className="ui-card p-stack">
      <h3>Chọn ảnh cùng người đồng hành</h3>
      <p>
        Người được mời chỉ xem preview trong nhóm được chọn và bình chọn. Bạn vẫn quyết định danh
        sách retouch cuối cùng.
      </p>
      {editable ? (
        <Form
          label="Tạo lời mời bình chọn"
          onSave={async (f) => {
            const result = (await command('companion_create', {
              name: value(f, 'name'),
              groups: f.getAll('group').map(String),
              request_key: crypto.randomUUID(),
            })) as { invitation: string };
            setLink(`${window.location.origin}/client/companion/#${result.invitation}`);
          }}
        >
          <Field label="Tên người được mời">
            <input name="name" required maxLength={100} />
          </Field>
          <div className="p-checklist">
            {groups.map((g) => (
              <label key={g}>
                <input type="checkbox" name="group" value={g} defaultChecked />
                <span>{g || 'Nhóm chung'}</span>
              </label>
            ))}
          </div>
        </Form>
      ) : null}
      {link ? (
        <div className="p-note">
          <p>
            Link chỉ hiện trong lần tạo này và hết hạn sau 7 ngày. Hãy gửi riêng cho người bạn muốn
            mời.
          </p>
          <Field label="Link mời bình chọn">
            <input readOnly value={link} />
          </Field>
          <CopyButton text={link} label="Sao chép link mời" />
        </div>
      ) : null}
      {(detail.upgrade?.companions || []).map((c) => (
        <article className="p-thread-item" key={c.id}>
          <div className="p-row">
            <strong>{c.name}</strong>
            <span>{c.revoked_at ? 'Đã thu hồi' : `Hết hạn ${dateTime(c.expires_at)}`}</span>
          </div>
          <p>{c.groups.map((g) => g || 'Nhóm chung').join(' · ')}</p>
          {!c.revoked_at ? (
            <ActionButton danger onClick={() => command('companion_revoke', { id: c.id })}>
              Thu hồi lời mời
            </ActionButton>
          ) : null}
        </article>
      ))}
    </section>
  );
}
