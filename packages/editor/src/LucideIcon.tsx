// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useSyncExternalStore } from 'react';
import { cachedLucide, loadLucide, subscribeLucide } from './lucide-library';

/** Et Lucide-ikon ved navn. Viser en tom plads af samme størrelse til det er indlæst. */
export function LucideIcon({ name, size }: { readonly name: string; readonly size: number }) {
  useEffect(() => {
    void loadLucide(name);
  }, [name]);
  const mod = useSyncExternalStore(
    subscribeLucide,
    () => cachedLucide(name),
    () => null,
  );
  if (!mod)
    return (
      <span className="dmx-icon-pending" style={{ width: size, height: size }} aria-hidden="true" />
    );
  const Icon = mod.default;
  return <Icon size={size} aria-hidden="true" />;
}
