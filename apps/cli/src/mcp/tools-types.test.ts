// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { tempDirFactory } from '../testing/helpers';
import { allTools, callTool } from './server';

const tempDir = tempDirFactory();
let file: string;
beforeEach(() => {
  file = join(tempDir(), 'd.swerk');
});

function call(name: string, args: Record<string, unknown>) {
  const tool = allTools.find((t) => t.name === name);
  if (!tool) throw new Error(`no tool ${name}`);
  const result = callTool(tool, args);
  let json: any = null; // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!result.isError) {
    try {
      json = JSON.parse(result.text);
    } catch {
      json = result.text;
    }
  }
  return { ...result, json };
}
const ok = (name: string, args: Record<string, unknown>) => {
  const r = call(name, args);
  expect(r.isError, r.text).toBe(false);
  return r.json;
};

describe('ER-diagram', () => {
  it('opretter entiteter med attributter, relation og kardinalitet; eksporterer SQL', () => {
    ok('create_document', { path: file, type: 'er', title: 'Shop' });
    const { ids } = ok('add_elements', {
      path: file,
      elements: [
        { text: 'customers\nid: int PK\nname: varchar(100) NN' },
        { text: 'orders\nid: int PK\ncustomer_id: int FK NN' },
      ],
    });
    expect(ids).toHaveLength(2);
    const rel = ok('add_relations', {
      path: file,
      relations: [{ source: 'orders', target: 'customers' }],
    });
    ok('update_relations', {
      path: file,
      relations: [
        { id: rel.ids[0], sourceCardinality: 'zero-or-more', targetCardinality: 'zero-or-one' },
      ],
    });
    const read = ok('read_document', { path: file });
    expect(read.relations[0].properties).toMatchObject({
      sourceCardinality: 'zero-or-more',
      targetCardinality: 'zero-or-one',
    });
    const sql = ok('export_text', { path: file, format: 'sql-postgresql' });
    expect(sql).toContain('CREATE TABLE');
    expect(sql).toContain('customers');
    expect(ok('validate', { path: file }).valid).toBe(true);
    expect(ok('export_text', { path: file, format: 'mermaid' })).toContain('erDiagram');
  });

  it('import_text fra SQL giver tabeller og fremmednøgler', () => {
    const r = ok('import_text', {
      path: file,
      format: 'sql',
      text: 'CREATE TABLE a (id INT PRIMARY KEY); CREATE TABLE b (id INT PRIMARY KEY, a_id INT REFERENCES a(id));',
    });
    expect(r.counts).toEqual({ elements: 2, relations: 1, images: 0 });
  });

  it('en ukendt kardinalitet giver en fejl', () => {
    ok('create_document', { path: file, type: 'er' });
    ok('add_elements', { path: file, elements: [{ text: 'a' }, { text: 'b' }] });
    const rel = ok('add_relations', { path: file, relations: [{ source: 'a', target: 'b' }] });
    const r = call('update_relations', {
      path: file,
      relations: [{ id: rel.ids[0], sourceCardinality: 'many' }],
    });
    expect(r.isError).toBe(true);
    expect(r.text).toContain('cardinality');
  });
});

describe('mindmap', () => {
  it('tilføjer emner under rod og under et navngivet emne; farver og sletter', () => {
    ok('create_document', { path: file, type: 'mindmap' });
    const first = ok('add_elements', { path: file, elements: [{ text: 'Ideas', color: 'ocean' }] });
    const nested = ok('add_elements', {
      path: file,
      elements: [{ text: 'Deep', parent: 'Ideas' }],
    });
    expect(first.ids).toHaveLength(1);
    const read = ok('read_document', { path: file });
    expect(read.elements).toHaveLength(3);
    expect(read.relations).toHaveLength(2);
    expect(ok('export_text', { path: file, format: 'markdown' })).toContain('Deep');
    ok('remove_elements', { path: file, ids: [nested.ids[0]] });
    expect(ok('read_document', { path: file }).elements).toHaveLength(2);
  });

  it('afviser relationer (træet bygges med parent)', () => {
    ok('create_document', { path: file, type: 'mindmap' });
    const r = call('add_relations', { path: file, relations: [{ source: 'a', target: 'b' }] });
    expect(r.isError).toBe(true);
    expect(r.text).toContain('parent');
  });

  it('importerer en Markdown-oversigt', () => {
    const r = ok('import_text', {
      path: file,
      format: 'markdown',
      text: '# Root\n- A\n  - B\n- C',
    });
    expect(r.counts.elements).toBe(4);
  });
});

