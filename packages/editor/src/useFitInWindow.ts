// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useLayoutEffect, useRef } from 'react';

const MARGIN = 8;

/** Holder et åbent panel i vinduet: højden går højst til bunden, og stikker det ud til siden, skubbes det ind. */
export function useFitInWindow(open: boolean) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const fit = () => {
      const el = panel.current;
      if (!el) return;
      // offsetTop er upåvirket af åbningsanimationen, modsat getBoundingClientRect.
      const top = (el.offsetParent?.getBoundingClientRect().top ?? 0) + el.offsetTop;
      const left = (el.offsetParent?.getBoundingClientRect().left ?? 0) + el.offsetLeft;
      const inside = Math.max(MARGIN, Math.min(left, window.innerWidth - el.offsetWidth - MARGIN));
      el.style.translate = `${inside - left}px 0`;
      el.style.maxHeight = `${Math.max(120, window.innerHeight - top - MARGIN)}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [open]);
  return panel;
}
