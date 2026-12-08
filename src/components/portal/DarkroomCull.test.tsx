// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BookingDetail, Photo } from '../../lib/portal/types';
import DarkroomCull from './DarkroomCull';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ||= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ||= function (this: HTMLDialogElement) {
    this.open = false;
  };
  Element.prototype.scrollIntoView ||= () => {};
});
afterEach(cleanup);

const photos: Photo[] = ['a', 'b', 'c'].map((id, i) => ({
  id,
  booking_id: 'bk',
  filename: `IMG_${id}.jpg`,
  kind: 'solo',
  path: id,
  sort_order: i,
  width: 4000,
  height: 6000,
  pick: 'none',
  rating: 0,
}));

const detail = {
  booking: { id: 'bk', code: 'MEL-1', concept: 'Thảo Điền' },
  photos,
  favorites: ['b'],
  selections: [],
} as unknown as BookingDetail;

describe('DarkroomCull', () => {
  it('flags and rates from the keyboard, then moves on', async () => {
    const calls: [string, unknown][] = [];
    render(
      <DarkroomCull
        detail={detail}
        command={async (action, data) => {
          calls.push([action, data]);
          return {};
        }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Lọc IMG_b.jpg, khách thích' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lọc IMG_a.jpg' }));
    const dialog = screen.getByRole('dialog');
    await act(async () => {
      fireEvent.keyDown(dialog, { key: 'p' });
    });
    // Auto-advance: the next key lands on the second frame.
    expect(screen.getByText('2 / 3')).toBeTruthy();
    await act(async () => {
      fireEvent.keyDown(dialog, { key: '4' });
    });
    expect(screen.getByText('3 / 3')).toBeTruthy();
    await act(async () => {
      fireEvent.keyDown(dialog, { key: 'x' });
    });
    expect(calls).toEqual([
      ['photo_cull', { id: 'a', pick: 'pick' }],
      ['photo_cull', { id: 'b', rating: 4 }],
      ['photo_cull', { id: 'c', pick: 'reject' }],
    ]);
  });

  it('places the focal point where the photo is clicked', async () => {
    const calls: [string, unknown][] = [];
    const { container } = render(
      <DarkroomCull
        detail={detail}
        command={async (action, data) => {
          calls.push([action, data]);
          return {};
        }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Lọc IMG_a.jpg' }));
    fireEvent.click(screen.getByRole('button', { name: 'Đặt điểm giữ khi cắt' }));
    const frame = container.ownerDocument.querySelector<HTMLElement>('.loupe__frame')!;
    frame.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 300 }) as DOMRect;
    await act(async () => {
      fireEvent.click(frame, { clientX: 50, clientY: 60 });
    });
    expect(calls).toEqual([['photo_focal', { id: 'a', x: 25, y: 20 }]]);
  });
});
