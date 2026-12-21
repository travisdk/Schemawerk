// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseDocument } from '@schemawerk/core';
import { tempDirFactory } from '../testing/helpers';
import { allTools, callTool } from './server';

const tempDir = tempDirFactory();
let dir: string;
let file: string;
beforeEach(() => {
  dir = tempDir();
  file = join(dir, 'd.swerk');
});

function call(name: string, args: Record<string, unknown>) {
  const tool = allTools.find((t) => t.name === name);
  if (!tool) throw new Error(`no tool ${name}`);
  const parsed = tool.schema ? args : args;
  const result = callTool(tool, parsed);
  return { ...result, json: result.isError ? null : tryJson(result.text) };
}
const tryJson = (text: string) => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

describe('værktøjer: oversigt', () => {
  it('har alle de ønskede værktøjer', () => {
    expect(allTools.map((t) => t.name).sort()).toEqual(
      [
        'add_elements',
        'add_relations',
        'arrange',
        'clear_icons',
        'clear_marker',
        'create_document',
        'export_pdf',
        'export_svg',
        'group_elements',
        'set_appearance',
        'set_icons',
        'set_image',
        'set_marker',
        'export_text',
        'import_code',
        'import_text',
        'list_diagram_types',
        'read_document',
        'remove_elements',
        'remove_relations',
        'update_elements',
        'update_relations',
        'validate',
      ].sort(),
    );
  });

  it('list_diagram_types viser typer, element- og relationstyper og formater', () => {
    const { json } = call('list_diagram_types', {});
    const ids = json.types.map((t: { id: string }) => t.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'mindmap',
        'uml-class',
        'uml-usecase',
        'uml-state',
        'uml-activity',
        'uml-sequence',
        'er',
      ]),
    );
    const cls = json.types.find((t: { id: string }) => t.id === 'uml-class');
    expect(cls.elementKinds).toContain('add-class');
    expect(cls.relationKinds).toContain('uml.generalization');
    expect(json.importFormats.map((f: { id: string }) => f.id)).toContain('sql');
  });
});

