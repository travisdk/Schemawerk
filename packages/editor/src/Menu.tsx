import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

interface DropdownProps {
  readonly label: ReactNode;
  readonly title?: string;
  readonly disabled?: boolean;
  readonly popup: 'menu' | 'true';
  readonly align?: 'start' | 'end';
  readonly panelClassName?: string;
  readonly panelRole?: string;
  readonly panelLabel?: string;
  children(close: () => void): ReactNode;
}

/** Knap med et panel der lukker ved klik udenfor eller Escape. */
export function Dropdown(props: DropdownProps) {
  const {
    label,
    title,
    disabled,
    popup,
    align = 'start',
    panelClassName,
    panelRole,
    panelLabel,
    children,
  } = props;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div className="dmx-menu" ref={root}>
      <button
        type="button"
        className="dmx-button"
        aria-haspopup={popup}
        aria-expanded={open}
        aria-controls={panelId}
        title={title}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
        <span className="dmx-caret" aria-hidden="true" />
      </button>
      {open && !disabled && (
        <div
          className={`dmx-menu-list dmx-menu-${align} ${panelClassName ?? ''}`}
          role={panelRole}
          aria-label={panelLabel}
          id={panelId}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export interface MenuItem {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly disabled?: boolean;
  onSelect(): void;
}

interface MenuProps {
  readonly label: string;
  readonly title?: string;
  readonly items: readonly MenuItem[];
  readonly align?: 'start' | 'end';
  onClose?(): void;
}

/** Lille rullemenu. */
export function Menu({ label, title, items, align, onClose }: MenuProps) {
  return (
    <Dropdown
      label={label}
      {...(title ? { title } : {})}
      {...(align ? { align } : {})}
      popup="menu"
      panelRole="menu"
    >
      {(close) =>
        items.map((item) => (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            className="dmx-menu-item"
            disabled={item.disabled}
            onClick={() => {
              close();
              item.onSelect();
              onClose?.();
            }}
          >
            <span>{item.label}</span>
            {item.hint && <span className="dmx-menu-hint">{item.hint}</span>}
          </button>
        ))
      }
    </Dropdown>
  );
}
