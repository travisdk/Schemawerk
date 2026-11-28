import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { importOutline, newDocument, node, openApp, useFallbackFileApi } from './helpers';

interface DocView {
  nodes: { id: string; type: string; text: string; data: Record<string, unknown> }[];
  edges: {
    id: string;
    type: string;
    source: string;
    target: string;
    data: Record<string, unknown>;
  }[];
}

function docState(page: Page): Promise<DocView> {
  return page.evaluate(() => {
    const state = window.diagrammix?.store.getState();
    if (!state) throw new Error('Editor-API mangler');
    return JSON.parse(JSON.stringify({ nodes: state.doc.nodes, edges: state.doc.edges })) as never;
  });
}

const idOf = async (page: Page, text: string) =>
  (await docState(page)).nodes.find((n) => n.text === text)?.id ?? '';

const classEditor = (page: Page) => page.getByRole('textbox', { name: 'Klasse' });

async function startUml(page: Page) {
  await openApp(page);
  await newDocument(page, 'UML-klassediagram');
  await expect(node(page, 'Klasse')).toBeVisible();
}

async function importPlantUml(page: Page, text: string) {
  await importOutline(page, text, 'PlantUML');
}

/** Trækker en forbindelse fra en prik på kilden hen på målet. */
async function connect(page: Page, from: string, to: string, side = 'right') {
  const source = node(page, from);
  await source.hover();
  const handle = source.locator(`.dmx-connector-${side}`);
  const a = await handle.boundingBox();
  const b = await node(page, to).boundingBox();
  if (!a || !b) throw new Error('mangler positioner');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 30, a.y + 10, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}

test('nyt klassediagram, ny klasse og redigering af indhold', async ({ page }) => {
  await startUml(page);
  await expect(page.getByTestId('document-title')).toHaveText('Unavngivet klassediagram');

  await page.getByRole('button', { name: 'Ny klasse' }).click();
  await expect(classEditor(page)).toBeFocused();
  await page.keyboard.type('Kunde'); // navnet er markeret og erstattes
  await page.keyboard.press('Control+Enter');
  await expect(node(page, 'Kunde')).toBeVisible();

  await page.keyboard.press('Enter');
  await classEditor(page).fill(
    '«abstract»\nKunde\n--\n+ navn: String\n- id: Int\n--\n+ bestil(): Ordre',
  );
  await page.keyboard.press('Control+Enter');
  const kunde = (await docState(page)).nodes.find((n) => n.text === 'Kunde');
  expect(kunde?.data).toMatchObject({
    stereotype: 'abstract',
    attributes: ['+ navn: String', '- id: Int'],
    operations: ['+ bestil(): Ordre'],
  });
  await expect(node(page, 'Kunde').getByText('«abstract»')).toBeVisible();
  await expect(node(page, 'Kunde').getByText('+ bestil(): Ordre')).toBeVisible();

  // Ét undo fjerner indholdet, ét mere fjerner klassen (oprettelse + navn er ét trin).
  await page.keyboard.press('Control+z');
  expect((await docState(page)).nodes.find((n) => n.text === 'Kunde')?.data).toMatchObject({
    attributes: [],
  });
  await page.keyboard.press('Control+z');
  await expect(node(page, 'Kunde')).toHaveCount(0);
});

test('dobbeltklik på lærredet opretter en klasse, Escape fortryder den', async ({ page }) => {
  await startUml(page);
  const box = await page.getByTestId('canvas').boundingBox();
  if (!box) throw new Error('mangler lærred');
  await page.mouse.dblclick(box.x + 150, box.y + 150);
  await expect(classEditor(page)).toBeFocused();
  await page.keyboard.type('Ordre');
  await page.keyboard.press('Control+Enter');
  await expect(node(page, 'Ordre')).toBeVisible();

  await page.mouse.dblclick(box.x + box.width - 200, box.y + 150);
  await expect(classEditor(page)).toBeFocused();
  await page.keyboard.press('Escape');
  expect((await docState(page)).nodes.map((n) => n.text).sort()).toEqual(['Klasse', 'Ordre']);
});

