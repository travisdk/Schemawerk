// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  ORIENTATIONS,
  PAGE_LIMITS,
  PAPER_IDS,
  SCALINGS,
  type Margins,
  type PageSetup,
} from '@schemawerk/core';
import { t } from './messages';
import { FieldGroup, NumberField, SelectField } from './PrintFields';

export interface PrintFormProps {
  readonly setup: PageSetup;
  readonly onChange: (change: Partial<PageSetup>) => void;
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

function PaperFields({ setup, onChange }: PrintFormProps) {
  return (
    <FieldGroup legend={t('print.paper')}>
      <SelectField
        label={t('print.paperSize')}
        value={setup.paper}
        options={PAPER_IDS.map((id) => [id, t(`print.paper.${id}`)] as const)}
        onChange={(paper) => onChange({ paper })}
      />
      <SelectField
        label={t('print.orientation')}
        value={setup.orientation}
        options={ORIENTATIONS.map((id) => [id, t(`print.orientation.${id}`)] as const)}
        onChange={(orientation) => onChange({ orientation })}
      />
      {setup.paper === 'custom' && (
        <>
          <NumberField
            label={t('print.width')}
            value={setup.customWidth}
            {...PAGE_LIMITS.paper}
            onChange={(customWidth) => onChange({ customWidth })}
          />
          <NumberField
            label={t('print.height')}
            value={setup.customHeight}
            {...PAGE_LIMITS.paper}
            onChange={(customHeight) => onChange({ customHeight })}
          />
        </>
      )}
    </FieldGroup>
  );
}

function MarginFields({ setup, onChange }: PrintFormProps) {
  const margin = (side: keyof Margins, value: number) =>
    onChange({ margins: { ...setup.margins, [side]: value } });
  return (
    <FieldGroup legend={t('print.margins')}>
      {SIDES.map((side) => (
        <NumberField
          key={side}
          label={t(`print.margin.${side}`)}
          value={setup.margins[side]}
          {...PAGE_LIMITS.margin}
          onChange={(value) => margin(side, value)}
        />
      ))}
    </FieldGroup>
  );
}

/** Papir, margener og skalering. */
export function PrintPaperForm(props: PrintFormProps) {
  const { setup, onChange } = props;
  return (
    <>
      <PaperFields {...props} />
      <MarginFields {...props} />
      <FieldGroup legend={t('print.scaling')}>
        <SelectField
          label={t('print.scale')}
          value={setup.scaling}
          options={SCALINGS.map((id) => [id, t(`print.scaling.${id}`)] as const)}
          onChange={(scaling) => onChange({ scaling })}
        />
        {setup.scaling === 'percent' && (
          <NumberField
            label={t('print.percent')}
            value={setup.percent}
            {...PAGE_LIMITS.percent}
            onChange={(percent) => onChange({ percent })}
          />
        )}
      </FieldGroup>
    </>
  );
}
