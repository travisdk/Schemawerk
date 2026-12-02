// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { readDocumentFile } from '../ops';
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
  const result = callTool(tool, args);
  return { ...result, json: result.isError ? null : tryJson(result.text) };
}
const tryJson = (text: string) => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

/** Et mind map med én rod og to grene; teksterne bruges til at finde dem. */
function newMindMap() {
  expect(call('create_document', { path: file, type: 'mindmap', title: 'Plan' }).isError).toBe(
    false,
  );
  expect(
    call('add_elements', {
      path: file,
      elements: [
        { kind: 'add-child', text: 'Barn', parent: 'Central idea' },
        { kind: 'add-child', text: 'Andet', parent: 'Central idea' },
      ],
    }).isError,
  ).toBe(false);
}

function markersOf(text: string): string[] | undefined {
  const doc = readDocumentFile(file);
  return doc.nodes.find((n) => n.text === text)?.data.markers as string[] | undefined;
}

describe('ikoner og markører som værktøjer', () => {
  it('set_marker sætter en markør, og den erstatter den ældre i samme kategori', () => {
    newMindMap();
    const first = call('set_marker', { path: file, nodes: ['Barn'], marker: 'priority:2' });
    expect(first.isError).toBe(false);
    expect(first.json).toMatchObject({ action: 'set marker', changed: true });
    call('set_marker', { path: file, nodes: ['Barn'], marker: 'priority:7' });
    expect(markersOf('Barn')).toEqual(['priority:7']);
  });

  it('set_marker afviser et ukendt markør-id med en besked', () => {
    newMindMap();
    const r = call('set_marker', { path: file, nodes: ['Barn'], marker: 'urgent' });
    expect(r.isError).toBe(true);
    expect(r.text).toContain('Unknown marker');
  });

  it('set_marker på flere elementer og clear_marker fjerner kategorien', () => {
    newMindMap();
    call('set_marker', { path: file, nodes: ['Barn', 'Andet'], marker: 'status:yes' });
    expect(markersOf('Andet')).toEqual(['status:yes']);
    const cleared = call('clear_marker', { path: file, nodes: ['Barn'], category: 'status' });
    expect(cleared.json).toMatchObject({ changed: true });
    expect(markersOf('Barn')).toBeUndefined();
  });

  it('set_icons tilføjer ikoner og clear_icons fjerner dem; markører bliver stående', () => {
    newMindMap();
    call('set_marker', { path: file, nodes: ['Barn'], marker: 'face:happy' });
    expect(
      call('set_icons', { path: file, nodes: ['Barn'], icons: ['rocket', '🍕'] }).isError,
    ).toBe(false);
    const doc = readDocumentFile(file);
    const barn = doc.nodes.find((n) => n.text === 'Barn');
    expect(barn?.data.icons).toEqual(['lucide:rocket', 'emoji:🍕']);
    call('clear_icons', { path: file, nodes: ['Barn'] });
    const cleared = readDocumentFile(file).nodes.find((n) => n.text === 'Barn');
    expect(cleared?.data.icons).toBeUndefined();
    expect(markersOf('Barn')).toEqual(['face:happy']);
  });

  it('set_icons afviser tekst der hverken er et Lucide-navn eller en emoji', () => {
    newMindMap();
    const r = call('set_icons', { path: file, nodes: ['Barn'], icons: ['Not A Name!'] });
    expect(r.isError).toBe(true);
    expect(r.text).toContain('Lucide name');
  });

  it('read_document viser ikon- og markørnavne, men aldrig selve dataen', () => {
    newMindMap();
    call('set_marker', { path: file, nodes: ['Barn'], marker: 'flag:red' });
    call('set_icons', { path: file, nodes: ['Barn'], icons: ['rocket'] });
    const read = call('read_document', { path: file });
    const text = read.text;
    expect(text).toContain('flag:red');
    expect(text).toContain('rocket');
    expect(text).not.toMatch(/data:|<svg/);
  });
});
