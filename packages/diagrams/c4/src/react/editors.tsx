// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import { FieldForm, type FormValues } from '@schemawerk/diagram-common/react';
import { BOX_STYLE } from '../measure';
import { t } from '../messages';
import { descriptionOf, techOf } from '../model';
import { BOUNDARY_STYLE } from '../layout';

/** Formularens svar som den tekst `editElementText` læser (JSON med navn, teknologi og beskrivelse). */
export const elementText = (values: FormValues) =>
  JSON.stringify({
    name: values.fields.name ?? '',
    technology: values.fields.technology ?? '',
    description: values.lists.description ?? [],
  });

/** Navn, teknologi og beskrivelse i en formular: Enter gemmer, Escape fortryder, ↑↓ går mellem felterne. */
export function ElementEditor(props: DiagramNodeProps) {
  const { node, layout, editing, onCommitText, onCancelEdit } = props;
  const description = descriptionOf(node)
    .split('\n')
    .filter((line) => line.length > 0);
  return (
    <FieldForm
      title={t('form.title')}
      fields={[
        {
          id: 'name',
          label: t('form.name'),
          value: editing?.initialText ?? node.text,
          primary: true,
        },
        {
          id: 'technology',
          label: t('form.technology'),
          value: techOf(node),
          placeholder: t('form.technologyPlaceholder'),
        },
      ]}
      lists={[
        {
          id: 'description',
          label: t('form.description'),
          itemLabel: t('form.descriptionLine'),
          items: description,
          placeholder: t('form.description'),
        },
      ]}
      minWidth={Math.max(BOX_STYLE.minWidth, layout.width)}
      onCommit={(values) => onCommitText(elementText(values))}
      onCancel={onCancelEdit}
    />
  );
}

/** Navnet på en grænse direkte i rammen. */
export function BoundaryEditor(props: DiagramNodeProps) {
  const { node, layout, editing, onCommitText, onCancelEdit, onTabFromEdit } = props;
  if (!editing) return null;
  return (
    <div className="c4-boundary-editor">
      <NodeTextEditor
        text={node.text}
        {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
        font={BOUNDARY_STYLE.font}
        minWidth={Math.min(220, layout.width - 16)}
        align="left"
        label={t('node.boundaryTitle')}
        onCommit={onCommitText}
        onCancel={onCancelEdit}
        onTab={onTabFromEdit}
      />
    </div>
  );
}
