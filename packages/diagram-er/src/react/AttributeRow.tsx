// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont } from '@schemawerk/core';
import type { Attribute } from '../entity';
import { ENTITY_STYLE, keyBadge, shownName } from '../layout';

/** Én attribut: nøglemærke (PK/FK), navn (med ? hvis valgfri) og type til højre. */
export function AttributeRow({ attribute: a, index }: { attribute: Attribute; index: number }) {
  const nameFont = a.pk ? { ...ENTITY_STYLE.attribute, weight: 600 } : ENTITY_STYLE.attribute;
  return (
    <div
      className="er-attribute"
      data-focus={`list:attributes:${index}`}
      data-pk={a.pk ? 'true' : undefined}
      style={{ height: ENTITY_STYLE.row, padding: `0 ${ENTITY_STYLE.paddingX}px` }}
    >
      <span
        className="er-key"
        style={{ width: ENTITY_STYLE.keyColumn, font: cssFont(ENTITY_STYLE.key) }}
      >
        {keyBadge(a)}
      </span>
      <span className="er-name" style={{ font: cssFont(nameFont) }}>
        {shownName(a)}
      </span>
      <span className="er-type" style={{ font: cssFont(ENTITY_STYLE.type) }}>
        {a.type}
      </span>
    </div>
  );
}
