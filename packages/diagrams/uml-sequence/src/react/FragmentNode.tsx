// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont } from '@schemawerk/core';
import { NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import { fragmentData, SEQ_STYLE } from '../layout';
import { fragmentTabPath } from '../svg';
import { t } from '../messages';

/**
 * Kombineret fragment (ramme) eller en else-gren i et. Rammen lader klik gå
 * igennem til beskederne; kun fanen og betingelsen kan klikkes.
 */
export function FragmentNode(props: DiagramNodeProps) {
  const { node, layout, selected, editing, onCommitText, onCancelEdit, onTabFromEdit } = props;
  const d = fragmentData(layout);
  const fragment = d.kind === 'fragment';
  const guardLeft = fragment ? d.tabWidth + 8 : 8;
  const classes = ['seq-frame', fragment ? 'seq-fragment' : 'seq-else'];
  if (selected) classes.push('seq-frame-selected');
  return (
    <div className={classes.join(' ')} data-kind={d.kind} data-operator={d.operator}>
      {fragment && (
        <svg
          className="seq-tab dmx-hit"
          width={d.tabWidth + 1}
          height={SEQ_STYLE.tabHeight + 1}
          aria-label={t('node.frameLabel', { operator: d.operator })}
        >
          <path d={fragmentTabPath(0.5, 0.5, d.tabWidth)} />
          <text
            x={8.5}
            y={SEQ_STYLE.tabHeight / 2 + 0.5}
            style={{ font: cssFont(SEQ_STYLE.frameFont) }}
          >
            {d.operator}
          </text>
        </svg>
      )}
      <div
        className={d.guard ? 'seq-guard dmx-hit' : 'seq-guard seq-guard-empty dmx-hit'}
        style={{ left: guardLeft, height: SEQ_STYLE.tabHeight, font: cssFont(SEQ_STYLE.guardFont) }}
        title={d.named ? t('node.editNameTitle') : t('node.editConditionTitle')}
      >
        {d.guard ? (d.named ? d.guard : `[${d.guard}]`) : fragment ? '' : '[else]'}
      </div>
      {editing && (
        <div className="seq-frame-editor" style={{ left: guardLeft }}>
          <NodeTextEditor
            text={node.text}
            {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
            font={SEQ_STYLE.guardFont}
            minWidth={160}
            align="left"
            label={d.named ? t('node.name') : t('node.condition')}
            onCommit={onCommitText}
            onCancel={onCancelEdit}
            onTab={onTabFromEdit}
          />
        </div>
      )}
    </div>
  );
}
