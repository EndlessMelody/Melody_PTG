// Integration smoke test against the real HTTP handlers and local PostgreSQL adapter.
// It refuses production or any server without the explicit local-development header.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
const origin = new URL(process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4321').origin;
assert.ok(
  ['localhost', '127.0.0.1'].includes(new URL(origin).hostname),
  'Portal integration tests require a local server.',
);
const probe = await fetch(origin);
assert.equal(
  probe.headers.get('x-melody-development'),
  'local',
  'Start the server with MELODY_LOCAL_DEV=true before running this test.',
);
const email = process.env.MELODY_ADMIN_EMAIL;
const password = process.env.MELODY_DEV_PASSWORD;
assert.ok(
  email && password,
  'Set MELODY_ADMIN_EMAIL and MELODY_DEV_PASSWORD to the local server test credentials.',
);
const jars = { admin: new Map(), client: new Map(), second: new Map(), public: new Map() };
async function request(role, path, data, expected = 200, customHeaders = {}) {
  if (
    data?.action &&
    ['selection_save', 'selection_lock', 'content_save', 'content_publish'].includes(data.action) &&
    data.data.expected_version === undefined
  ) {
    const current = await request(
      role,
      `/api/${role === 'admin' ? 'admin' : 'client'}/data${data.bookingId ? `?booking=${data.bookingId}` : ''}`,
    );
    data = {
      ...data,
      data: {
        ...data.data,
        expected_version: data.action.startsWith('content_')
          ? current.draft_revision
          : current.booking.selection_version,
      },
    };
  }
  const jar = jars[role];
  const headers = { Origin: origin, ...customHeaders };
  if (jar.size) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  let body;
  if (data !== undefined) {
    if (data instanceof FormData) body = data;
    else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(data);
    }
  }
  const r = await fetch(new URL(path, origin), {
    method: data === undefined ? 'GET' : 'POST',
    headers,
    body,
    redirect: 'manual',
  });
  for (const cookie of r.headers.getSetCookie()) {
    const [pair] = cookie.split(';');
    const idx = pair.indexOf('=');
    jar.set(pair.slice(0, idx), pair.slice(idx + 1));
  }
  if (r.status !== expected)
    throw new Error(
      `${path}: expected ${expected}, got ${r.status}: ${(await r.text()).slice(0, 500)}`,
    );
  if (r.headers.get('content-type')?.includes('application/json')) return r.json();
  return r;
}
const cmd = (action, data = {}, bookingId) =>
  request('admin', '/api/admin/command', { action, data, ...(bookingId ? { bookingId } : {}) });
await request('public', '/api/admin/data', undefined, 401);
await request('public', '/api/client/data', undefined, 401);
await request('admin', '/api/admin/login', { email, password });
const before = await request('admin', '/api/admin/data');
const label = `Integration ${randomUUID().slice(0, 8)}`;
const inquiry = {
  name: label,
  contact: 'integration@example.test',
  channel: 'email',
  mode: 'studio',
  people: 1,
  concept: 'Test concept',
  preferred_date: 'Trao đổi sau',
  location: 'HCM',
  reference: '',
  request_key: randomUUID(),
  website: '',
};
await request('public', '/api/public/inquiries', inquiry);
await request('public', '/api/public/inquiries', inquiry);
let overview = await request('admin', '/api/admin/data');
assert.equal(
  overview.inquiries.length,
  before.inquiries.length + 1,
  'Inquiry replay must be idempotent.',
);
const lead = overview.inquiries.find((r) => r.name === label);
const created = await cmd('booking_create', {
  name: label,
  contact: inquiry.contact,
  channel: 'email',
  mode: 'studio',
  people: 1,
  concept: 'Test concept',
  location: 'HCM',
  reference: '',
  request_id: lead.id,
  depositPercent: 25,
});
const b = created.id;
assert.ok(created.access && created.code);
await request('client', '/api/client/login', { code: created.code, access: created.access });
let client = await request('client', '/api/client/data');
assert.equal(client.booking.id, b);
assert.ok(!('access_hash' in client.booking));
assert.ok(!('internal_notes' in client.booking));
await cmd('customer_update', {
  id: client.booking.customer_id,
  name: `${label} cập nhật`,
  contact: inquiry.contact,
  channel: 'email',
});
assert.equal((await request('client', '/api/client/data')).booking.name, `${label} cập nhật`);
await request('client', '/api/admin/data', undefined, 401);
await request('client', '/api/client/command', { action: 'quote_update', data: {} }, 403);
await request(
  'client',
  '/api/client/command',
  { action: 'message', bookingId: randomUUID(), data: { body: 'No access' } },
  403,
);
await request('client', '/api/client/command', {
  action: 'message',
  data: { body: 'Concept reference đã sẵn sàng.' },
});
await request('client', '/api/client/command', {
  action: 'checklist',
  data: { checklist: client.preparation.slice(0, 2) },
});
assert.deepEqual(
  (await request('client', '/api/client/data')).booking.checklist,
  client.preparation.slice(0, 2),
);
const day = new Date(Date.now() + 60 * 86400000);
const starts = new Date(day.getTime() + Math.floor(Math.random() * 20) * 86400000).toISOString();
const ends = new Date(Date.parse(starts) + 3600000).toISOString();
await cmd(
  'booking_update',
  {
    concept: 'Test concept',
    location: 'HCM',
    reference: '',
    internal_notes: 'Private operation note',
    starts_at: starts,
    ends_at: ends,
    retouch_due: null,
  },
  b,
);
await cmd('booking_status', { status: 'awaiting_deposit' }, b);
await request(
  'admin',
  '/api/admin/command',
  { action: 'booking_status', bookingId: b, data: { status: 'confirmed' } },
  409,
);
const payment = {
  amount: 125000,
  kind: 'payment',
  note: `Test bank ref ${randomUUID()}`,
  request_key: randomUUID(),
};
await cmd('payment_create', payment, b);
await cmd('payment_create', payment, b);
await cmd('booking_status', { status: 'confirmed' }, b);
assert.equal((await request('client', '/api/client/data')).booking.paid, 125000);
const charge = {
  title: 'Phí địa điểm',
  amount: 100000,
  note: 'Đã thống nhất với khách.',
  request_key: randomUUID(),
};
await cmd('charge_add', charge, b);
await cmd('charge_add', charge, b);
let fees = await request('client', '/api/client/data');
assert.equal(fees.booking.total, 600000);
assert.equal(fees.charges.length, 1);
await cmd('charge_void', { id: fees.charges[0].id, reason: 'Đổi địa điểm không thu phí.' }, b);
assert.equal((await request('client', '/api/client/data')).booking.total, 500000);
await cmd('booking_status', { status: 'shot' }, b);
const bytes = await sharp({
  create: { width: 300, height: 400, channels: 3, background: '#716294' },
})
  .webp()
  .toBuffer();
