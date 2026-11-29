// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MenuEntry, type MenuItem } from './Menu';

export interface ContextMenuProps {
  /** Klientkoordinater hvor menuen åbnes. */
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly items: readonly MenuItem[];
  onClose(): void;
}

const MARGIN = 8;

/**
 * Højreklikmenu: åbner ved musen (holdes inden for vinduet), ↑/↓/Home/End
 * flytter mellem punkterne, Enter vælger, Escape eller klik udenfor lukker.
 */
export function ContextMenu({ x, y, label, items, onClose }: ContextMenuProps) {
  const menu = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });

  // Hold menuen inden for vinduet.
  useLayoutEffect(() => {
    const el = menu.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    setPosition({
      left: Math.max(MARGIN, Math.min(x, window.innerWidth - width - MARGIN)),
      top: Math.max(MARGIN, Math.min(y, window.innerHeight - height - MARGIN)),
    });
    el.querySelector<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)')?.focus();
  }, [x, y]);

  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) onClose();
    };
    const onBlur = () => onClose();
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('wheel', onBlur, { passive: true });
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onBlur);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('wheel', onBlur);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onBlur);
    };
  }, [onClose]);

  const move = (delta: number | 'first' | 'last') => {
    const entries = [
      ...(menu.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)') ??
        []),
    ];
    if (entries.length === 0) return;
    const current = entries.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      delta === 'first'
        ? 0
        : delta === 'last'
          ? entries.length - 1
          : (current + delta + entries.length) % entries.length;
    entries[next]?.focus();
  };

  return (
    <div
      ref={menu}
      className="dmx-menu-list dmx-context-menu"
      role="menu"
      aria-label={label}
      style={{ left: position.left, top: position.top }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        // Editorens globale genveje må ikke reagere, mens menuen er åben.
        e.stopPropagation();
        if (e.key === 'Escape' || e.key === 'Tab') {
          e.preventDefault();
          onClose();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          move(1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          move(-1);
        } else if (e.key === 'Home') {
          e.preventDefault();
          move('first');
        } else if (e.key === 'End') {
          e.preventDefault();
          move('last');
        }
      }}
    >
      {items.map((item) => (
        <MenuEntry
          key={item.id}
          item={item}
          {...(item.checked !== undefined ? { radio: true } : {})}
          onClick={() => {
            onClose();
            item.onSelect();
          }}
        />
      ))}
    </div>
  );
}
