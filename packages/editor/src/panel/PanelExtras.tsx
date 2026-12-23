// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { PanelField } from '@schemawerk/core';
import { useEditorStore } from '../context';
import { useWrite } from './useFieldWriter';

type FieldOf<K extends PanelField['kind']> = Extract<PanelField, { kind: K }>;

/** Til/fra-knapper på en række (fx fed, kursiv og justering). */
export function ToggleGroup({ field }: { readonly field: FieldOf<'toggles'> }) {
  const write = useWrite();
  return (
    <div className="dmx-panel-buttons" role="group" aria-label={field.label}>
      {field.items.map((item) => (
        <button
          key={item.id}
          type="button"
          {...(item.pressed === undefined ? {} : { 'aria-pressed': item.pressed })}
          aria-label={item.label}
          title={item.label}
          onClick={() => write(item.write)}
        >
          {item.glyph}
        </button>
      ))}
    </div>
  );
}

/** Henvisninger til andre steder i dokumentet (fx kilderne til en afledt relation). */
export function LinkList({ field }: { readonly field: FieldOf<'links'> }) {
  const store = useEditorStore();
  return (
    <div className="dmx-panel-links">
      <p className="dmx-panel-hint">{field.text}</p>
      <ul>
        {field.items.map((item) => (
          <li key={item.id}>
            <span>{item.text}</span>
            <button
              type="button"
              className="dmx-panel-button"
              onClick={() => store.getState().dispatch(item.effect)}
            >
              {item.link}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