const upload = new FormData();
upload.set('file', new Blob([bytes], { type: 'image/webp' }), 'test.webp');
upload.set('filename', `${label}.jpg`);
upload.set('kind', 'solo');
upload.set('bookingId', b);
await request('admin', '/api/admin/upload', upload);
assert.equal(
  (await request('client', '/api/client/data')).photos.length,
  0,
  'Unpublished photos must stay hidden.',
);
await cmd('album_publish', {}, b);
client = await request('client', '/api/client/data');
const photo = client.photos[0];
const other = await cmd('booking_create', {
  name: 'Khách test khác',
  contact: 'other@example.test',
  channel: 'email',
  mode: 'studio',
  people: 1,
  concept: 'Khác booking',
  location: 'HCM',
  reference: '',
  depositPercent: 25,
});
await request('second', '/api/client/login', { code: other.code, access: other.access });
await request('second', `/api/client/media/${photo.id}`, undefined, 404);
await request('second', `/api/client/data?booking=${b}`, undefined, 401);
const image = await request('client', `/api/client/media/${photo.id}`);
assert.equal(image.headers.get('content-type'), 'image/webp');
await request('public', `/api/client/media/${photo.id}`, undefined, 401);
await request('client', '/api/client/command', {
  action: 'selection_save',
  data: { selections: [{ photo_id: photo.id, note: 'Chỉnh tóc nhẹ' }] },
});
await request('client', '/api/client/command', { action: 'selection_lock', data: {} });
await request(
  'client',
  '/api/client/command',
  { action: 'selection_save', data: { selections: [] } },
  409,
);
await cmd('booking_status', { status: 'retouching' }, b);
await cmd(
  'delivery_update',
  { drive_url: 'https://drive.google.com/drive/folders/integration-test' },
  b,
);
assert.equal((await request('client', '/api/client/data')).booking.drive_url, '');
await cmd('booking_status', { status: 'delivered' }, b);
await request('client', '/api/client/command', {
  action: 'revision_create',
  data: { body: 'Chỉnh màu ấm hơn ở frame đã chọn.' },
});
let detail = await request('admin', `/api/admin/data?booking=${b}`);
assert.equal(detail.selections[0].note, 'Chỉnh tóc nhẹ');
assert.equal(detail.revisions.length, 1);
await cmd(
  'revision_resolve',
  { id: detail.revisions[0].id, status: 'done', response: 'Đã cập nhật trên Drive.' },
  b,
);
await cmd('booking_status', { status: 'completed' }, b);
const rotated = await cmd('access_rotate', {}, b);
assert.ok(rotated.access);
await request('client', '/api/client/data', undefined, 401);
await request('second', '/api/client/login', { code: created.code, access: created.access }, 401);
await request('second', '/api/client/login', { code: created.code, access: rotated.access });
assert.equal((await request('second', '/api/client/data')).booking.status, 'completed');
const original = overview.published;
const draft = structuredClone(original);
draft.heroTitle = `${label} draft`;
await cmd('content_save', { content: draft });
assert.ok(
  !(await (await fetch(origin)).text()).includes(`${label} draft`),
  'Draft must not be public.',
);
const preview = await request('admin', '/?preview=draft');
assert.ok((await preview.text()).includes(`${label} draft`));
await request('public', '/?preview=draft', undefined, 403);
await cmd('content_publish');
assert.ok((await (await fetch(origin)).text()).includes(`${label} draft`));
// Restore the exact public content after the test.
await cmd('content_save', { content: original });
await cmd('content_publish');
const privatePage = await request('second', '/client/');
assert.equal(privatePage.headers.get('cache-control'), 'private, no-store');
assert.match(privatePage.headers.get('x-robots-tag'), /noindex/);
await request('public', '/api/public/inquiries', inquiry, 403, { Origin: 'https://other.example' });
await request('public', '/api/internal/reminders', undefined, 401);
console.log(
  'Portal HTTP integration passed: inquiry → admin → booking → deposit → preview → selection → retouch → delivery → revision; access control, CSRF, idempotency, draft publication and code rotation.',
);