describe('værktøjer: klassediagram', () => {
  beforeEach(() => {
    call('create_document', { path: file, type: 'uml-class', title: 'Shop' });
  });

  it('create_document nægter at overskrive uden overwrite', () => {
    const again = call('create_document', { path: file, type: 'uml-class' });
    expect(again.isError).toBe(true);
    expect(again.text).toContain('overwrite');
    expect(
      call('create_document', { path: file, type: 'uml-class', overwrite: true }).isError,
    ).toBe(false);
  });

  it('create_document starter tomt for klasse- og ER-diagrammer, medmindre starter er sat', () => {
    expect(call('read_document', { path: file }).json.counts.elements).toBe(0);
    call('create_document', { path: file, type: 'er', overwrite: true, starter: true });
    expect(call('read_document', { path: file }).json.counts.elements).toBe(1);
  });

  it('create_document afviser en ukendt type med listen over gyldige', () => {
    const r = call('create_document', { path: join(dir, 'x.swerk'), type: 'nope' });
    expect(r.isError).toBe(true);
    expect(r.text).toContain('uml-class');
  });

  it('add_elements opretter klasser med indhold, og add_relations bruger navne', () => {
    const added = call('add_elements', {
      path: file,
      elements: [
        { kind: 'class', text: 'Animal\n--\n+ name: string\n--\n+ speak(): void' },
        { kind: 'add-class', text: '«interface»\nPet\n--\n--\n+ owner(): string' },
        { kind: 'add-note', text: 'Remember me' },
      ],
    });
    expect(added.isError).toBe(false);
    expect(added.json.ids).toHaveLength(3);
    const rel = call('add_relations', {
      path: file,
      relations: [{ source: 'Animal', target: 'Pet', kind: 'uml.realization' }],
    });
    expect(rel.isError).toBe(false);
    const read = call('read_document', { path: file });
    const animal = read.json.elements.find((e: { text: string }) => e.text === 'Animal');
    expect(animal.properties.attributes).toEqual(['+ name: string']);
    expect(read.json.relations).toHaveLength(1);
    expect(read.json.relations[0].type).toBe('uml.realization');
    expect(call('validate', { path: file }).json.valid).toBe(true);
  });

  it('read_document i tekstformat er kompakt', () => {
    call('add_elements', { path: file, elements: [{ text: 'A' }, { text: 'B' }] });
    const { text } = call('read_document', { path: file, format: 'text' });
    expect(text).toContain('Shop (uml-class)');
    expect(text.split('\n').filter((l) => l.startsWith('element'))).toHaveLength(2);
  });

  it('update_elements ændrer tekst, position og relation', () => {
    const { json } = call('add_elements', { path: file, elements: [{ text: 'A' }, { text: 'B' }] });
    const [a, b] = json.ids;
    const up = call('update_elements', {
      path: file,
      elements: [
        { id: a, text: 'Alpha\n--\n+ x: int' },
        { id: b, position: { x: 500, y: 300 } },
      ],
    });
    expect(up.isError).toBe(false);
    const read = call('read_document', { path: file }).json;
    expect(read.elements.find((e: { id: string }) => e.id === a).text).toBe('Alpha');
    // Positioner rundes til rasteret (4 px).
    expect(read.elements.find((e: { id: string }) => e.id === b).position).toEqual({
      x: 504,
      y: 304,
    });
    const rel = call('add_relations', {
      path: file,
      relations: [{ source: 'Alpha', target: b, kind: 'uml.association' }],
    });
    const edge = rel.json.ids[0];
    const upd = call('update_relations', {
      path: file,
      relations: [
        { id: edge, kind: 'uml.composition', label: 'has', sourceLabel: '1', targetLabel: '0..*' },
      ],
    });
    expect(upd.isError).toBe(false);
    const after = call('read_document', { path: file }).json.relations[0];
    expect(after.type).toBe('uml.composition');
    expect(after.properties).toMatchObject({ label: 'has', sourceLabel: '1', targetLabel: '0..*' });
  });

  it('remove_elements tager relationerne med; remove_relations fjerner kun kanten', () => {
    const { json } = call('add_elements', {
      path: file,
      elements: [{ text: 'A' }, { text: 'B' }, { text: 'C' }],
    });
    const [a, b, c] = json.ids;
    const rels = call('add_relations', {
      path: file,
      relations: [
        { source: a, target: b },
        { source: b, target: c },
      ],
    }).json.ids;
    expect(call('remove_relations', { path: file, ids: [rels[0]] }).isError).toBe(false);
    expect(call('read_document', { path: file }).json.relations).toHaveLength(1);
    expect(call('remove_elements', { path: file, ids: ['B'] }).isError).toBe(false);
    const read = call('read_document', { path: file }).json;
    expect(read.relations).toHaveLength(0);
    expect(read.elements.map((e: { text: string }) => e.text)).not.toContain('B');
  });

  it('arrange flytter elementerne og skriver filen', () => {
    call('add_elements', { path: file, elements: [{ text: 'A' }, { text: 'B' }, { text: 'C' }] });
    expect(call('arrange', { path: file }).isError).toBe(false);
    expect(call('validate', { path: file }).json.valid).toBe(true);
  });

  it('eksporterer Mermaid, PlantUML og SVG', () => {
    call('add_elements', { path: file, elements: [{ text: 'Zebra' }] });
    expect(call('export_text', { path: file, format: 'mermaid' }).text).toContain('class Zebra');
    expect(call('export_text', { path: file, format: 'plantuml' }).text).toContain('@startuml');
    expect(call('export_svg', { path: file }).text).toContain('<svg');
    expect(call('export_svg', { path: file, theme: 'dark' }).text).toContain('Zebra');
  });

  it('import_text opretter en fil fra Mermaid', () => {
    const target = join(dir, 'm.swerk');
    const r = call('import_text', {
      path: target,
      format: 'mermaid-class',
      text: 'classDiagram\n  Animal <|-- Dog',
    });
    expect(r.isError).toBe(false);
    expect(r.json.counts).toEqual({ elements: 2, relations: 1, images: 0 });
    expect(
      call('import_text', { path: target, format: 'mermaid-class', text: 'classDiagram' }).isError,
    ).toBe(true);
  });
});

