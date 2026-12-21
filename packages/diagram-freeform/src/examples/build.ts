// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  patchNodes,
  type Command,
  type DiagramDocument,
  type JsonValue,
} from '@schemawerk/core';
import type { ShapeId } from '@schemawerk/shapes';
import { setAppearance, type Appearance } from '../appearance';
import { addIcon, addLine, addShape, addTextBox } from '../commands';
import { FREEFORM_TYPE_ID, type EndKind, type LineKind } from '../constants';

/** Byggeren af et eksempel: hvert trin lægges oven på dokumentet, så id'er og placeringer er faste. */
class Builder {
  doc: DiagramDocument;
  constructor(title: string) {
    this.doc = createDocument({
      id: 'example',
      diagramType: FREEFORM_TYPE_ID,
      title,
      now: '2026-01-01T00:00:00.000Z',
    });
  }
  private run(command: Command | null) {
    if (command) this.doc = command.apply(this.doc).doc;
  }
  shape(
    id: string,
    shape: ShapeId,
    text: string,
    x: number,
    y: number,
    size: { width: number; height: number },
    look: Appearance = {},
  ) {
    this.run(addShape(shape, text, { x, y }, id).command);
    this.run(patchNodes(new Map([[id, { width: size.width, height: size.height }]])));
    if (Object.keys(look).length > 0) this.run(setAppearance(this.doc, [id], look));
  }
  text(id: string, text: string, x: number, y: number, look: Appearance = {}) {
    this.run(addTextBox(text, { x, y }, id).command);
    if (Object.keys(look).length > 0) this.run(setAppearance(this.doc, [id], look));
  }
  icon(id: string, icon: string, x: number, y: number, size = 56, look: Appearance = {}) {
    this.run(addIcon(icon, { x, y }, size, id).command);
    if (Object.keys(look).length > 0) this.run(setAppearance(this.doc, [id], look));
  }
  line(
    id: string,
    from: string | { x: number; y: number },
    to: string | { x: number; y: number },
    options: {
      kind?: LineKind;
      start?: EndKind;
      end?: EndKind;
      label?: string;
      via?: { x: number; y: number }[];
      look?: Appearance;
    } = {},
  ) {
    const end = (v: string | { x: number; y: number }) =>
      typeof v === 'string' ? { node: v } : { at: v };
    const data: Record<string, JsonValue> = {
      kind: options.kind ?? 'straight',
      sourceEnd: options.start ?? 'none',
      targetEnd: options.end ?? 'arrow',
      ...(options.label ? { label: options.label } : {}),
      ...(options.via ? { via: options.via } : {}),
    };
    const result = addLine(this.doc, end(from), end(to), data, id);
    if (!result) throw new Error(`Linjen ${id} kunne ikke oprettes`);
    this.run(result.command);
    if (options.look) this.run(setAppearance(this.doc, [id], options.look));
  }
}

export interface NetworkTexts {
  readonly title: string;
  readonly internet: string;
  readonly router: string;
  readonly server: string;
  readonly database: string;
  readonly laptop: string;
  readonly desktop: string;
  readonly office: string;
}

/** En simpel netværkstegning med ikoner: internet, router, server, database og to computere. */
export function buildNetwork(x: NetworkTexts): DiagramDocument {
  const b = new Builder(x.title);
  b.text('title', x.office, 16, 0, { fontSize: 20, bold: true });
  b.icon('internet', 'lucide:globe', 256, 64, 64, { stroke: 'blue' });
  b.text('t-internet', x.internet, 264, 136);
  b.icon('router', 'lucide:router', 256, 232, 64, { stroke: 'teal' });
  b.text('t-router', x.router, 264, 304);
  b.icon('server', 'lucide:server', 96, 408, 64, { stroke: 'green' });
  b.text('t-server', x.server, 104, 480);
  b.icon('database', 'lucide:database', 96, 568, 64, { stroke: 'amber' });
  b.text('t-database', x.database, 96, 640);
  b.icon('laptop', 'lucide:laptop', 416, 408, 64, { stroke: 'purple' });
  b.text('t-laptop', x.laptop, 424, 480);
  b.icon('desktop', 'lucide:monitor', 576, 408, 64, { stroke: 'purple' });
  b.text('t-desktop', x.desktop, 576, 480);
  b.line('l-net', 'internet', 'router', {
    kind: 'straight',
    end: 'none',
    look: { strokeWidth: 2 },
  });
  b.line('l-server', 'router', 'server', {
    kind: 'orthogonal',
    end: 'none',
    look: { strokeWidth: 2 },
  });
  b.line('l-laptop', 'router', 'laptop', {
    kind: 'orthogonal',
    end: 'none',
    look: { strokeWidth: 2, dash: 'dashed' },
  });
  b.line('l-desktop', 'router', 'desktop', {
    kind: 'orthogonal',
    end: 'none',
    look: { strokeWidth: 2 },
  });
  b.line('l-db', 'server', 'database', { kind: 'straight', end: 'none', look: { strokeWidth: 2 } });
  return b.doc;
}

