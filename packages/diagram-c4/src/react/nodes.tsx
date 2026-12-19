// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CSSProperties } from 'react';
import { cssFont } from '@schemawerk/core';
import { LucideIcon, PlaceholderIcon, type DiagramNodeProps } from '@schemawerk/editor';
import { parseIconId } from '@schemawerk/icons';
import { BOX_STYLE, type BoxData } from '../measure';
import { c4NodeData, type BoundaryData, type LegendData } from '../layout';
import { paintFor } from '../paint';
import { t } from '../messages';
import { ElementEditor, BoundaryEditor } from './editors';

/** Farverne for begge temaer; stilarket vælger dem, der gælder. */
function paintStyle(d: BoxData): CSSProperties {
  const light = paintFor(d, 'light');
  const dark = paintFor(d, 'dark');
  return {
    '--c4-light-fill': light.fill,
    '--c4-light-line': light.line,
    '--c4-light-ink': light.ink,
    '--c4-dark-fill': dark.fill,
    '--c4-dark-line': dark.line,
    '--c4-dark-ink': dark.ink,
  } as CSSProperties;
}

function NodeIcon({ icon }: { readonly icon: string }) {
  const id = parseIconId(icon);
  return (
    <div className="c4-icon" data-icon={icon}>
      {id?.set === 'lucide' ? (
        <LucideIcon name={id.name} size={BOX_STYLE.icon} />
      ) : (
        <PlaceholderIcon size={BOX_STYLE.icon} />
      )}
    </div>
  );
}

/** Et element: navn med fed, [type: teknologi] og beskrivelsen, som C4 viser det. */
export function BoxNode(props: DiagramNodeProps) {
  const { node, layout, selected, editing } = props;
  const d = c4NodeData(layout);
  if (d.kind === 'boundary' || d.kind === 'legend') return null;
  const classes = [
    'c4-box',
    `c4-${d.kind}`,
    `c4-shape-${d.shape}`,
    d.external && 'c4-external',
    selected && 'c4-selected',
  ];
  return (
    <div
      className={classes.filter(Boolean).join(' ')}
      data-kind={d.kind}
      data-external={d.external ? 'true' : undefined}
      data-shape={d.shape}
      data-color={d.color ?? undefined}
      style={paintStyle(d)}
    >
      {editing ? (
        <ElementEditor {...props} />
      ) : (
        <>
          {d.icon && <NodeIcon icon={d.icon} />}
          <div
            className="c4-name"
            style={{ font: cssFont(BOX_STYLE.name), lineHeight: `${BOX_STYLE.nameLine}px` }}
          >
            {d.name.map((l, i) => (
              <div key={i}>{l}</div>
            ))}
          </div>
          <div
            className="c4-meta"
            style={{ font: cssFont(BOX_STYLE.meta), lineHeight: `${BOX_STYLE.metaLine}px` }}
          >
            {d.meta.map((l, i) => (
              <div key={i}>{l}</div>
            ))}
          </div>
          {d.note.length > 0 && (
            <div
              className="c4-note"
              title={String(node.data.description ?? '')}
              style={{ font: cssFont(BOX_STYLE.note), lineHeight: `${BOX_STYLE.noteLine}px` }}
            >
              {d.note.map((l, i) => (
                <div key={i}>{l}</div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** En grænse: en stiplet ramme; kun titlen og kanterne kan klikkes, resten lader klik gå igennem. */
export function BoundaryNode(props: DiagramNodeProps) {
  const { layout, selected, dropTarget, editing } = props;
  const d = c4NodeData(layout) as BoundaryData;
  if (d.kind !== 'boundary') return null;
  const classes = ['c4-boundary', selected && 'c4-selected', dropTarget && 'c4-boundary-drop'];
  return (
    <div
      className={classes.filter(Boolean).join(' ')}
      data-kind="boundary"
      data-boundary={d.boundaryKind}
    >
      <div className="c4-boundary-title dmx-hit" title={t('hint.boundary')}>
        {editing ? '' : d.title}
      </div>
      <div className="c4-boundary-edge c4-boundary-edge-left dmx-hit" />
      <div className="c4-boundary-edge c4-boundary-edge-right dmx-hit" />
      <div className="c4-boundary-edge c4-boundary-edge-bottom dmx-hit" />
      {editing && <BoundaryEditor {...props} />}
    </div>
  );
}

/** Forklaringen: de typer der vises på niveauet, med en farveprøve. */
export function LegendNode(props: DiagramNodeProps) {
  const d = c4NodeData(props.layout) as LegendData;
  if (d.kind !== 'legend') return null;
  return (
    <div className="c4-legend" data-testid="c4-legend">
      <div className="c4-legend-title">{t('legend.title')}</div>
      {d.items.map((item) => {
        const paint = paintFor(
          {
            kind: item.kind,
            external: item.external,
            shape: 'box',
            icon: null,
            name: [],
            meta: [],
            note: [],
            color: null,
          },
          'light',
        );
        return (
          <div key={`${item.kind}-${item.external}`} className="c4-legend-item">
            <span
              className="c4-swatch"
              style={{ background: paint.fill, borderColor: paint.line }}
            />
            {item.label}
          </div>
        );
      })}
    </div>
  );
}
