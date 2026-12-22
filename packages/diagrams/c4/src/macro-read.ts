// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Læser makroer (C4-PlantUML og Mermaid C4) til et TextDiagram. Ukendte linjer samles i én advarsel.
import type { BoundaryKind } from './constants';
import { BOUNDARIES, ELEMENTS, RELATIONS, type ElementSpec } from './macro-specs';
import type { TextDiagram, TextItem, TextRelation } from './text-model';

/** Argumenterne i et kald, med anførselstegn og komma i strenge respekteret. */
export function callArgs(inner: string): string[] {
  const out: string[] = [];
  let current = '';
  let quoted = false;
  for (const ch of inner) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) {
      out.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim() !== '' || out.length > 0) out.push(current.trim());
  return out.map((value) => {
    const stripped =
      value.length >= 2 && value.startsWith('"') && value.endsWith('"')
        ? value.slice(1, -1)
        : value;
    return stripped.replace(/#quot;/g, '"');
  });
}

export interface MacroRead {
  readonly diagram: TextDiagram;
  readonly warnings: {
    readonly kind: 'skipped' | 'shape' | 'unclosed';
    readonly lines: string[];
  }[];
}

interface Frame {
  readonly alias: string;
  readonly kind: BoundaryKind;
  readonly name: string;
  readonly items: TextItem[];
}

const CALL = /^([A-Za-z_][A-Za-z0-9_]*)\s*\((.*)\)\s*(\{)?$/;
const SKIPPED_PREFIX = /^(!include\s+<C4\/|'|%%|\/\/)/;
const HEADER = /^(@(start|end)uml|C4(Context|Container|Component))$/;

const toKind = (value: string | undefined): BoundaryKind => {
  const kind = (value ?? '').toLowerCase();
  return kind === 'system' || kind === 'container' ? kind : 'enterprise';
};

/** Tilstanden under læsningen: grænserne der er åbne, og det der er samlet indtil nu. */
class Reader {
  readonly root: Frame = { alias: '', kind: 'enterprise', name: '', items: [] };
  readonly stack: Frame[] = [this.root];
  readonly relations: TextRelation[] = [];
  readonly skipped: string[] = [];
  readonly shapes: string[] = [];
  title = '';
  legend = false;
  unclosed = 0;

  get frame(): Frame {
    return this.stack[this.stack.length - 1] ?? this.root;
  }

  add(item: TextItem) {
    this.frame.items.push(item);
  }

  close(): void {
    const frame = this.stack.length > 1 ? this.stack.pop() : undefined;
    if (!frame) return;
    this.add({
      tag: 'boundary',
      alias: frame.alias,
      kind: frame.kind,
      name: frame.name,
      items: frame.items,
    });
  }

  element(spec: ElementSpec, values: string[]) {
    const alias = values[0] ?? '';
    if (spec.droppedShape) this.shapes.push(`${alias} (${spec.droppedShape})`);
    const withTech = spec.kind === 'container' || spec.kind === 'component';
    this.add({
      tag: 'element',
      kind: spec.kind,
      alias,
      name: values[1] ?? '',
      technology: withTech ? (values[2] ?? '') : '',
      description: withTech ? (values[3] ?? '') : (values[2] ?? ''),
      external: spec.external,
      shape: spec.shape,
    });
  }

  boundary(kind: BoundaryKind, values: string[], open: boolean) {
    const frame = { alias: values[0] ?? '', kind, name: values[1] ?? '', items: [] };
    if (open) this.stack.push(frame);
    else this.add({ tag: 'boundary', ...frame });
  }

  relation(both: boolean, values: string[]) {
    this.relations.push({
      from: values[0] ?? '',
      to: values[1] ?? '',
      label: values[2] ?? '',
      technology: values[3] ?? '',
      both,
      plain: false,
    });
  }

  /** En linje: returnerer false hvis den ikke er en makro, vi kender. */
  line(line: string): boolean {
    if (SKIPPED_PREFIX.test(line) || HEADER.test(line)) return true;
    const title = /^title:?\s+(.+)$/.exec(line);
    if (title) {
      this.title = (title[1] ?? '').replace(/^"|"$/g, '').trim();
      return true;
    }
    if (line === 'SHOW_LEGEND()' || line === 'SHOW_LEGEND') {
      this.legend = true;
      return true;
    }
    if (line === '}') {
      if (this.stack.length > 1) this.close();
      else this.skipped.push(line);
      return true;
    }
    const call = CALL.exec(line);
    if (!call) return false;
    this.call(call[1] ?? '', callArgs(call[2] ?? ''), Boolean(call[3]));
    return true;
  }

  call(macro: string, values: string[], open: boolean) {
    const spec = ELEMENTS[macro];
    const kind = BOUNDARIES[macro] ?? (macro === 'Boundary' ? toKind(values[2]) : undefined);
    const both = RELATIONS[macro];
    if (spec) this.element(spec, values);
    else if (kind) this.boundary(kind, values, open);
    else if (both !== undefined) this.relation(both, values);
    else this.skipped.push(`${macro}(...)`);
  }

  finish(): MacroRead {
    while (this.stack.length > 1) {
      this.close();
      this.unclosed++;
    }
    const warnings: MacroRead['warnings'] = [];
    if (this.skipped.length) warnings.push({ kind: 'skipped', lines: this.skipped });
    if (this.shapes.length) warnings.push({ kind: 'shape', lines: this.shapes });
    if (this.unclosed) warnings.push({ kind: 'unclosed', lines: [String(this.unclosed)] });
    return {
      diagram: {
        title: this.title,
        legend: this.legend,
        items: this.root.items,
        relations: this.relations,
      },
      warnings,
    };
  }
}

/** Læser linjerne; ukendte linjer gemmes til en advarsel, og en grænse uden } lukkes til sidst. */
export function readMacros(lines: readonly string[]): MacroRead {
  const reader = new Reader();
  for (const raw of lines) {
    const line = raw.trim();
    if (line && !reader.line(line)) reader.skipped.push(line);
  }
  return reader.finish();
}
