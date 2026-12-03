/*
 * Melody UI primitives (React). Styles: src/styles/system/components.css; tokens: system/tokens.css.
 * Each component renders one ui-* block and forwards native props, so callers keep full control of
 * ARIA, events and extra classes. Area look (portal / studio) comes from tokens, not from props.
 */
import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useRef,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react';

export const cx = (...names: Array<string | false | null | undefined>) =>
  names.filter(Boolean).join(' ');

/* ── Button ───────────────────────────────────────────────────────────── */
type ButtonLook = {
  variant?: 'primary' | 'quiet' | 'danger';
  wide?: boolean;
  /** Square icon-only button; pass an aria-label. */
  icon?: boolean;
};
type ButtonAsButton = ButtonLook & ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined };
type ButtonAsLink = ButtonLook & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };
export function Button(props: ButtonAsButton | ButtonAsLink) {
  const { variant = 'primary', wide, icon, className, ...rest } = props;
  const classes = cx(
    'ui-button',
    variant !== 'primary' && `ui-button--${variant}`,
    wide && 'ui-button--wide',
    icon && 'ui-button--icon',
    className,
  );
  if (rest.href !== undefined)
    return <a {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)} className={classes} />;
  const buttonProps = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return <button type="button" {...buttonProps} className={classes} />;
}

/* ── Card ─────────────────────────────────────────────────────────────── */
export function Card({
  as: Tag = 'div',
  flush,
  className,
  ...rest
}: HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'article' | 'aside' | 'li';
  flush?: boolean;
}) {
  return <Tag {...rest} className={cx('ui-card', flush && 'ui-card--flush', className)} />;
}

/* ── Badge ────────────────────────────────────────────────────────────── */
export type BadgeTone = 'neutral' | 'success' | 'warning' | 'accent' | 'danger';
export function Badge({
  tone = 'neutral',
  className,
  ...rest
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      {...rest}
      className={cx('ui-badge', tone !== 'neutral' && `ui-badge--${tone}`, className)}
    />
  );
}

/* ── Field ────────────────────────────────────────────────────────────── */
type ControlProps = {
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean | 'true' | 'false';
};
/** Wraps exactly one form control and wires its label, hint and error by id. */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactElement<ControlProps>;
}) {
  const auto = useId();
  const control = Children.only(children);
  const id = (isValidElement(control) && control.props.id) || `${auto}-control`;
  const hintId = hint ? `${auto}-hint` : undefined;
  const errorId = error ? `${auto}-error` : undefined;
  const describedBy =
    [control.props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cx('ui-field', className)}>
      <label className="ui-field__label" htmlFor={id}>
        {label}
      </label>
      {cloneElement(control, {
        id,
        'aria-describedby': describedBy,
        ...(error ? { 'aria-invalid': true } : {}),
      })}
      {hint ? (
        <small className="ui-field__hint" id={hintId}>
          {hint}
        </small>
      ) : null}
      {error ? (
        <small className="ui-field__error" id={errorId}>
          {error}
        </small>
      ) : null}
    </div>
  );
}

/* ── Notice ───────────────────────────────────────────────────────────── */
export function Notice({
  kind = 'info',
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { kind?: 'info' | 'error' | 'success' }) {
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      {...rest}
      className={cx('ui-notice', kind !== 'info' && `ui-notice--${kind}`, className)}
    />
  );
}

/* ── Empty state ──────────────────────────────────────────────────────── */
export function EmptyState({
  title,
  children,
  mark = '◎',
  action,
  headingLevel: Heading = 'h3',
}: {
  title: ReactNode;
  children?: ReactNode;
  mark?: ReactNode;
  action?: ReactNode;
  headingLevel?: 'h2' | 'h3' | 'h4';
}) {
  return (
    <div className="ui-empty">
      <span className="ui-empty__mark" aria-hidden="true">
        {mark}
      </span>
      <Heading className="ui-empty__title">{title}</Heading>
      {children ? <p className="ui-empty__body">{children}</p> : null}
      {action}
    </div>
  );
}

/* ── Tabs (WAI-ARIA tabs with arrow-key navigation) ───────────────────── */
export type TabItem = { id: string; label: ReactNode; count?: number };
export function Tabs({
  items,
  active,
  onChange,
  label,
  panelId,
  className,
}: {
  items: TabItem[];
  active: string;
  onChange: (id: string) => void;
  /** Accessible name of the tab list. */
  label: string;
  /** Returns the id of the panel a tab controls. */
  panelId?: (id: string) => string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const index = items.findIndex((item) => item.id === active);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
    onChange(items[next]!.id);
    ref.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }
  return (
    <div
      ref={ref}
      role="tablist"
      aria-label={label}
      className={cx('ui-tabs', className)}
      onKeyDown={onKeyDown}
    >
      {items.map((item) => {
        const selected = item.id === active;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            className="ui-tabs__tab"
            aria-selected={selected}
            aria-controls={panelId?.(item.id)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
          >
            {item.label}
            {item.count !== undefined ? <span className="ui-tabs__count">{item.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/* ── Dialog (modal, native <dialog>, focus returns to the opener) ─────── */
export function Dialog({
  title,
  eyebrow,
  onClose,
  sheet,
  closeLabel = 'Đóng',
  closeIcon = '×',
  className,
  children,
}: {
  title: string;
  eyebrow?: ReactNode;
  onClose: () => void;
  /** Slide-over panel on the right instead of a centred dialog. */
  sheet?: boolean;
  closeLabel?: string;
  closeIcon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={cx('ui-dialog', sheet && 'ui-dialog--sheet', className)}
      aria-labelledby={titleId}
      onCancel={onClose}
      onClose={onClose}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const outside =
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom;
        if (outside) onClose();
      }}
    >
      <header className="ui-dialog__header">
        <div>
          {eyebrow ? <p className="ui-eyebrow">{eyebrow}</p> : null}
          <h2 className="ui-dialog__title" id={titleId}>
            {title}
          </h2>
        </div>
        <Button variant="quiet" icon onClick={onClose} aria-label={`${closeLabel} ${title}`}>
          {closeIcon}
        </Button>
      </header>
      {children}
    </dialog>
  );
}

/* ── Workspace shell: header, scrolling body, sticky actions ──────────── */
export function Workspace({
  header,
  actions,
  className,
  children,
  label,
}: {
  header?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
  /** Accessible name for the scrolling region. */
  label?: string;
}) {
  return (
    <div className={cx('ui-workspace', className)}>
      {header ?? <span />}
      <div
        className="ui-workspace__body"
        // A named, focusable region lets keyboard users scroll the panel (WCAG 2.1.1).
        {...(label ? { role: 'region', 'aria-label': label, tabIndex: 0 } : {})}
      >
        {children}
      </div>
      {actions ? <div className="ui-workspace__actions">{actions}</div> : <span />}
    </div>
  );
}

export function Eyebrow({ className, ...rest }: HTMLAttributes<HTMLParagraphElement>) {
  return <p {...rest} className={cx('ui-eyebrow', className)} />;
}
