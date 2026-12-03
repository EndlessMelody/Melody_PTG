import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { AppError, env } from '../config';

/** 32-byte key from MELODY_TOKEN_KEY (base64 or base64url). Returns null when unset or malformed. */
export function tokenKey(value = env('MELODY_TOKEN_KEY')): Buffer | null {
  if (!value) return null;
  const key = Buffer.from(value.trim(), 'base64');
  return key.length === 32 ? key : null;
}

/** AES-256-GCM. Output: v1.<iv>.<tag>.<ciphertext>, all base64url. */
export function seal(plain: string, key = tokenKey()) {
  if (!key)
    throw new AppError(503, 'TOKEN_KEY_MISSING', 'Chưa cấu hình khóa mã hóa MELODY_TOKEN_KEY.');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), data]
    .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
    .join('.');
}

export function unseal(sealed: string, key = tokenKey()) {
  if (!key)
    throw new AppError(503, 'TOKEN_KEY_MISSING', 'Chưa cấu hình khóa mã hóa MELODY_TOKEN_KEY.');
  const [version, iv, tag, data] = sealed.split('.');
  if (version !== 'v1' || !iv || !tag || !data) throw new AppError(503, 'TOKEN_UNREADABLE');
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    // Wrong or rotated key: the owner must reconnect Drive.
    throw new AppError(
      503,
      'TOKEN_UNREADABLE',
      'Không đọc được khóa Google Drive. Hãy kết nối lại Drive trong Cài đặt.',
    );
  }
}
