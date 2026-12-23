// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect } from 'react';

/** Tilpas til skærm når et nyt dokument indlæses, og når et andet niveau åbnes. */
export function useFitOnLoad(view: string, fit: (animate: boolean) => void): void {
  useEffect(() => {
    const id = requestAnimationFrame(() => fit(false));
    return () => cancelAnimationFrame(id);
  }, [view, fit]);
}
