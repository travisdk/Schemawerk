// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  exampleDocument,
  setLocale,
  type DiagramExample,
  type DiagramType,
} from '@schemawerk/core';
import { createErType, erExamples } from '@schemawerk/diagram-er';
import { createFlowchartType, flowchartExamples } from '@schemawerk/diagram-flowchart';
import { createFreeformType, freeformExamples } from '@schemawerk/diagram-freeform';
import { createMindMapType, mindMapExamples } from '@schemawerk/diagram-mindmap';
import { activityExamples, createUmlActivityType } from '@schemawerk/diagram-uml-activity';
import { classExamples, createUmlClassType } from '@schemawerk/diagram-uml-class';
import { createUmlSequenceType, sequenceExamples } from '@schemawerk/diagram-uml-sequence';
import { createUmlStateType, stateExamples } from '@schemawerk/diagram-uml-state';
import { createUmlUseCaseType, useCaseExamples } from '@schemawerk/diagram-uml-usecase';
import { PT_PER_MM } from './plan';
import { drawnOps, job, readPdf, service, withImages, must } from './testing';

const TYPES: [DiagramType<unknown, unknown>, readonly DiagramExample[]][] = [
  [createMindMapType({}), mindMapExamples],
  [createUmlClassType({}), classExamples],
  [createUmlUseCaseType({}), useCaseExamples],
  [createUmlStateType({}), stateExamples],
  [createUmlActivityType({}), activityExamples],
  [createUmlSequenceType({}), sequenceExamples],
  [createErType({}), erExamples],
  [createFlowchartType({}), flowchartExamples],
  [createFreeformType({}), freeformExamples],
];
const mind = must(TYPES[0])[0];
const doc = exampleDocument(must(mindMapExamples[1]), 'da');
const make = async (...args: Parameters<typeof job>) =>
  (await service.prepare(job(...args))).toPdf();

describe('alle diagramtyper', () => {
  it.each(TYPES)(
    '%#: hvert eksempel bliver en PDF med teksten fra diagrammet',
    async (type, examples) => {
      for (const example of examples) {
        const source = exampleDocument(example, 'da');
        const pages = await readPdf(await make(type, source));
        expect(pages).toHaveLength(1);
        const text = must(pages[0]).text.replace(/\s+/g, '');
        for (const node of source.nodes) {
          const first = node.text.split(/\s+/)[0];
          // Foldede grene og noder uden synlig tekst vises ikke.
          if (first && !source.nodes.some((n) => n.data.collapsed)) expect(text).toContain(first);
        }
      }
    },
  );

  it('indlejrer skrifterne og har ingen billeder, når dokumentet ingen har', async () => {
    const bytes = await make(mind, doc);
    expect(new TextDecoder('latin1').decode(bytes)).toMatch(/NotoSans-Regular/);
    expect((await drawnOps(bytes)).images).toBe(0);
  });
});

describe('foldede grene i mind map', () => {
  it('har mærkaten «+N» med i PDF’en (antal direkte underemner) og en kontur uden fyld', async () => {
    const parent = must(
      doc.nodes.find(
        (n) => doc.edges.filter((e) => e.source === n.id).length >= 2 && n.id !== doc.nodes[0]?.id,
      ) ?? doc.nodes.find((n) => doc.edges.some((e) => e.source === n.id)),
    );
    const direct = doc.edges.filter((e) => e.source === parent.id).length;
    const folded = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === parent.id ? { ...n, data: { ...n.data, collapsed: true } } : n,
      ),
    };
    const open = await make(mind, doc);
    const closed = await make(mind, folded);
    const text = must((await readPdf(closed))[0]).text;
    expect(text).toContain(`+${direct}`);
    expect(must((await readPdf(open))[0]).text).not.toContain(`+${direct}`);
    // Konturen tegnes som en sti: samme diagram uden underemner og uden fold har præcis én sti mindre.
    const below = new Set<string>();
    const walk = (id: string) =>
      doc.edges
        .filter((e) => e.source === id)
        .forEach((e) => {
          below.add(e.target);
          walk(e.target);
        });
    walk(parent.id);
    const bare = {
      ...doc,
      nodes: doc.nodes.filter((n) => !below.has(n.id)),
      edges: doc.edges.filter((e) => !below.has(e.source) && !below.has(e.target)),
    };
    const base = (await drawnOps(await make(mind, bare))).paths;
    expect((await drawnOps(closed)).paths).toBe(base + 1);
  });
});

describe('billeder, ikoner og tegn', () => {
  it('har billeder i alle formater med (svg som vektorer)', async () => {
    const plain = await drawnOps(await make(mind, doc));
    const pictured = await drawnOps(await make(mind, withImages(doc)));
    // png, jpeg, webp og gif er billeder; svg-billedet er stier.
    expect(pictured.images).toBe(4);
    expect(pictured.paths).toBeGreaterThan(plain.paths);
  });

  it('tegner lucide-ikoner og markører som stier og emoji som tekst', async () => {
    const decorated = {
      ...doc,
      nodes: doc.nodes.map((n, i) =>
        i === 1 ? { ...n, data: { ...n.data, icons: ['lucide:rocket', 'emoji:👩‍💻'] } } : n,
      ),
    };
    const icons = new Map([
      ['lucide:rocket', '<path d="M4 4L20 20"/><circle cx="12" cy="12" r="8"/>'],
    ]);
    const without = await make(mind, decorated);
    const withIcons = await make(mind, decorated, {}, { icons });
    expect((await drawnOps(withIcons)).paths).toBeGreaterThan((await drawnOps(without)).paths);
    expect(must((await readPdf(withIcons))[0]).text).toContain('👩‍💻');
  });

  it('kan udtrække danske bogstaver og symboler', async () => {
    const text = 'Æblegrød på Ærø → ✓ ★ ≤ «x» <a & "b">';
    const special = { ...doc, nodes: doc.nodes.map((n, i) => (i === 1 ? { ...n, text } : n)) };
    const read = must((await readPdf(await make(mind, special)))[0]).text;
    for (const word of text.split(' ')) expect(read).toContain(word);
  });
});

