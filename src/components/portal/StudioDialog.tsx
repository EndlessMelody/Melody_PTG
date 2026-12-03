import { useEffect, useRef, type ReactNode } from 'react';
import StudioIcon from './StudioIcon';

export default function StudioDialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    ref.current?.showModal();
    return () => {
      ref.current?.close();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="studio-utility-dialog"
      aria-label={title}
      onCancel={close}
      onClose={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
          )
            close();
        }
      }}
    >
      <header>
        <div>
          <p className="p-eyebrow">MELODY / STUDIO DESK</p>
          <h2>{title}</h2>
        </div>
        <button
          type="button"
          className="studio-icon-button"
          onClick={close}
          aria-label={`Đóng ${title}`}
        >
          <StudioIcon name="close" />
        </button>
      </header>
      {children}
    </dialog>
  );
}
