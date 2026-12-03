import { useEffect, useRef, type ReactNode } from 'react';
export default function DetailPanel({
  children,
  onClose,
}: {
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="p-detail-panel"
      aria-label="Chi tiết booking"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="p-panel-top">
        <button className="p-button p-button--quiet" onClick={onClose}>
          Về danh sách booking
        </button>
      </div>
      {children}
    </dialog>
  );
}
