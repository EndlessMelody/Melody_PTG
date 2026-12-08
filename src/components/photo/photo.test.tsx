// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ContactSheet } from './ContactSheet';
import { Filmstrip } from './Filmstrip';
import { Loupe, type LoupePhoto } from './Loupe';
import { Photo, TechLine, toggleMark } from './Photo';

beforeAll(() => {
  // jsdom has <dialog> but not its modal methods.
  HTMLDialogElement.prototype.showModal ||= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ||= function (this: HTMLDialogElement) {
    this.open = false;
  };
  Element.prototype.scrollIntoView ||= () => {};
});
afterEach(cleanup);

const photos: LoupePhoto[] = [1, 2, 3].map((n) => ({
  id: `p${n}`,
  src: `/p${n}.webp`,
  alt: `Ảnh ${n}`,
  width: n === 2 ? 6000 : 4000,
  height: n === 2 ? 4000 : 6000,
  filename: `IMG_${n}.jpg`,
  exif: { focal_length: 85, aperture: 2.8, exposure_time: 0.005, iso: 400 },
  marks: [],
}));

function Harness({ start = 0 }: { start?: number }) {
  const [index, setIndex] = useState(start);
  const [items, setItems] = useState(photos);
  const [closed, setClosed] = useState(false);
  if (closed) return <p>closed</p>;
  return (
    <Loupe
      title="Bộ ảnh"
      photos={items}
      index={index}
      onIndexChange={setIndex}
      onClose={() => setClosed(true)}
      actions={[
        { kind: 'favorite', key: 'f', label: 'Thích' },
        { kind: 'pick', key: 'p', label: 'Chọn' },
        { kind: 'reject', key: 'x', label: 'Loại' },
      ]}
      onToggleMark={(photo, kind) =>
        setItems((all) =>
          all.map((p) =>
            p.id === photo.id ? { ...p, marks: toggleMark(p.marks || [], kind) } : p,
          ),
        )
      }
    />
  );
}

describe('Photo', () => {
  it('reserves the frame from the stored size and falls back to 4:5', () => {
    const { container } = render(
      <>
        <Photo src="/a.webp" alt="A" width={6000} height={4000} color="#123456" />
        <Photo src="/b.webp" alt="B" />
      </>,
    );
    const [a, b] = container.querySelectorAll<HTMLElement>('.photo');
    expect(a!.style.aspectRatio).toBe('1.5 / 1');
    expect(a!.style.getPropertyValue('--photo-matte-color')).toBe('#123456');
    expect(b!.style.aspectRatio).toBe('0.8 / 1');
  });

  it('crops around the focal point only when asked', () => {
    render(
      <Photo src="/a.webp" alt="A" width={4000} height={6000} crop={1} focalX={30} focalY={20} />,
    );
    expect(screen.getByAltText('A').style.objectPosition).toBe('30% 20%');
  });
});

describe('TechLine', () => {
  it('shows filename, settings, camera and studio-time capture date', () => {
    render(
      <TechLine
        filename="IMG_0412.jpg"
        exif={{
          model: 'ILCE-7M4',
          lens: 'FE 85mm F1.8',
          focal_length: 85,
          aperture: 2.8,
          exposure_time: 0.005,
          iso: 400,
        }}
        takenAt="2026-11-14T08:30:05Z"
      />,
    );
    for (const text of [
      'IMG_0412.jpg',
      '85 mm',
      'ƒ/2.8',
      '1/200',
      'ISO 400',
      'ILCE-7M4, FE 85mm F1.8',
    ])
      expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getByText(/15:30/)).toBeTruthy();
  });

  it('renders nothing without data', () => {
    const { container } = render(<TechLine />);
    expect(container.innerHTML).toBe('');
  });
});

describe('toggleMark', () => {
  it('makes pick and reject exclusive and toggles the rest', () => {
    expect(toggleMark(['reject', 'favorite'], 'pick')).toEqual(['favorite', 'pick']);
    expect(toggleMark(['pick'], 'pick')).toEqual([]);
    expect(toggleMark(['pick'], 'uncertain')).toEqual(['pick', 'uncertain']);
  });
});

describe('Filmstrip', () => {
  it('moves the selection with arrow keys, Home and End', () => {
    const seen: number[] = [];
    function Strip() {
      const [active, setActive] = useState('p1');
      return (
        <Filmstrip
          label="Strip"
          items={photos}
          activeId={active}
          onSelect={(id, index) => {
            seen.push(index);
            setActive(id);
          }}
        />
      );
    }
    render(<Strip />);
    const options = screen.getAllByRole('option');
    expect(options[0]!.getAttribute('aria-selected')).toBe('true');
    expect(options[0]!.tabIndex).toBe(0);
    expect(options[1]!.tabIndex).toBe(-1);
    fireEvent.keyDown(options[0]!, { key: 'ArrowRight' });
    fireEvent.keyDown(screen.getAllByRole('option')[1]!, { key: 'End' });
    fireEvent.keyDown(screen.getAllByRole('option')[2]!, { key: 'ArrowRight' });
    fireEvent.keyDown(screen.getAllByRole('option')[2]!, { key: 'Home' });
    expect(seen).toEqual([1, 2, 2, 0]);
  });
});

describe('ContactSheet', () => {
  it('sizes frames by ratio and names marks for screen readers', () => {
    let opened = -1;
    render(
      <ContactSheet
        label="Sheet"
        items={[photos[0]!, { ...photos[1]!, marks: ['favorite'] }]}
        onOpen={(i) => (opened = i)}
      />,
    );
    const items = screen.getAllByRole('listitem');
    expect(items[1]!.style.getPropertyValue('--ratio')).toBe('1.5');
    fireEvent.click(screen.getByRole('button', { name: 'Mở Ảnh 2, Đã thích' }));
    expect(opened).toBe(1);
  });
});

describe('Loupe', () => {
  it('moves with arrow keys and keeps within the set', () => {
    render(<Harness />);
    const dialog = screen.getByRole('dialog');
    expect(screen.getByText('1 / 3')).toBeTruthy();
    fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
    expect(screen.getByText('1 / 3')).toBeTruthy();
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    expect(screen.getByText('2 / 3')).toBeTruthy();
    fireEvent.keyDown(dialog, { key: 'End' });
    expect(screen.getByText('3 / 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ảnh sau' })).toHaveProperty('disabled', true);
  });

  it('marks with keys and buttons, and draws only the new mark', () => {
    const { container } = render(<Harness />);
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'p' });
    const pick = screen.getByRole('button', { name: /Chọn/ });
    expect(pick.getAttribute('aria-pressed')).toBe('true');
    expect(
      container.querySelector('.loupe__frame .chinagraph--pick.chinagraph--draw'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Loại/ }));
    expect(pick.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: /Loại/ }).getAttribute('aria-pressed')).toBe('true');
    // Modified keys belong to the browser, not to marks.
    fireEvent.keyDown(dialog, { key: 'f', ctrlKey: true });
    expect(screen.getByRole('button', { name: /Thích/ }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('closes on Escape (dialog cancel)', () => {
    render(<Harness />);
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(screen.getByText('closed')).toBeTruthy();
  });
});
