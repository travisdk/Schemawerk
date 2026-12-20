// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { DiagramDocument } from '@schemawerk/core';
import { captureIo, tempDirFactory } from './testing/helpers';
import { readPdf } from './testing/pdf';
import { callTool, callToolAsync, allTools } from './mcp/server';
import { workspaceOf } from './ops/context';
import { addElement } from './ops/elements';
import { levelScope, levelsOf } from './ops/convert';
import { writeDocumentFile } from './ops/files';
import { writeLevelSvgs } from './cli/level-files';
import { typeById } from './types';

const tempDir = tempDirFactory();
let dir: string;

beforeEach(() => {
  dir = tempDir();
});

/** Et C4-dokument med systemer (og containere i dem); navnene kan være hvad som helst. */
function model(systems: { name: string; containers?: string[] }[]): DiagramDocument {
  let doc = typeById('c4').createEmptyDocument();
  // Det tomme dokument har et tomt system, der ikke skal være med.
  doc = { ...doc, nodes: [] };
  for (const system of systems) {
    const added = addElement(workspaceOf(doc), { kind: 'system', text: system.name });
    doc = added.doc;
    for (const container of system.containers ?? []) {
      doc = addElement(workspaceOf(doc), {
        kind: 'container',
        parent: added.id,
        text: container,
      }).doc;
    }
  }
  return doc;
}

const idOf = (doc: DiagramDocument, name: string) => doc.nodes.find((n) => n.text === name)?.id;

describe('niveauer vælges med en entydig nøgle', () => {
  it('to systemer, der begynder med samme ord, kan skelnes', () => {
    const doc = model([{ name: 'Online shop', containers: ['API'] }, { name: 'Online bank' }]);
    expect(levelsOf(doc).map((l) => l.key)).toEqual([
      'top',
      'online-shop',
      'online-bank',
      'online-shop/api',
    ]);
    expect(levelScope(doc, 'online-bank')).toBe(idOf(doc, 'Online bank') ?? null);
    expect(levelScope(doc, 'online-shop')).toBe(idOf(doc, 'Online shop') ?? null);
  });

  it('et navn med mellemrum vælges med hele navnet, uden forskel på store og små bogstaver', () => {
    const doc = model([{ name: 'Online shop' }]);
    expect(levelScope(doc, 'ONLINE SHOP')).toBe(idOf(doc, 'Online shop') ?? null);
    expect(levelScope(doc, 'online shop')).toBe(idOf(doc, 'Online shop') ?? null);
  });

  it('to navne, der giver samme nøgle, får et løbenummer, og begge kan vælges', () => {
    const doc = model([{ name: 'Online shop' }, { name: 'online-shop!' }]);
    expect(levelsOf(doc).map((l) => l.key)).toEqual(['top', 'online-shop', 'online-shop-2']);
    expect(levelScope(doc, 'online-shop-2')).toBe(idOf(doc, 'online-shop!') ?? null);
  });

  it('to niveauer med samme titel er tvetydige, og fejlen lister nøglerne', () => {
    const doc = model([{ name: 'Kunde Shop' }, { name: 'Kunde Shop' }]);
    expect(() => levelScope(doc, 'Kunde Shop')).toThrow(/kunde-shop, kunde-shop-2/);
  });

  it('et ukendt niveau fejler og lister alle nøgler, også top', () => {
    const doc = model([{ name: 'Online shop' }]);
    expect(() => levelScope(doc, 'nope')).toThrow(/No level "nope"\. Levels: top, online-shop\./);
  });

  it('top er altid systemkonteksten, også når et system hedder Top', () => {
    const doc = model([{ name: 'Top' }]);
    expect(levelScope(doc, 'top')).toBeNull();
    expect(levelsOf(doc).map((l) => l.key)).toEqual(['top', 'top-2']);
    expect(levelScope(doc, 'top-2')).toBe(idOf(doc, 'Top') ?? null);
  });

  it('en container vælges med systemets sti', () => {
    const doc = model([{ name: 'Online shop', containers: ['API', 'Webapp'] }]);
    expect(levelScope(doc, 'online-shop/api')).toBe(idOf(doc, 'API') ?? null);
  });

  it('æ, ø og å bliver til ae, oe og aa i nøglen', () => {
    const doc = model([{ name: 'Bøgehåndtering' }]);
    expect(levelsOf(doc).map((l) => l.key)).toEqual(['top', 'boegehaandtering']);
  });
});

describe('filer pr. niveau og MCP-værktøjerne', () => {
  it('SVG pr. niveau får filnavne ud fra nøglen, og «/» bliver til «--»', () => {
    const doc = model([{ name: 'Online shop', containers: ['API'] }, { name: 'Online bank' }]);
    const out = join(dir, 'webshop.svg');
    expect(writeLevelSvgs(doc, 'light', out, captureIo())).toBe(0);
    expect(readdirSync(dir).sort()).toEqual([
      'webshop-01-top.svg',
      'webshop-02-online-shop.svg',
      'webshop-03-online-bank.svg',
      'webshop-04-online-shop--api.svg',
    ]);
  });

  it('export_svg med level eksporterer det niveau, og uden level systemkonteksten', () => {
    const doc = model([{ name: 'Online shop', containers: ['Webapp'] }]);
    const path = join(dir, 'd.swerk');
    writeDocumentFile(path, doc);
    const tool = allTools.find((t) => t.name === 'export_svg');
    if (!tool) throw new Error('no export_svg');
    const top = callTool(tool, { path }).text;
    // Containeren vises på systemets niveau; dens eget niveau viser dens komponenter (her: ingen).
    const system = callTool(tool, { path, level: 'online-shop' }).text;
    expect(top).not.toContain('Webapp');
    expect(system).toContain('Webapp');
  });

  it('export_pdf med allLevels skriver sider for hvert niveau', async () => {
    const doc = model([{ name: 'Online shop', containers: ['API'] }, { name: 'Online bank' }]);
    const path = join(dir, 'd.swerk');
    const out = join(dir, 'd.pdf');
    writeDocumentFile(path, doc);
    const tool = allTools.find((t) => t.name === 'export_pdf');
    if (!tool) throw new Error('no export_pdf');
    const result = await callToolAsync(tool, { path, out, allLevels: true });
    expect(result.isError).toBe(false);
    expect(existsSync(out)).toBe(true);
    // Systemkonteksten, to systemer og containeren: mindst én side pr. niveau.
    expect((await readPdf(out)).length).toBeGreaterThanOrEqual(4);
  });

  it('en ukendt level i export_svg giver en fejl med nøglerne', () => {
    const doc = model([{ name: 'Online shop' }]);
    const path = join(dir, 'd.swerk');
    writeDocumentFile(path, doc);
    const tool = allTools.find((t) => t.name === 'export_svg');
    if (!tool) throw new Error('no export_svg');
    const result = callTool(tool, { path, level: 'nope' });
    expect(result.isError).toBe(true);
    expect(result.text).toContain('online-shop');
  });
});
