import type { Moodboard } from '../../lib/portal/types';
import { Card } from '../system/ui';
export default function MoodboardSummary({
  board,
  admin = false,
  booking,
}: {
  board?: Moodboard;
  admin?: boolean;
  booking?: string;
}) {
  return board && (board.items.length || board.note) ? (
    <Card as="section" className="p-moodboard-summary">
      <h3>Cảm hứng cho buổi chụp</h3>
      {board.note ? <p className="p-prewrap">{board.note}</p> : null}
      <div className="p-moodboard-grid">
        {board.items.map((p) => (
          <figure key={p.key}>
            <img
              src={
                p.key.startsWith('attachment:') && booking
                  ? `/api/${admin ? 'admin' : 'client'}/attachments/${p.key.slice(11)}?booking=${booking}`
                  : p.url
              }
              alt={p.alt}
              width="240"
              height="300"
              loading="lazy"
              onError={(e) => {
                e.currentTarget.hidden = true;
              }}
            />
            <figcaption>
              <strong>{p.title}</strong>
              <p>{p.note}</p>
            </figcaption>
          </figure>
        ))}
      </div>
    </Card>
  ) : null;
}
