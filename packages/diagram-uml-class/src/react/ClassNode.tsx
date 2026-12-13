// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont } from '@schemawerk/core';
import type { DiagramNodeProps } from '@schemawerk/editor';
import { FieldForm, useClickedField, type FormValues } from '@schemawerk/uml-common/react';
import { classSpecOf, formatClassText, type ClassSpec } from '../class-text';
import { CLASS_STYLE, umlNodeData } from '../layout';
import { t } from '../messages';

/** Fjerner «» eller <<>> som brugeren selv har skrevet om stereotypen. */
const bareStereotype = (value: string) =>
  value
    .trim()
    .replace(/^(?:«|<<)\s*/, '')
    .replace(/\s*(?:»|>>)$/, '');

/** Linjer der ligner skillelinjer ("--") ville blive læst som afsnit; de udelades. */
const members = (items: readonly string[] | undefined) =>
  (items ?? []).filter((m) => !/^-{2,}$/.test(m));

function specFromForm(values: FormValues, current: ClassSpec): ClassSpec {
  const stereotype = bareStereotype(values.fields.stereotype ?? '');
  return {
    name: values.fields.name || current.name,
    stereotype: stereotype || null,
    attributes: members(values.lists.attributes),
    operations: members(values.lists.operations),
  };
}

export function ClassNode(props: DiagramNodeProps) {
  const { node, layout, selected, editing, onCommitText, onCancelEdit } = props;
  const clicked = useClickedField();
  const d = umlNodeData(layout);
  if (d.kind !== 'class') return null;
  const spec = classSpecOf(node);
  const memberStyle = {
    font: cssFont(CLASS_STYLE.member),
    lineHeight: `${CLASS_STYLE.memberLine}px`,
    padding: `${CLASS_STYLE.compartmentPaddingY}px ${CLASS_STYLE.paddingX}px`,
  };
  return (
    <div
      className={selected ? 'uml-class uml-class-selected' : 'uml-class'}
      data-kind="class"
      data-stereotype={d.stereotype ?? undefined}
      onPointerDownCapture={clicked.onPointerDownCapture}
    >
      <div
        className="uml-class-header"
        data-focus="field:name"
        style={{
          height: d.headerHeight,
          padding: `${CLASS_STYLE.headerPaddingY}px ${CLASS_STYLE.paddingX}px`,
        }}
      >
        {d.stereotypeLabel && (
          <div
            className="uml-stereotype"
            data-focus="field:stereotype"
            style={{
              font: cssFont(CLASS_STYLE.stereotype),
              lineHeight: `${CLASS_STYLE.stereotypeLine}px`,
            }}
          >
            «{d.stereotypeLabel}»
          </div>
        )}
        <div
          className="uml-class-name"
          style={{
            font: cssFont(CLASS_STYLE.name),
            lineHeight: `${CLASS_STYLE.nameLine}px`,
            fontStyle: d.italic ? 'italic' : undefined,
          }}
        >
          {d.name}
        </div>
      </div>
      <div
        className="uml-compartment"
        data-focus="list:attributes"
        style={{ height: d.attributesHeight, ...memberStyle }}
      >
        {d.attributes.map((a, i) => (
          <div key={i} className="uml-member" data-focus={`list:attributes:${i}`}>
            {a}
          </div>
        ))}
      </div>
      <div
        className="uml-compartment"
        data-focus="list:operations"
        style={{ height: d.operationsHeight, ...memberStyle }}
      >
        {d.operations.map((o, i) => (
          <div key={i} className="uml-member" data-focus={`list:operations:${i}`}>
            {o}
          </div>
        ))}
      </div>
      {editing && (
        <FieldForm
          title={t('form.title')}
          fields={[
            {
              id: 'stereotype',
              label: t('form.stereotype'),
              value: spec.stereotype ?? '',
              placeholder: t('form.stereotypePlaceholder'),
            },
            { id: 'name', label: t('form.name'), value: spec.name, primary: true },
          ]}
          lists={[
            {
              id: 'attributes',
              label: t('form.attributes'),
              itemLabel: t('form.attribute'),
              items: spec.attributes,
              placeholder: t('form.attributePlaceholder'),
            },
            {
              id: 'operations',
              label: t('form.operations'),
              itemLabel: t('form.operation'),
              items: spec.operations,
              placeholder: t('form.operationPlaceholder'),
            },
          ]}
          {...(clicked.recent() ? { focus: clicked.recent() } : {})}
          {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
          minWidth={Math.max(260, layout.width + 12)}
          onCommit={(values) => onCommitText(formatClassText(specFromForm(values, spec)))}
          onCancel={onCancelEdit}
        />
      )}
    </div>
  );
}
