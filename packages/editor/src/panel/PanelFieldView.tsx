// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { PanelField } from '@schemawerk/core';
import { PanelColorField } from './PanelColorField';
import { PanelIconField } from './PanelIconField';
import { CheckboxField, NumberField, SelectField, TextField } from './PanelInputs';
import { LinkList, ToggleGroup } from './PanelExtras';

/** Ét felt i panelet, tegnet efter dets slags. */
export function PanelFieldView({ field }: { readonly field: PanelField }) {
  switch (field.kind) {
    case 'text':
    case 'multiline':
      return <TextField field={field} />;
    case 'number':
    case 'range':
      return <NumberField field={field} />;
    case 'select':
      return <SelectField field={field} />;
    case 'checkbox':
      return <CheckboxField field={field} />;
    case 'color':
      return <PanelColorField field={field} />;
    case 'icon':
      return <PanelIconField field={field} />;
    case 'toggles':
      return <ToggleGroup field={field} />;
    case 'links':
      return <LinkList field={field} />;
    case 'heading':
      return <h3>{field.text}</h3>;
    case 'hint':
      return <p className="dmx-panel-hint">{field.text}</p>;
  }
}
