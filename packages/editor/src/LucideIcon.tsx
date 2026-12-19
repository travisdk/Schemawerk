// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useSyncExternalStore } from 'react';
import { PLACEHOLDER_MARKUP } from '@schemawerk/icons';
import { cachedLucide, isUnknownLucide, loadLucide, subscribeLucide } from './lucide-library';

/** Et Lucide-ikon ved navn. Tom plads til det er indlæst; et neutralt tegn hvis navnet ikke findes. */
export function LucideIcon({ name, size }: { readonly name: string; readonly size: number }) {
  useEffect(() => {
    void loadLucide(name);
  }, [name]);
  const state = useSyncExternalStore(
    subscribeLucide,
    () => cachedLucide(name) ?? (isUnknownLucide(name) ? 'unknown' : null),
    () => null,
  );
  if (state === 'unknown') return <PlaceholderIcon size={size} />;
  if (!state)
    return (
      <span className="dmx-icon-pending" style={{ width: size, height: size }} aria-hidden="true" />
    );
  const Icon = state.default;
  return <Icon size={size} aria-hidden="true" />;
}

/** Det neutrale tegn for et ikon, der ikke kan vises. */
export function PlaceholderIcon({ size }: { readonly size: number }) {
  return (
    <svg
      data-testid="icon-placeholder"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: PLACEHOLDER_MARKUP }}
    />
  );
}