describe('øvrige diagramtyper', () => {
  it('tilstandsdiagram: tilstande og overgange', () => {
    ok('create_document', { path: file, type: 'uml-state' });
    const { ids } = ok('add_elements', {
      path: file,
      elements: [{ text: 'Idle' }, { text: 'Busy' }],
    });
    const rel = ok('add_relations', {
      path: file,
      relations: [{ source: ids[0], target: ids[1], label: 'start' }],
    });
    expect(rel.ids).toHaveLength(1);
    expect(ok('export_text', { path: file, format: 'mermaid' })).toContain('stateDiagram');
    ok('arrange', { path: file });
  });

  it('use case-diagram: aktør og use case', () => {
    ok('create_document', { path: file, type: 'uml-usecase' });
    const { ids } = ok('add_elements', {
      path: file,
      elements: [
        { kind: 'actor', text: 'Customer' },
        { kind: 'usecase', text: 'Pay' },
      ],
    });
    ok('add_relations', { path: file, relations: [{ source: ids[0], target: ids[1] }] });
    expect(ok('validate', { path: file }).valid).toBe(true);
  });

  it('aktivitetsdiagram: handlinger og flow', () => {
    ok('create_document', { path: file, type: 'uml-activity' });
    const { ids } = ok('add_elements', {
      path: file,
      elements: [{ text: 'Pack' }, { kind: 'decision' }],
    });
    ok('add_relations', { path: file, relations: [{ source: ids[0], target: ids[1] }] });
    ok('export_svg', { path: file });
  });

  it('sekvensdiagram: deltagere og beskeder', () => {
    ok('create_document', { path: file, type: 'uml-sequence' });
    const { ids } = ok('add_elements', {
      path: file,
      elements: [
        { kind: 'participant', text: 'Api' },
        { kind: 'participant', text: 'Db' },
      ],
    });
    const msg = ok('add_relations', {
      path: file,
      relations: [{ source: ids[0], target: ids[1], kind: 'uml.sync-message', label: 'query()' }],
    });
    expect(msg.ids).toHaveLength(1);
    expect(ok('export_text', { path: file, format: 'plantuml' })).toContain('query()');
    ok('update_relations', { path: file, relations: [{ id: msg.ids[0], label: 'select()' }] });
  });

  it('rapporterer den relationstype typen faktisk valgte', () => {
    ok('create_document', { path: file, type: 'uml-usecase' });
    const { ids } = ok('add_elements', {
      path: file,
      elements: [
        { kind: 'actor', text: 'A' },
        { kind: 'actor', text: 'B' },
      ],
    });
    const r = call('add_relations', {
      path: file,
      relations: [{ source: ids[0], target: ids[1], kind: 'uml.include' }],
    });
    expect(r.isError, r.text).toBe(false);
    expect(r.json.kinds[0]).not.toBe('uml.include');
  });
});

describe('Flowchart', () => {
  it('opretter, læser, retter, validerer og eksporterer gennem MCP-værktøjerne', () => {
    ok('create_document', { path: file, type: 'flowchart', title: 'Levering' });
    const { ids } = ok('add_elements', {
      path: file,
      elements: [
        { kind: 'lane-vertical', text: 'Lager' },
        { kind: 'database', text: 'Ordrer' },
      ],
    });
    ok('update_elements', { path: file, elements: [{ id: ids[1], text: 'Ordrebase' }] });
    const read = ok('read_document', { path: file });
    expect(JSON.stringify(read)).toContain('Ordrebase');
    expect(ok('validate', { path: file }).valid).toBe(true);
    expect(ok('export_text', { path: file, format: 'mermaid' })).toContain('Ordrebase');
    ok('remove_elements', { path: file, ids: [ids[1]] });
    expect(JSON.stringify(ok('read_document', { path: file }))).not.toContain('Ordrebase');
  });

  it('import_text læser et Mermaid-flowchart', () => {
    const r = ok('import_text', {
      path: file,
      format: 'mermaid-flowchart',
      text: 'flowchart TD\n a(["Start"]) --> b{"Ok?"}',
    });
    expect(r.counts).toEqual({ elements: 2, relations: 1, images: 0 });
  });
});
