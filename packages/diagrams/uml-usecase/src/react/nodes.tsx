// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont } from '@schemawerk/core';
import { NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import { ACTOR_STYLE, SYSTEM_STYLE, USECASE_STYLE, useCaseNodeData } from '../layout';
import { actorFigurePath, actorHead } from '../svg';
import { t } from '../messages';

function Editor(props: DiagramNodeProps & { readonly font: { size: number; weight: number } }) {
  const { node, layout, editing, font, onCommitText, onCancelEdit, onTabFromEdit } = props;
  if (!editing) return null;
  return (
    <div className="uc-editor">
      <NodeTextEditor
        text={node.text}
        {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
        font={font}
        minWidth={Math.max(140, layout.width)}
        align="center"
        label={t('node.name')}
        onCommit={onCommitText}
        onCancel={onCancelEdit}
        onTab={onTabFromEdit}
      />
    </div>
  );
}

export function ActorNode(props: DiagramNodeProps) {
  const { layout, selected } = props;
  const d = useCaseNodeData(layout);
  if (d.kind !== 'actor') return null;
  const cx = layout.width / 2;
  return (
    <div className={selected ? 'uc-actor uc-selected' : 'uc-actor'} data-kind="actor">
      <svg className="uc-figure" width={layout.width} height={d.figure + 2} aria-hidden="true">
        <circle cx={cx} cy={actorHead(d.figure)} r={actorHead(d.figure)} />
        <path d={actorFigurePath(cx, 0, d.figure)} />
      </svg>
      <div
        className="uc-actor-name"
        style={{
          font: cssFont(ACTOR_STYLE.font),
          lineHeight: `${ACTOR_STYLE.line}px`,
          top: d.figure + ACTOR_STYLE.gap,
        }}
      >
        {d.lines.map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </div>
      <Editor {...props} font={ACTOR_STYLE.font} />
    </div>
  );
}

export function UseCaseNode(props: DiagramNodeProps) {
  const { layout, selected } = props;
  const d = useCaseNodeData(layout);
  if (d.kind !== 'usecase') return null;
  return (
    <div className={selected ? 'uc-usecase uc-selected' : 'uc-usecase'} data-kind="usecase">
      <div
        className="uc-usecase-text"
        style={{ font: cssFont(USECASE_STYLE.font), lineHeight: `${USECASE_STYLE.line}px` }}
      >
        {d.lines.map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </div>
      <Editor {...props} font={USECASE_STYLE.font} />
    </div>
  );
}

/** Systemgrænsen: kun titlen og kanten kan klikkes; resten lader klik gå igennem. */
export function SystemNode(props: DiagramNodeProps) {
  const { layout, selected, dropTarget } = props;
  const d = useCaseNodeData(layout);
  if (d.kind !== 'system') return null;
  return (
    <div
      className={['uc-system', selected && 'uc-system-selected', dropTarget && 'uc-system-drop']
        .filter(Boolean)
        .join(' ')}
      data-kind="system"
    >
      <div
        className="uc-system-title dmx-hit"
        title={t('node.dragSystem')}
        style={{ font: cssFont(SYSTEM_STYLE.font), height: SYSTEM_STYLE.title }}
      >
        {d.title}
      </div>
      <div className="uc-system-edge uc-system-edge-left dmx-hit" />
      <div className="uc-system-edge uc-system-edge-right dmx-hit" />
      <div className="uc-system-edge uc-system-edge-bottom dmx-hit" />
      {d.members === 0 && <div className="uc-system-empty">{t('node.systemEmpty')}</div>}
      <Editor {...props} font={SYSTEM_STYLE.font} />
    </div>
  );
}
