// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { FieldForm, type FormFocus } from '@schemawerk/diagram-common/react';
import { formatStateText } from '../commands';
import { t } from '../messages';

export interface StateFormProps {
  readonly name: string;
  readonly activities: readonly string[];
  readonly minWidth: number;
  readonly focus?: FormFocus;
  readonly initialText?: string;
  /** Får den formaterede tekst (navn og aktiviteter) når redigeringen godkendes. */
  onCommit(text: string): void;
  onCancel(): void;
}

/** Redigering af en tilstand: navnet og én linje pr. aktivitet, med hjælpeteksten for formatet. */
export function StateForm(props: StateFormProps) {
  const { name, activities, minWidth, focus, initialText, onCommit, onCancel } = props;
  return (
    <FieldForm
      title={t('form.title')}
      fields={[{ id: 'name', label: t('form.name'), value: name, primary: true }]}
      lists={[
        {
          id: 'activities',
          label: t('form.activities'),
          itemLabel: t('form.activity'),
          items: activities,
          placeholder: t('form.activityPlaceholder'),
          hint: t('form.activityHint'),
        },
      ]}
      {...(focus ? { focus } : {})}
      {...(initialText !== undefined ? { initialText } : {})}
      minWidth={minWidth}
      onCommit={(values) =>
        onCommit(
          formatStateText({
            name: values.fields.name || name,
            activities: (values.lists.activities ?? []).filter((a) => !/^-{2,}$/.test(a)),
          }),
        )
      }
      onCancel={onCancel}
    />
  );
}