describe('sideopsætningen i PDF-filen', () => {
  it('har den valgte størrelse og retning', async () => {
    const size = async (setup: Parameters<typeof job>[2]) => {
      const [page] = await readPdf(await make(mind, doc, setup));
      return [Math.round(must(page).width / PT_PER_MM), Math.round(must(page).height / PT_PER_MM)];
    };
    expect(await size({})).toEqual([297, 210]);
    expect(await size({ orientation: 'portrait' })).toEqual([210, 297]);
    expect(await size({ paper: 'a3' })).toEqual([420, 297]);
    expect(await size({ paper: 'letter', orientation: 'portrait' })).toEqual([216, 279]);
    expect(await size({ paper: 'custom', customWidth: 100, customHeight: 150 })).toEqual([
      150, 100,
    ]);
  });

  it('holder teksten inden for margenerne', async () => {
    const margins = { top: 30, right: 40, bottom: 20, left: 50 };
    const [page] = await readPdf(await make(mind, doc, { margins }));
    for (const item of must(page).items) {
      expect(item.x).toBeGreaterThanOrEqual(margins.left * PT_PER_MM);
      expect(item.x).toBeLessThanOrEqual(must(page).width - margins.right * PT_PER_MM);
      expect(item.y).toBeGreaterThanOrEqual(margins.bottom * PT_PER_MM);
      expect(item.y).toBeLessThanOrEqual(must(page).height - margins.top * PT_PER_MM);
    }
  });

  it('skalerer teksten efter den valgte procent', async () => {
    const sizeAt = async (percent: number) => {
      const pages = await readPdf(
        await make(mind, doc, { scaling: 'percent', percent, paper: 'a3' }),
      );
      return must(pages.flatMap((p) => p.items).find((i) => i.text === 'Budget')).size;
    };
    expect((await sizeAt(80)) / (await sizeAt(40))).toBeCloseTo(2, 3);
  });

  it('skriver filnavn, dato og sidenummer i sidehoved og sidefod', async () => {
    setLocale('da');
    const [page] = await readPdf(
      await make(mind, doc, { header: ['name', 'date'], footer: ['page'] }),
    );
    const find = (text: string) => must(must(page).items.find((i) => i.text.includes(text)));
    expect(find('Testfil').y).toBeGreaterThan(must(page).height - 20 * PT_PER_MM);
    expect(find('2026').y).toBeGreaterThan(must(page).height - 20 * PT_PER_MM);
    expect(find('Side 1 af 1').y).toBeLessThan(20 * PT_PER_MM);
    const [bare] = await readPdf(await make(mind, doc));
    expect(must(bare).text).not.toContain('Testfil');
    setLocale('en');
  });

  it('kan nøjes med det markerede', async () => {
    const [first, second] = doc.nodes.slice(1, 3);
    const [page] = await readPdf(
      await make(mind, doc, { selectionOnly: true }, { selection: [must(first).id] }),
    );
    expect(must(page).text).toContain(must(first).text);
    expect(must(page).text).not.toContain(must(second).text);
  });

  it('er lys som standard og bevarer kun temaet efter valg', async () => {
    const pages = async (keepTheme: boolean) =>
      (await service.prepare(job(mind, doc, { keepTheme }, { currentTheme: 'dark' }))).pages;
    expect((await pages(false))[0]).toContain('fill="#ffffff"/>');
    expect((await pages(true))[0]).not.toContain(
      '<rect x="0" y="0" width="841.89" height="595.276" fill="#ffffff"/>',
    );
  });
});

describe('flere sider', () => {
  const type = must(TYPES[1])[0];
  const base = exampleDocument(must(classExamples[0]), 'da');
  const nodes = Array.from({ length: 120 }, (_, i) => ({
    id: `k${i}`,
    type: must(base.nodes[0]).type,
    text: `Klasse${i}`,
    data: {
      x: (i % 12) * 260,
      y: Math.floor(i / 12) * 200,
      attributes: ['- id: Int'],
      operations: [],
    },
  }));
  const large = { ...base, nodes, edges: [] };

  it('fordeler et stort diagram på nummererede sider, og alle klasser er med', async () => {
    setLocale('da');
    const prepared = await service.prepare(job(type, large, { scaling: 'actual' }));
    const total = prepared.columns * prepared.rows;
    expect(prepared.columns).toBeGreaterThan(1);
    expect(prepared.rows).toBeGreaterThan(1);
    const pages = await readPdf(await prepared.toPdf());
    expect(pages).toHaveLength(total);
    pages.forEach((page, i) => {
      const column = (i % prepared.columns) + 1;
      const row = Math.floor(i / prepared.columns) + 1;
      expect(page.text).toContain(`Side ${i + 1} af ${total} (række ${row}, kolonne ${column})`);
    });
    const words = new Set(pages.flatMap((p) => p.items.map((item) => item.text)));
    for (const node of nodes) expect(words).toContain(node.text);
    // Hver side har kun sit eget udsnit, så søgning ikke finder skjult tekst.
    expect(must(pages[0]).text).not.toContain('Klasse119');
    setLocale('en');
  });
});