test('trækker en relation, skifter type og redigerer multipliciteter', async ({ page }) => {
  await startUml(page);
  await importPlantUml(page, '@startuml\nclass Kunde\nclass Ordre\n@enduml');
  await connect(page, 'Kunde', 'Ordre');
  let doc = await docState(page);
  expect(doc.edges).toHaveLength(1);
  expect(doc.edges[0]).toMatchObject({
    type: 'uml.association',
    source: await idOf(page, 'Kunde'),
    target: await idOf(page, 'Ordre'),
  });
  const edgeId = doc.edges[0]?.id ?? '';
  // Den nye relation er valgt; skift type via menuen.
  await page.getByRole('button', { name: /^Relation:/ }).click();
  await page.getByRole('menuitemradio', { name: /^Komposition/ }).click();
  doc = await docState(page);
  expect(doc.edges[0]?.type).toBe('uml.composition');
  await expect(page.getByRole('button', { name: /^Relation: Komposition/ })).toBeVisible();

  // Redigér tekster: Enter på den valgte relation åbner formularen.
  await page.keyboard.press('Enter');
  await page.getByLabel('Multiplicitet ved kilden').fill('1');
  await page.getByLabel('Relationens navn').fill('består af');
  await page.getByLabel('Multiplicitet ved målet').fill('1..*');
  await page.keyboard.press('Enter');
  doc = await docState(page);
  expect(doc.edges[0]?.data).toEqual({ label: 'består af', sourceLabel: '1', targetLabel: '1..*' });
  await expect(page.locator(`[data-relation-id="${edgeId}"]`).getByText('består af')).toBeVisible();

  // Klik væk og vælg relationen igen ved at klikke på linjen; Delete sletter kun relationen.
  await page.mouse.click(10, 300);
  const hit = await page.locator(`[data-relation-id="${edgeId}"] .uml-hit`).boundingBox();
  if (!hit) throw new Error('mangler linje');
  await page.mouse.click(hit.x + hit.width * 0.3, hit.y + hit.height * 0.3);
  await expect(page.getByRole('button', { name: /^Relation: Komposition/ })).toBeVisible();
  await page.keyboard.press('Delete');
  doc = await docState(page);
  expect(doc.edges).toHaveLength(0);
  expect(doc.nodes).toHaveLength(2);
});

test('en forbindelse til en note bliver en stiplet note-forbindelse', async ({ page }) => {
  await startUml(page);
  await page.getByRole('button', { name: 'Ny note' }).click();
  await page.getByRole('textbox', { name: 'Note' }).fill('Husk validering');
  await page.keyboard.press('Control+Enter');
  await connect(page, 'Husk validering', 'Klasse', 'left');
  const doc = await docState(page);
  expect(doc.edges[0]?.type).toBe('uml.note-link');
});

test('flytter klasser med træk og piletaster, og sletter med relationer', async ({ page }) => {
  await startUml(page);
  await importPlantUml(page, '@startuml\nclass A\nclass B\nA --> B\n@enduml');
  const before = (await docState(page)).nodes.find((n) => n.text === 'A')?.data;
  const a = await node(page, 'A').boundingBox();
  if (!a) throw new Error('mangler A');
  await page.mouse.move(a.x + a.width / 2, a.y + 10);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + 40, { steps: 5 });
  await page.mouse.move(a.x + a.width / 2 + 3, a.y + 150, { steps: 10 });
  await page.mouse.up();
  const after = (await docState(page)).nodes.find((n) => n.text === 'A')?.data as {
    x: number;
    y: number;
  };
  expect(after.y).toBeGreaterThan((before as { y: number }).y + 100);
  expect(after.x % 8).toBe(0);
  expect(after.y % 8).toBe(0);

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  const nudged = (await docState(page)).nodes.find((n) => n.text === 'A')?.data;
  expect(nudged).toMatchObject({ x: after.x + 8, y: after.y + 40 });

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect((await docState(page)).nodes.find((n) => n.text === 'A')?.data).toMatchObject(
    before as Record<string, unknown>,
  );

  await node(page, 'A').click();
  await page.keyboard.press('Delete');
  const doc = await docState(page);
  expect(doc.nodes.map((n) => n.text)).toEqual(['B']);
  expect(doc.edges).toHaveLength(0);
});

