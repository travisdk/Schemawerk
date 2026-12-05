// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useState } from 'react';

/**
 * Værdien, når den har stået stille i `delay` ms. Bruges til det der må halte lidt efter, så det
 * ikke tegnes midt i en række hurtige ændringer.
 */
export function useSettledValue<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(() => value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}
