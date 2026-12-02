// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  MARKER_CATEGORIES,
  markerCategoryLabel,
  markerLabel,
  type MarkerCategory,
} from '@schemawerk/core';
import { MarkerGlyph } from './MarkerGlyph';
import { t } from './messages';

/** En række i markørfanen: knapperne for én kategori (og en knap der fjerner kategorien fra de markerede). */
export function MarkerRow({
  category,
  highlighting,
  highlight,
  hasTarget,
  onPick,
  onClear,
}: {
  readonly category: MarkerCategory;
  /** Fremhævningstilstand: knapperne markerer i stedet for at sætte. */
  readonly highlighting: boolean;
  readonly highlight: string | null;
  readonly hasTarget: boolean;
  onPick(markerId: string): void;
  onClear(category: MarkerCategory): void;
}) {
  const label = markerCategoryLabel(category);
  return (
    <div className="dmx-marker-row" role="group" aria-label={label}>
      <span className="dmx-marker-row-label">{label}</span>
      <div className="dmx-marker-buttons">
        {MARKER_CATEGORIES[category].map((value) => {
          const id = `${category}:${value}`;
          return (
            <button
              key={id}
              type="button"
              className="dmx-marker-button"
              aria-label={markerLabel(id)}
              aria-pressed={highlighting ? highlight === id : undefined}
              title={markerLabel(id)}
              disabled={!highlighting && !hasTarget}
              onClick={() => onPick(id)}
            >
              <MarkerGlyph id={id} />
            </button>
          );
        })}
        {!highlighting && (
          <button
            type="button"
            className="dmx-button dmx-marker-clear"
            aria-label={t('icons.removeCategory', { category: label })}
            disabled={!hasTarget}
            onClick={() => onClear(category)}
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}
