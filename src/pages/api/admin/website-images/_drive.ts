import { z } from 'zod';
import { AppError } from '../../../../lib/server/config';
import { store } from '../../../../lib/server/store';
import { driveClient, driveConnection } from '../../../../lib/server/storage';
import { unseal } from '../../../../lib/server/storage/seal';

/** The Studio Drive connection (OAuth). Uploading needs it; reading the website does not. */
export async function connectedStudioDrive() {
  const connection = await driveConnection((await store()).rpc);
  return connection?.refresh_token ? driveClient(unseal(connection.refresh_token)) : null;
}
export async function studioDrive() {
  const drive = await connectedStudioDrive();
  if (drive) return drive;
  throw new AppError(
    409,
    'DRIVE_NOT_CONNECTED',
    'Hãy kết nối Google Drive trong Studio Desk → Cài đặt & nhật ký trước khi tải ảnh lên.',
  );
}

export const mode = z.enum(['fes', 'studio', 'outdoor']);
export const slotName = z.string().regex(/^[a-z0-9-]{2,40}$/);
export const target = z.union([z.object({ slot: slotName }), z.object({ sample: mode })]);
export const focus = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
});
export const fileId = z.string().regex(/^[\w-]{10,200}$/);
