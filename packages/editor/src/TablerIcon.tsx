// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useState } from 'react';
import { iconMarkup } from '@schemawerk/core';
import { PlaceholderIcon } from './LucideIcon';
import { cachedTabler, loadTabler, type TablerNode } from './tabler-library';

/** Et Tabler-ikon (outline) ved navn. Tom plads til det er indlæst; et neutralt tegn hvis navnet ikke findes. */
export function TablerIcon({ name, size }: { readonly name: string; readonly size: number }) {
  const [node, setNode] = useState<TablerNode | 'unknown' | null>(() => cachedTabler(name));
  useEffect(() => {
    let alive = true;
    void loadTabler(name).then((found) => alive && setNode(found ?? 'unknown'));
    return () => {
      alive = false;
    };
  }, [name]);
  if (node === 'unknown') return <PlaceholderIcon size={size} />;
  if (!node)
    return (
      <span className="dmx-icon-pending" style={{ width: size, height: size }} aria-hidden="true" />
    );
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: iconMarkup(node) }}
    />
  );
}
