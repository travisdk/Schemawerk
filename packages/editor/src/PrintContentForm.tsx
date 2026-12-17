// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { PAGE_FIELDS, type PageField } from '@schemawerk/core';
import { LevelFields } from './LevelFields';
import { t } from './messages';
import { CheckField, FieldGroup } from './PrintFields';
import type { PrintFormProps } from './PrintPaperForm';

function BandFields({
  band,
  setup,
  onChange,
}: PrintFormProps & { readonly band: 'header' | 'footer' }) {
  const toggle = (field: PageField, on: boolean) =>
    onChange({ [band]: PAGE_FIELDS.filter((f) => (f === field ? on : setup[band].includes(f))) });
  return (
    <FieldGroup legend={t(`print.${band}`)}>
      {PAGE_FIELDS.map((field) => (
        <CheckField
          key={field}
          label={t(`print.field.${field}`)}
          checked={setup[band].includes(field)}
          onChange={(on) => toggle(field, on)}
        />
      ))}
    </FieldGroup>
  );
}

/** Sidehoved, sidefod og hvad der kommer med. */
export function PrintContentForm(
  props: PrintFormProps & { readonly hasSelection: boolean; readonly levelled: boolean },
) {
  const { setup, onChange, hasSelection, levelled } = props;
  return (
    <>
      <BandFields band="header" setup={setup} onChange={onChange} />
      <BandFields band="footer" setup={setup} onChange={onChange} />
      {levelled && <LevelFields value={setup.levels} onChange={(levels) => onChange({ levels })} />}
      <FieldGroup legend={t('print.content')}>
        <CheckField
          label={t('print.selectionOnly')}
          checked={setup.selectionOnly && hasSelection}
          disabled={!hasSelection}
          onChange={(selectionOnly) => onChange({ selectionOnly })}
        />
        <CheckField
          label={t('print.keepTheme')}
          checked={setup.keepTheme}
          onChange={(keepTheme) => onChange({ keepTheme })}
        />
      </FieldGroup>
    </>
  );
}
