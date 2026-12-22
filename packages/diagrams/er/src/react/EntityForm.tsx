// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { FieldForm, type FormFocus } from '@schemawerk/diagram-common/react';
import { formatAttribute, type Attribute } from '../entity';
import { TYPE_EXAMPLES, unknownTypes } from '../data-types';
import { t } from '../messages';

export interface EntityFormProps {
  readonly name: string;
  readonly attributes: readonly Attribute[];
  readonly focus?: FormFocus;
  readonly initialText?: string;
  readonly minWidth: number;
  onCommit(text: string): void;
  onCancel(): void;
}

/**
 * Struktureret redigering af en entitet (som klassediagrammets formular):
 * navnet og én linje pr. attribut i formen `navn: type PK FK UQ NN = standard`.
 * Resultatet sendes som tekst (navn på første linje), som typens editText læser.
 */
export function EntityForm(props: EntityFormProps) {
  const { name, attributes, focus, initialText, minWidth, onCommit, onCancel } = props;
  return (
    <FieldForm
      title={t('form.title')}
      fields={[{ id: 'name', label: t('form.name'), value: name, primary: true }]}
      lists={[
        {
          id: 'attributes',
          label: `${t('form.attributes')} · ${t('form.help')}`,
          itemLabel: t('form.attribute'),
          items: attributes.map(formatAttribute),
          placeholder: t('form.attributePlaceholder'),
          hint: t('form.typeExamples', { types: TYPE_EXAMPLES.join(', ') }),
        },
      ]}
      notice={(values) => {
        const unknown = unknownTypes(values.lists.attributes ?? []);
        return unknown.length > 0
          ? unknown.map((type) => t('form.unknownType', { type })).join(' ')
          : null;
      }}
      {...(focus ? { focus } : {})}
      {...(initialText !== undefined ? { initialText } : {})}
      minWidth={minWidth}
      onCommit={(values) =>
        onCommit([values.fields.name || name, ...(values.lists.attributes ?? [])].join('\n'))
      }
      onCancel={onCancel}
    />
  );
}
