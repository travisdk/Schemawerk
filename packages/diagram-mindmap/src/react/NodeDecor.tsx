// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { parseIcon } from '@schemawerk/core';
import { LucideIcon, MarkerGlyph } from '@schemawerk/editor';
import { DECOR_SIZE, type DecorItem } from '../decor';

/** Ikoner og markører foran et emnes tekst (på samme linje som den første tekstlinje). */
export function DecorRow({ items }: { readonly items: readonly DecorItem[] }) {
  return (
    <span className="mm-decor">
      {items.map((item, i) => (
        <DecorGlyph key={`${i}-${item.kind === 'marker' ? item.id : item.ref}`} item={item} />
      ))}
    </span>
  );
}

function DecorGlyph({ item }: { readonly item: DecorItem }) {
  if (item.kind === 'marker') return <MarkerGlyph id={item.id} size={DECOR_SIZE} />;
  if (item.name) return <LucideIcon name={item.name} size={DECOR_SIZE} />;
  const icon = parseIcon(item.ref);
  return (
    <span className="mm-emoji" aria-hidden="true">
      {icon?.kind === 'emoji' ? icon.text : ''}
    </span>
  );
}