test.describe('filer', () => {
  test.beforeEach(async ({ page }) => {
    await useFallbackFileApi(page);
  });

  test('gemmer og åbner et klassediagram og eksporterer PlantUML og SVG', async ({ page }) => {
    await startUml(page);
    const source = [
      '@startuml',
      'title Butik',
      'interface Betalbar {',
      '  --',
      '  + betal(): Bool',
      '}',
      'class Ordre {',
      '  - dato: Date',
      '}',
      'Ordre ..|> Betalbar',
      'Ordre "1" *-- "1..*" Linje : har',
      '@enduml',
    ].join('\n');
    await importPlantUml(page, source);
    await expect(node(page, 'Betalbar')).toBeVisible();
    const original = await docState(page);

    const savePending = page.waitForEvent('download');
    await page.keyboard.press('Control+s');
    const saved = await savePending;
    expect(saved.suggestedFilename()).toBe('Butik.diagrammix');
    const savedText = await readFile(await saved.path(), 'utf8');
    expect(JSON.parse(savedText).diagramType).toBe('uml-class');

    await newDocument(page, 'Mind map');
    await expect(node(page, 'Central idé')).toBeVisible();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Åbn' }).click();
    await (
      await chooser
    ).setFiles({
      name: 'Butik.diagrammix',
      mimeType: 'application/json',
      buffer: Buffer.from(savedText),
    });
    await expect(node(page, 'Betalbar')).toBeVisible();
    expect(await docState(page)).toEqual(original);
    await expect(page.getByRole('button', { name: 'Ny klasse' })).toBeVisible();

    await page.getByRole('button', { name: 'Eksportér' }).click();
    const pumlPending = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: /^PlantUML/ }).click();
    const puml = await pumlPending;
    expect(puml.suggestedFilename()).toBe('Butik.puml');
    const pumlText = await readFile(await puml.path(), 'utf8');
    expect(pumlText).toContain('interface Betalbar {');
    expect(pumlText).toContain('Ordre ..|> Betalbar');
    expect(pumlText).toContain('Ordre "1" *-- "1..*" Linje : har');

    await page.getByRole('button', { name: 'Eksportér' }).click();
    const svgPending = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: /^SVG/ }).click();
    const svg = await readFile(await (await svgPending).path(), 'utf8');
    for (const text of ['Betalbar', '+ betal(): Bool', '- dato: Date', 'har', '1..*']) {
      expect(svg).toContain(`>${text}</text>`);
    }
  });
});

test('Arrangér lægger overklassen over underklasserne og kan fortrydes', async ({ page }) => {
  await startUml(page);
  await importPlantUml(
    page,
    '@startuml\nclass Dyr\nclass Hund\nclass Kat\nHund --|> Dyr\nKat --|> Dyr\n@enduml',
  );
  // Rod rundt i placeringen, og arrangér igen.
  await node(page, 'Dyr').click();
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowDown');
  await page.getByRole('button', { name: 'Arrangér' }).click();
  const doc = await docState(page);
  const y = (name: string) => (doc.nodes.find((n) => n.text === name)?.data.y as number) ?? NaN;
  expect(y('Dyr')).toBeLessThan(y('Hund'));
  expect(y('Hund')).toBe(y('Kat'));
  await page.keyboard.press('Control+z');
  const undone = await docState(page);
  expect(undone.nodes.find((n) => n.text === 'Dyr')?.data.y).toBe(y('Dyr') + 200);
});
