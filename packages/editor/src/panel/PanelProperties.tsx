// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { SidePanelSpec } from '@schemawerk/core';
import { t } from '../messages';
import { PanelFieldView } from './PanelFieldView';
import { useEditorContext } from './useEditorContext';

/** Felterne for de markerede elementer; ændringer gælder dem alle på én gang. */
export function PanelProperties({ spec }: { readonly spec: SidePanelSpec }) {
  const ctx = useEditorContext();
  const ids = ctx.selected ?? [];
  const title = spec.propertiesTitle ?? t('panel.properties');
  if (ids.length === 0) {
    return (
      <>
        {!spec.nothingSelected && <h3>{title}</h3>}
        <p className="dmx-panel-hint">{spec.nothingSelected ?? t('panel.nothingSelected')}</p>
      </>
    );
  }
  const fields = spec.properties(ctx, ids);
  return (
    <div className="dmx-panel-form" data-testid="panel-properties">
      <h3>{title}</h3>
      {fields.length === 0 && <p className="dmx-panel-hint">{t('panel.noFields')}</p>}
      {fields.map((field) => (
        // Nøglen skifter med markeringen, så et halvskrevet felt ikke følger med til et andet element.
        <PanelFieldView key={`${ids.join()}:${field.id}`} field={field} />
      ))}
    </div>
  );
}
