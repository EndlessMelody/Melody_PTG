import type { BookingDetail } from '../../lib/portal/types';
import type { Action } from '../../lib/portal/validation';
import type { Attachment } from '../../lib/portal/client-upgrade';
export type UpgradeProps = {
  detail: BookingDetail;
  admin: boolean;
  command: (action: Action, data?: unknown) => Promise<unknown>;
  refresh: () => Promise<void>;
};
export const attachmentUrl = (id: string, booking: string, admin: boolean) =>
  `/api/${admin ? 'admin' : 'client'}/attachments/${id}?booking=${booking}`;
export const detailUrl = (booking: string, admin: boolean) =>
  `/api/${admin ? 'admin' : 'client'}/data?booking=${booking}`;
export async function uploadClientFile(
  file: File,
  booking: string,
  admin: boolean,
  purpose: 'moodboard' | 'message',
): Promise<Attachment> {
  if (
    !file.size ||
    file.size > 3000000 ||
    ![
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/avif',
      ...(purpose === 'message' ? ['application/pdf'] : []),
    ].includes(file.type)
  )
    throw new Error('Chọn ảnh hoặc PDF phù hợp, tối đa 3 MB mỗi tệp.');
  const data = new FormData();
  data.set('file', file);
  data.set('bookingId', booking);
  data.set('purpose', purpose);
  const response = await fetch(
    `/api/${admin ? 'admin' : 'client'}/attachments?booking=${booking}`,
    { method: 'POST', body: data },
  );
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Chưa tải được tệp.');
  return result;
}