export interface ProcessTexts {
  readonly title: string;
  readonly subtitle: string;
  readonly receive: string;
  readonly check: string;
  readonly approve: string;
  readonly register: string;
  readonly archive: string;
  readonly notify: string;
  readonly note: string;
  readonly yes: string;
  readonly no: string;
  readonly legend: string;
}

/** En procesoversigt med figurer, frie linjer, tekstbokse og farver. */
/** Titel, undertitel og stregen under dem. */
function processHeading(b: Builder, x: ProcessTexts): void {
  b.text('title', x.title, 0, 0, { fontSize: 24, bold: true });
  b.text('subtitle', x.subtitle, 0, 64, { fontSize: 14, italic: true, stroke: 'blue' });
  b.line(
    'underline',
    { x: 0, y: 136 },
    { x: 360, y: 136 },
    { end: 'none', look: { stroke: '#2f6fb0', strokeWidth: 3 } },
  );
}

/** Noten og forklaringen nederst. */
function processNotes(b: Builder, x: ProcessTexts): void {
  b.text('note', x.note, 0, 544, { fill: '#fdf6dc', stroke: '#d4b04f', fontSize: 12 });
  b.text('legend', x.legend, 0, 472, { fontSize: 12, stroke: 'blue' });
}

function processShapes(b: Builder, x: ProcessTexts): void {
  const box = { width: 160, height: 64 };
  b.shape('receive', 'rounded-rectangle', x.receive, 0, 176, box, { fill: 'blue', stroke: 'blue' });
  b.shape(
    'check',
    'decision',
    x.check,
    224,
    160,
    { width: 176, height: 96 },
    { fill: 'amber', stroke: 'amber' },
  );
  b.shape('approve', 'rounded-rectangle', x.approve, 480, 176, box, {
    fill: 'green',
    stroke: 'green',
  });
  b.shape(
    'register',
    'database',
    x.register,
    480,
    344,
    { width: 160, height: 88 },
    { fill: '#ece8f6', stroke: '#6c4f9e' },
  );
  b.shape(
    'notify',
    'document',
    x.notify,
    224,
    344,
    { width: 160, height: 72 },
    { fill: 'teal', stroke: 'teal' },
  );
  b.shape(
    'archive',
    'ellipse',
    x.archive,
    0,
    344,
    { width: 160, height: 72 },
    { fill: 'red', stroke: 'red', opacity: 0.85 },
  );
}

export function buildProcess(x: ProcessTexts): DiagramDocument {
  const b = new Builder(x.title);
  processHeading(b, x);
  processShapes(b, x);
  b.line('l1', 'receive', 'check', { kind: 'straight' });
  b.line('l2', 'check', 'approve', { kind: 'straight', label: x.yes });
  b.line('l3', 'check', 'notify', { kind: 'curved', label: x.no, look: { dash: 'dashed' } });
  b.line('l4', 'approve', 'register', { kind: 'orthogonal', end: 'arrow', start: 'circle' });
  b.line('l5', 'notify', 'archive', {
    kind: 'curved',
    end: 'open-arrow',
    look: { dash: 'dotted', strokeWidth: 2 },
  });
  processNotes(b, x);
  return b.doc;
}
