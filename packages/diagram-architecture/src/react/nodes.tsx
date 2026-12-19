// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CSSProperties } from 'react';
import { cssFont } from '@schemawerk/core';
import { LucideIcon, PlaceholderIcon, type DiagramNodeProps } from '@schemawerk/editor';
import { parseIconId } from '@schemawerk/icons';
import { colorOf, colorPaint } from '../colors';
import { archNodeData } from '../layout';
import { COMPONENT_STYLE } from '../measure';
import { t } from '../messages';
import { ZONE_STYLE } from '../zones';
import { ElementEditor, ZoneEditor } from './editors';

/** Farverne for begge temaer; stilarket vælger dem, der gælder. */
function paintStyle(color: string | null): CSSProperties {
  const id = colorOf(color);
  if (!id) return {};
  const light = colorPaint(id, 'light');
  const dark = colorPaint(id, 'dark');
  return {
    '--arch-light-line': light.line,
    '--arch-light-fill': light.fill,
    '--arch-dark-line': dark.line,
    '--arch-dark-fill': dark.fill,
  } as CSSProperties;
}

function NodeIcon({ icon }: { readonly icon: string }) {
  const id = parseIconId(icon);
  return (
    <div className="arch-icon" data-icon={icon}>
      {id?.set === 'lucide' ? (
        <LucideIcon name={id.name} size={COMPONENT_STYLE.icon} />
      ) : (
        <PlaceholderIcon size={COMPONENT_STYLE.icon} />
      )}
    </div>
  );
}

export function ComponentNode(props: DiagramNodeProps) {
  const { node, layout, selected, editing } = props;
  const d = archNodeData(layout);
  if (d.kind === 'zone') return null;
  if (d.kind === 'junction')
    return <div className={selected ? 'arch-junction arch-selected' : 'arch-junction'} />;
  const classes = ['arch-node', d.kind === 'person' && 'arch-person', selected && 'arch-selected'];
  return (
    <div
      className={classes.filter(Boolean).join(' ')}
      data-kind={d.kind}
      data-color={d.color ?? undefined}
      style={paintStyle(d.color)}
    >
      {editing ? (
        <ElementEditor {...props} />
      ) : (
        <>
          {d.icon && <NodeIcon icon={d.icon} />}
          <div
            className="arch-name"
            style={{
              font: cssFont(COMPONENT_STYLE.name),
              lineHeight: `${COMPONENT_STYLE.nameLine}px`,
            }}
          >
            {d.name.map((l, i) => (
              <div key={i}>{l}</div>
            ))}
          </div>
          {d.note.length > 0 && (
            <div
              className="arch-note"
              title={String(node.data.description ?? '')}
              style={{
                font: cssFont(COMPONENT_STYLE.note),
                lineHeight: `${COMPONENT_STYLE.noteLine}px`,
              }}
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

/** Zonen: kun titlen og kanten kan klikkes; resten lader klik gå igennem. */
export function ZoneNode(props: DiagramNodeProps) {
  const { layout, selected, dropTarget, editing } = props;
  const d = archNodeData(layout);
  if (d.kind !== 'zone') return null;
  const classes = ['arch-zone', selected && 'arch-selected', dropTarget && 'arch-zone-drop'];
  return (
    <div
      className={classes.filter(Boolean).join(' ')}
      data-kind="zone"
      data-color={d.color ?? undefined}
      style={paintStyle(d.color)}
    >
      <div
        className="arch-zone-title dmx-hit"
        title={t('node.dragZone')}
        style={{ font: cssFont(ZONE_STYLE.font), height: ZONE_STYLE.title }}
      >
        {editing ? '' : d.title}
      </div>
      <div className="arch-zone-edge arch-zone-edge-left dmx-hit" />
      <div className="arch-zone-edge arch-zone-edge-right dmx-hit" />
      <div className="arch-zone-edge arch-zone-edge-bottom dmx-hit" />
      {d.members === 0 && <div className="arch-zone-empty">{t('node.zoneEmpty')}</div>}
      {editing && <ZoneEditor {...props} />}
    </div>
  );
}
