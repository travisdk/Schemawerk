// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

export interface DialogProps {
  /** Id på dialogens titel (aria-labelledby). */
  readonly labelledBy: string;
  /** Ekstra klasser ud over `dmx-dialog`. */
  readonly className?: string;
  /** Formular (fx indstillinger med Gem), ellers en almindelig div. */
  readonly as?: 'div' | 'form';
  readonly onClose: () => void;
  readonly onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  /** Ekstra tastehåndtering i dialogen (Escape og Tab håndteres altid af Dialog). */
  readonly onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
  readonly children: ReactNode;
}

const FOCUSABLE =
  'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * Modal dialog: backdrop, Escape lukker, Tab bliver i dialogen (fokusfælde),
 * og ved lukning får elementet der åbnede dialogen fokus tilbage.
 */
export function Dialog({
  labelledBy,
  className,
  as = 'div',
  onClose,
  onSubmit,
  onKeyDown,
  children,
}: DialogProps) {
  const panel = useRef<HTMLElement | null>(null);
  const closeRef = useRef(onClose);
  useLayoutEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  // Fokus ved åbning er stadig det der var aktivt før dialogen (børnenes effekter kører først).
  // Er åbneren væk ved lukning, bliver fokus hvor kaldet sætter det.
  useLayoutEffect(() => {
    const opener = document.activeElement;
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected && opener !== document.body)
        opener.focus({ preventScroll: true });
    };
  }, []);

  // Falder fokus uden for dialogen (fx ved klik på en knap bagved), flyttes det tilbage ind.
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    if (!el.contains(document.activeElement)) el.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    const onFocusIn = (e: FocusEvent) => {
      if (e.target instanceof Node && !el.contains(e.target))
        el.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, []);

  // Escape lukker, uanset hvor fokus er (også hvis en knap i dialogen er forsvundet).
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const trapTab = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab' || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items.at(-1);
    if (!first || !last) {
      e.preventDefault();
      return;
    }
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !panel.current.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !panel.current.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    trapTab(e);
    onKeyDown?.(e);
  };

  const classes = className ? `dmx-dialog ${className}` : 'dmx-dialog';
  const setPanel = (el: HTMLElement | null) => {
    panel.current = el;
  };
  return (
    <div className="dmx-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      {as === 'form' ? (
        <form
          ref={setPanel}
          className={classes}
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          onKeyDown={handleKeyDown}
          onSubmit={onSubmit}
        >
          {children}
        </form>
      ) : (
        <div
          ref={setPanel}
          className={classes}
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          onKeyDown={handleKeyDown}
        >
          {children}
        </div>
      )}
    </div>
  );
}
