import { describe, expect, it } from 'vitest';
import {
  studioDay,
  studioQueues,
  bookingMatchesQueue,
  bookingNextAction,
  type StudioBooking,
  type StudioInbox,
} from './studio';
import { defaultContent, makeQuote } from './defaults';
import type { AdminOverview } from './types';
const now = Date.parse('2026-11-30T08:00:00Z');
const booking = (patch: Partial<StudioBooking> = {}): StudioBooking => ({
  delivery_title: '',
  delivery_note: '',
  id: 'a',
  code: 'MEL-A',
  name: 'Test',
  customer_id: 'customer',
  contact: 'test@example.test',
  channel: 'email',
  mode: 'studio',
  people: 1,
  concept: 'Test concept',
  location: '',
  reference: '',
  status: 'discussion',
  starts_at: null,
  ends_at: null,
  created_at: '2026-11-20T00:00:00Z',
  quote: makeQuote(defaultContent(), 'studio', 1),
  extra_approved: 0,
  paid: 0,
  total: 500000,
  checklist: [],
  selection_locked: false,
  selection_version: 0,
  favorites_version: 0,
  album_published: false,
  selection_due: null,
  retouch_due: null,
  delivered_at: null,
  drive_url: '',
  reschedule_count: 0,
  session_note: '',
  session_checklist: [],
  moodboard: { items: [], note: '' },
  delivery_cover: null,
  ...patch,
});
const overview = (bookings: StudioBooking[]): AdminOverview => ({
  bookings,
  inquiries: [],
  customers: [],
  blocks: [],
  notifications: [],
  payments: [],
  audit: [],
  public_assets: [],
  draft: null,
  published: null,
  content_version: 0,
  draft_revision: 0,
});
describe('studio work priorities', () => {
  it('uses Vietnam dates at the UTC day boundary and counts only confirmed shoots', () => {
    expect(studioDay(Date.parse('2026-11-30T18:00:00Z'))).toBe('2026-12-01');
    const b = booking({ status: 'confirmed', starts_at: '2026-11-30T03:00:00Z' });
    expect(bookingMatchesQueue(b, 'today', now)).toBe(true);
    expect(bookingMatchesQueue({ ...b, status: 'cancelled' }, 'today', now)).toBe(false);
    const queues = studioQueues(overview([b]), null, now);
    expect(queues.own[0]?.overdue).toBe(false);
    expect(queues.own[0]?.rank).toBe(1);
  });
  it('sorts overdue retouch ahead of today, responses, and upcoming work', () => {
    const result = studioQueues(
      overview([
        booking({ id: 'future', status: 'confirmed', starts_at: '2026-12-02T03:00:00Z' }),
        booking({ id: 'response' }),
        booking({ id: 'today', status: 'confirmed', starts_at: '2026-11-30T09:00:00Z' }),
        booking({ id: 'late', status: 'retouching', retouch_due: '2026-11-29T08:00:00Z' }),
      ]),
      null,
      now,
    );
    expect(result.own.map((t) => t.bookingId)).toEqual(['late', 'today', 'response', 'future']);
  });
  it('separates client selection/deposits from studio work and preserves locked selections', () => {
    const result = studioQueues(
      overview([
        booking({ id: 'deposit', status: 'awaiting_deposit' }),
        booking({ id: 'selection', status: 'selecting', selection_due: '2026-11-29T08:00:00Z' }),
        booking({ id: 'locked', status: 'selecting', selection_locked: true }),
        booking({ id: 'done', status: 'completed' }),
        booking({ id: 'cancelled', status: 'cancelled' }),
      ]),
      null,
      now,
    );
    expect(result.own.map((t) => t.bookingId)).toEqual(['locked']);
    expect(result.waiting.map((t) => t.bookingId)).toEqual(['selection', 'deposit']);
    expect(result.stats.overdue).toBe(1);
    expect(result.own[0]?.href).toContain('tab=retouch');
  });
  it('keeps unverified payment notices as review work and uses the total inbox count', () => {
    const b = booking({ status: 'awaiting_deposit' });
    const pending: StudioInbox = {
      total: 23,
      counts: { payment: 23 },
      items: [
        {
          id: 'notice',
          kind: 'payment',
          booking_id: b.id,
          name: b.name,
          title: 'Reported transfer',
          created_at: '2026-11-30T00:00:00Z',
          href: '/admin/?view=bookings&booking=a&tab=payments',
        },
      ],
    };
    const result = studioQueues(overview([b]), pending, now);
    expect(result.stats.pending).toBe(23);
    expect(result.own[0]?.title).toContain('cần kiểm tra');
    expect(b.paid).toBe(0);
    expect(result.waiting[0]?.kind).toBe('payment');
  });
  it('keeps the deadline metric and booking filter consistent, including exact boundaries', () => {
    const bookings = [
      booking({ id: 'late', status: 'retouching', retouch_due: new Date(now - 1).toISOString() }),
      booking({
        id: 'soon',
        status: 'retouching',
        retouch_due: new Date(now + 7 * 86400000).toISOString(),
      }),
      booking({
        id: 'later',
        status: 'retouching',
        retouch_due: new Date(now + 7 * 86400000 + 1).toISOString(),
      }),
      booking({ id: 'invalid', status: 'retouching', retouch_due: 'invalid' }),
    ];
    const result = studioQueues(overview(bookings), null, now);
    expect(result.stats.retouchWeek).toBe(1);
    expect(
      bookings.filter((b) => bookingMatchesQueue(b, 'retouch-week', now)).map((b) => b.id),
    ).toEqual(['soon']);
    expect(bookings.filter((b) => bookingMatchesQueue(b, 'overdue', now)).map((b) => b.id)).toEqual(
      ['late'],
    );
    expect(bookingNextAction(bookings[0]!)).toEqual({ label: 'Mở bàn hậu kỳ', tab: 'retouch' });
  });
});
