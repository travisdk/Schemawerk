// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ComponentProps } from 'react';
import type { FieldForm } from '@schemawerk/diagram-common/react';
import type { ClassSpec } from '../class-text';
import { t } from '../messages';
import { classTypeHint, classTypeNotice } from './class-type-notice';

type FormProps = Pick<ComponentProps<typeof FieldForm>, 'fields' | 'lists' | 'notice'>;

/** Felterne og listerne i klasseformularen, med hjælp og advarsler til typerne. */
export function classFormProps(spec: ClassSpec, knownTypes: readonly string[]): FormProps {
  return {
    fields: [
      {
        id: 'stereotype',
        label: t('form.stereotype'),
        value: spec.stereotype ?? '',
        placeholder: t('form.stereotypePlaceholder'),
      },
      { id: 'name', label: t('form.name'), value: spec.name, primary: true },
    ],
    lists: [
      {
        id: 'attributes',
        label: t('form.attributes'),
        itemLabel: t('form.attribute'),
        items: spec.attributes,
        placeholder: t('form.attributePlaceholder'),
        hint: classTypeHint(),
      },
      {
        id: 'operations',
        label: t('form.operations'),
        itemLabel: t('form.operation'),
        items: spec.operations,
        placeholder: t('form.operationPlaceholder'),
      },
    ],
    notice: (values) => classTypeNotice(values.lists.attributes ?? [], knownTypes),
  };
}