describe('værktøjer: fejl AI kan rette sig efter', () => {
  beforeEach(() => {
    call('create_document', { path: file, type: 'uml-class' });
  });

  it('ukendt elementtype nævner de gyldige', () => {
    const r = call('add_elements', { path: file, elements: [{ kind: 'banana' }] });
    expect(r.isError).toBe(true);
    expect(r.text).toContain('add-class');
  });

  it('en fejl midt i et parti efterlader filen urørt', () => {
    const before = readFileSync(file, 'utf8');
    const r = call('add_elements', {
      path: file,
      elements: [{ text: 'Fine' }, { kind: 'banana' }],
    });
    expect(r.isError).toBe(true);
    expect(r.text).toContain('#2');
    expect(r.text).toContain('Nothing was changed');
    expect(readFileSync(file, 'utf8')).toBe(before);
  });

  it('en etiket på en relation uden etiketter afvises med en forklaring', () => {
    call('add_elements', { path: file, elements: [{ text: 'A' }, { text: 'B' }] });
    const r = call('add_relations', {
      path: file,
      relations: [{ source: 'A', target: 'B', kind: 'uml.generalization', label: 'is a' }],
    });
    expect(r.isError).toBe(true);
    expect(r.text).toContain('cannot have a label');
  });

  it('ukendt id i relation og ukendt relationstype giver forslag', () => {
    call('add_elements', { path: file, elements: [{ text: 'Real' }] });
    const missing = call('add_relations', {
      path: file,
      relations: [{ source: 'Ghost', target: 'Real' }],
    });
    expect(missing.isError).toBe(true);
    expect(missing.text).toContain('Ghost');
    const kind = call('add_relations', {
      path: file,
      relations: [{ source: 'Real', target: 'Real', kind: 'friendship' }],
    });
    expect(kind.isError).toBe(true);
    expect(kind.text).toContain('uml.association');
  });

  it('flertydigt navn kræver et id', () => {
    call('add_elements', { path: file, elements: [{ text: 'Twin' }, { text: 'Twin' }] });
    const r = call('update_elements', { path: file, elements: [{ id: 'Twin', text: 'X' }] });
    expect(r.isError).toBe(true);
    expect(r.text).toContain('several');
  });

  it('en ukendt farve og en ukendt fil forklares', () => {
    const color = call('add_elements', { path: file, elements: [{ text: 'A', color: 'red' }] });
    expect(color.isError).toBe(true);
    expect(color.text).toContain('color');
    const gone = call('read_document', { path: join(dir, 'nope.swerk') });
    expect(gone.isError).toBe(true);
    expect(gone.text).toContain('not found');
  });

  it('en ødelagt fil forklares uden at blive overskrevet', () => {
    writeFileSync(file, '{ not json');
    const r = call('add_elements', { path: file, elements: [{ text: 'A' }] });
    expect(r.isError).toBe(true);
    expect(r.text).toContain('not a valid Schemawerk file');
    expect(readFileSync(file, 'utf8')).toBe('{ not json');
  });

  it('skriver atomisk: ingen midlertidige filer bliver liggende', () => {
    call('add_elements', { path: file, elements: [{ text: 'A' }] });
    expect(readdirSync(dir)).toEqual(['d.swerk']);
    expect(parseDocument(readFileSync(file, 'utf8')).ok).toBe(true);
  });

  it('ukendt eksportformat og importformat nævner de gyldige', () => {
    expect(call('export_text', { path: file, format: 'docx' }).text).toContain('mermaid');
    expect(
      call('import_text', { path: join(dir, 'z.swerk'), format: 'docx', text: '' }).text,
    ).toContain('sql');
  });
});
