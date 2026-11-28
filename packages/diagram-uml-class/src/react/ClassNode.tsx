import { cssFont } from '@diagrammix/core';
import { NodeTextEditor, type DiagramNodeProps } from '@diagrammix/editor';
import { classSpecOf, formatClassText } from '../class-text';
import { CLASS_STYLE, umlNodeData } from '../layout';

function nameRange(text: string, hasStereotype: boolean): [number, number] {
  const lines = text.split('\n');
  const start = hasStereotype ? (lines[0]?.length ?? 0) + 1 : 0;
  const name = lines[hasStereotype ? 1 : 0] ?? '';
  return [start, start + name.length];
}

export function ClassNode(props: DiagramNodeProps) {
  const { node, layout, selected, editing, onCommitText, onCancelEdit, onTabFromEdit } = props;
  const d = umlNodeData(layout);
  if (d.kind !== 'class') return null;
  const text = formatClassText(classSpecOf(node));
  const memberStyle = {
    font: cssFont(CLASS_STYLE.member),
    lineHeight: `${CLASS_STYLE.memberLine}px`,
    padding: `${CLASS_STYLE.compartmentPaddingY}px ${CLASS_STYLE.paddingX}px`,
  };
  return (
    <div className={selected ? 'uml-class uml-class-selected' : 'uml-class'} data-kind="class">
      <div
        className="uml-class-header"
        style={{
          height: d.headerHeight,
          padding: `${CLASS_STYLE.headerPaddingY}px ${CLASS_STYLE.paddingX}px`,
        }}
      >
        {d.stereotype && (
          <div
            className="uml-stereotype"
            style={{
              font: cssFont(CLASS_STYLE.stereotype),
              lineHeight: `${CLASS_STYLE.stereotypeLine}px`,
            }}
          >
            «{d.stereotype}»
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
      <div className="uml-compartment" style={{ height: d.attributesHeight, ...memberStyle }}>
        {d.attributes.map((a, i) => (
          <div key={i} className="uml-member">
            {a}
          </div>
        ))}
      </div>
      <div className="uml-compartment" style={{ height: d.operationsHeight, ...memberStyle }}>
        {d.operations.map((o, i) => (
          <div key={i} className="uml-member">
            {o}
          </div>
        ))}
      </div>
      {editing && (
        <div className="uml-editor">
          <NodeTextEditor
            text={text}
            {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
            multiline
            selectRange={nameRange(text, Boolean(d.stereotype))}
            label="Klasse"
            font={CLASS_STYLE.member}
            minWidth={Math.max(220, layout.width)}
            onCommit={onCommitText}
            onCancel={onCancelEdit}
            onTab={onTabFromEdit}
          />
          <div className="uml-editor-help">
            Linjer med «--» adskiller navn, attributter og operationer · Ctrl+Enter gemmer
          </div>
        </div>
      )}
    </div>
  );
}
