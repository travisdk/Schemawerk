import { useEffect, useId, useRef, useState } from 'react';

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

/** Lille rullemenu med tastatur- og klik-udenfor-lukning. */
export function Menu({ label, title, items, align = 'start', onClose }: MenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();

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
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        title={title}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
        <span className="dmx-caret" aria-hidden="true" />
      </button>
      {open && (
        <div className={`dmx-menu-list dmx-menu-${align}`} role="menu" id={menuId}>
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className="dmx-menu-item"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onSelect();
                onClose?.();
              }}
            >
              <span>{item.label}</span>
              {item.hint && <span className="dmx-menu-hint">{item.hint}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
