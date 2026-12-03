// Store notes and identifiers only. Never store credentials or image bytes.
const DATABASE = 'melody-drafts-v2';
const TTL = 7 * 86400000;
type Entry<T> = { key: string; value: T; version: number; updated: number };
async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts', { keyPath: 'key' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function transaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await database();
  try {
    return await new Promise<T>((resolve, reject) => {
      // Complete a write only after it is durable, including when a tab closes immediately.
      const tx = db.transaction('drafts', mode, { durability: 'strict' });
      const request = run(tx.objectStore('drafts'));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function loadDraft<T>(key: string): Promise<Entry<T> | undefined> {
  const rows = await transaction<Entry<T>[]>('readwrite', (s) => s.getAll());
  for (const row of rows)
    if (
      Date.now() - row.updated > TTL ||
      (/^(selection|favorites):/.test(key) &&
        /^(selection|favorites):/.test(row.key) &&
        row.key.split(':').slice(2).join(':') !== key.split(':').slice(2).join(':'))
    )
      await removeDraft(row.key);
  return rows.find((row) => row.key === key && Date.now() - row.updated <= TTL);
}
export const writeDraft = <T>(key: string, value: T, version: number) =>
  transaction('readwrite', (s) => s.put({ key, value, version, updated: Date.now() }));
export const removeDraft = (key: string) => transaction('readwrite', (s) => s.delete(key));
export const clearDrafts = () => transaction('readwrite', (s) => s.clear());
if (typeof window !== 'undefined')
  window.addEventListener('melody:revoke', () => {
    void clearDrafts().catch(() => {});
  });
