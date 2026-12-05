// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect } from 'react';

/** Når velkomstskærmen forlades, monteres lærredet; giv det fokus så tastaturet virker straks. */
export function useFocusAfterWelcome(welcome: boolean, refocus: () => void): void {
  useEffect(() => {
    if (welcome) return;
    const id = requestAnimationFrame(() => {
      if (!document.querySelector('[role="dialog"]')) refocus();
    });
    return () => cancelAnimationFrame(id);
  }, [welcome, refocus]);
}
