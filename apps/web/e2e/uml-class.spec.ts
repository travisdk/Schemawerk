// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  expectViewportSettled,
  connect,
  docState,
  idOf,
  importOutline,
  newDocument,
  node,
  openApp,
  useFallbackFileApi,
} from './helpers';

/** Klassens navnefelt i redigeringsformularen. */
const classEditor = (page: Page) => page.getByRole('textbox', { name: 'Class name' });
const classForm = (page: Page) => page.getByRole('group', { name: 'Class' });

async function startUml(page: Page) {
  await openApp(page);
  await newDocument(page, 'UML class diagram');
  await expect(node(page, 'Class')).toBeVisible();
}

async function importPlantUml(page: Page, text: string) {
  await importOutline(page, text, 'PlantUML (class)');
  // Lærredet tilpasser sig det importerede i næste frame; før da flytter elementerne sig stadig.
  await expectViewportSettled(page);
}

test('nyt klassediagram, ny klasse og redigering af indhold', async ({ page }) => {
  await startUml(page);
  await expect(page.getByTestId('document-title')).toHaveText('Untitled class diagram');

  await page.getByRole('button', { name: 'New class' }).click();
  await expect(classEditor(page)).toBeFocused();
  await page.keyboard.type('Kunde'); // navnet er markeret og erstattes
  await page.keyboard.press('Control+Enter');
  await expect(node(page, 'Kunde')).toBeVisible();

  // Formularen: ét felt pr. del, Enter i en linje giver en ny linje under den.
  await page.keyboard.press('Enter');
  const form = classForm(page);
  await expect(classEditor(page)).toBeFocused();
  await form.getByRole('textbox', { name: 'Stereotype' }).fill('«abstract»');
  await form.getByRole('button', { name: 'Add attribute' }).click();
  await expect(form.getByRole('textbox', { name: 'Attribute 1' })).toBeFocused();
  await page.keyboard.type('+ navn: String');
  await page.keyboard.press('Enter');
  await expect(form.getByRole('textbox', { name: 'Attribute 2' })).toBeFocused();
  await page.keyboard.type('- id: Int');
  await form.getByRole('button', { name: 'Add operation' }).click();
  await page.keyboard.type('+ bestil(): Ordre');
  await page.keyboard.press('Control+Enter');
  await expect(form).toHaveCount(0);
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

test('formularen: dobbeltklik på en linje redigerer netop den, og afsnit kan ikke blandes', async ({
  page,
}) => {
  await startUml(page);
  const form = classForm(page);
  const data = async () => (await docState(page)).nodes.find((n) => n.type === 'uml.class')?.data;

  // Dobbeltklik på det tomme attributafsnit: ny attribut med fokus.
  const klasse = node(page, 'Class');
  const compartments = klasse.locator('.uml-compartment');
  await compartments.first().dblclick();
  await expect(form.getByRole('textbox', { name: 'Attribute 1' })).toBeFocused();
  // "--" og linjeskift kan ikke længere flytte noget til et andet afsnit.
  await page.keyboard.type('--');
  await page.keyboard.press('Enter');
  await page.keyboard.type('+ id: Int');
  await page.keyboard.press('Enter');
  await page.keyboard.type('+ navn: String');
  await page.keyboard.press('Enter');
  // Enter i en tom linje gemmer og lukker.
  await page.keyboard.press('Enter');
  await expect(form).toHaveCount(0);
  expect(await data()).toMatchObject({
    attributes: ['+ id: Int', '+ navn: String'],
    operations: [],
  });

  // Dobbeltklik på anden attribut: præcis det felt får fokus med teksten markeret.
  await klasse.getByText('+ navn: String').dblclick();
  const second = form.getByRole('textbox', { name: 'Attribute 2' });
  await expect(second).toBeFocused();
  await page.keyboard.type('+ email: String');
  // ↑ flytter til forrige felt; Backspace i en tømt linje fjerner den.
  await page.keyboard.press('ArrowUp');
  await expect(form.getByRole('textbox', { name: 'Attribute 1' })).toBeFocused();
  await form.getByRole('textbox', { name: 'Attribute 1' }).fill('');
  await page.keyboard.press('Backspace');
  await expect(form.getByRole('textbox', { name: /^Attribute/ })).toHaveCount(1);
  // Klik på tomme flader i formularen lukker den ikke.
  await form.locator('.uml-ff-caption').first().click();
  await expect(form).toBeVisible();
  // Dobbeltklik i operationsafsnittet åbner en ny operation; klik udenfor gemmer.
  await page.keyboard.press('Control+Enter');
  // Til venstre: midt på underkanten sidder forbindelsesprikken.
  await compartments.nth(1).dblclick({ position: { x: 12, y: 5 } });
  await expect(form.getByRole('textbox', { name: 'Operation 1' })).toBeFocused();
  await page.keyboard.type('+ gem(): void');
  await page.getByTestId('canvas').click({ position: { x: 20, y: 20 } });
  await expect(form).toHaveCount(0);
  expect(await data()).toMatchObject({
    attributes: ['+ email: String'],
    operations: ['+ gem(): void'],
  });

  // Fjern-knappen og Escape (fortryder hele redigeringen).
  await klasse.getByText('+ email: String').dblclick();
  await form.getByRole('button', { name: 'Remove attribute 1' }).click();
  await expect(form.getByRole('textbox', { name: /^Attribute/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect(await data()).toMatchObject({ attributes: ['+ email: String'] });
  await klasse.getByText('+ email: String').dblclick();
  await form.getByRole('button', { name: 'Remove attribute 1' }).click();
  await page.keyboard.press('Control+Enter');
  expect(await data()).toMatchObject({ attributes: [], operations: ['+ gem(): void'] });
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
  expect((await docState(page)).nodes.map((n) => n.text).sort()).toEqual(['Class', 'Ordre']);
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
  await page.getByRole('menuitemradio', { name: /^Composition/ }).click();
  doc = await docState(page);
  expect(doc.edges[0]?.type).toBe('uml.composition');
  await expect(page.getByRole('button', { name: /^Relation: Composition/ })).toBeVisible();

  // Redigér tekster: Enter på den valgte relation åbner formularen.
  await page.keyboard.press('Enter');
  await page.getByLabel('Multiplicity at the source').fill('1');
  await page.getByLabel('Relation name').fill('består af');
  await page.getByLabel('Multiplicity at the target').fill('1..*');
  await page.keyboard.press('Enter');
  doc = await docState(page);
  expect(doc.edges[0]?.data).toEqual({ label: 'består af', sourceLabel: '1', targetLabel: '1..*' });
  await expect(
    page.locator(`[data-relation-labels="${edgeId}"]`).getByText('består af'),
  ).toBeVisible();

  // Klik væk og vælg relationen igen ved at klikke på linjen; Delete sletter kun relationen.
  await page.mouse.click(10, 300);
  const hit = await page.locator(`[data-relation-id="${edgeId}"] .uml-hit`).boundingBox();
  if (!hit) throw new Error('mangler linje');
  // Midt på linjen (lidt til venstre i klikfladen), efter at værktøjslinjen er vist: den må ikke dække
  // linjen, så klikket rammer «Delete relation» i stedet for at markere relationen.
  const middle = { x: hit.x + hit.width * 0.3, y: hit.y + hit.height / 2 };
  await page.mouse.move(middle.x, middle.y);
  await expect(page.locator('.uml-edge-tools')).toBeVisible();
  await page.mouse.click(middle.x, middle.y);
  await expect(page.locator(`[data-relation-id="${edgeId}"]`)).toHaveClass(/uml-selected/);
  await page.keyboard.press('Delete');
  doc = await docState(page);
  expect(doc.edges).toHaveLength(0);
  expect(doc.nodes).toHaveLength(2);
});

test('forbindelse: nærmeste punkt lyser op i nærheden af klassen, og slip forbinder', async ({
  page,
}) => {
  await startUml(page);
  await importPlantUml(page, '@startuml\nclass Kunde\nclass Ordre\n@enduml');
  const ordre = node(page, 'Ordre');
  const source = node(page, 'Kunde');
  await source.hover();
  const handle = await source.locator('.dmx-connector-right').boundingBox();
  const target = await ordre.boundingBox();
  if (!handle || !target) throw new Error('mangler positioner');

  // Træk ud i det tomme: intet lyser op, og slip giver ingen relation.
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + 40, handle.y + 120, { steps: 6 });
  await expect(page.locator('[data-connect-target]')).toHaveCount(0);
  await page.mouse.up();
  expect((await docState(page)).edges).toHaveLength(0);

  // Træk hen til 20 px over Ordre (uden for klassen): dens øverste punkt lyser op.
  await source.hover();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + 40, handle.y + 10, { steps: 4 });
  await page.mouse.move(target.x + target.width / 2 + 10, target.y - 20, { steps: 10 });
  await expect(ordre).toHaveAttribute('data-connect-target', 'top');
  await expect(ordre.locator('.dmx-connector-top')).toBeVisible();
  // Lidt til venstre for klassen: venstre punkt.
  await page.mouse.move(target.x - 15, target.y + target.height / 2, { steps: 4 });
  await expect(ordre).toHaveAttribute('data-connect-target', 'left');
  await page.mouse.up();
  await expect(page.locator('[data-connect-target]')).toHaveCount(0);
  const doc = await docState(page);
  expect(doc.edges).toHaveLength(1);
  expect(doc.edges[0]).toMatchObject({
    source: await idOf(page, 'Kunde'),
    target: await idOf(page, 'Ordre'),
  });
});

test('musen over en relation: værktøjslinje med redigér/slet, multipliciteter med ét klik', async ({
  page,
}) => {
  await startUml(page);
  await importPlantUml(page, '@startuml\nclass Kunde\nclass Ordre\n@enduml');
  await connect(page, 'Kunde', 'Ordre');
  const edgeId = (await docState(page)).edges[0]?.id ?? '';
  const relation = page.locator(`[data-relation-id="${edgeId}"]`);
  const tools = page.getByRole('toolbar', { name: 'Relation' });
  const data = async () => (await docState(page)).edges.find((e) => e.id === edgeId)?.data;

  // Fravalgt og uden mus: ingen værktøjslinje.
  await page.mouse.click(10, 300);
  await page.mouse.move(5, 5);
  await expect(tools).toHaveCount(0);

  // Musen over linjen (ikke valgt): værktøjslinjen og pladser til multipliciteter vises.
  const hit = await relation.locator('.uml-hit').boundingBox();
  if (!hit) throw new Error('mangler linje');
  await page.mouse.move(hit.x + hit.width / 2, hit.y + hit.height / 2);
  await expect(tools).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add multiplicity at the source' })).toBeVisible();

  // Musen kan flyttes hen til værktøjslinjen uden at den forsvinder.
  await tools.getByRole('button', { name: 'Edit name and multiplicities' }).hover();
  await tools.getByRole('button', { name: 'Edit name and multiplicities' }).click();
  await expect(page.getByLabel('Relation name')).toBeFocused();
  await page.keyboard.type('har');
  await page.keyboard.press('Enter');
  expect(await data()).toMatchObject({ label: 'har' });

  // "+"-pladsen ved målet åbner formularen med fokus i netop det felt.
  await page.mouse.move(hit.x + hit.width / 2, hit.y + hit.height / 2);
  await page.getByRole('button', { name: 'Add multiplicity at the target' }).click();
  await expect(page.getByLabel('Multiplicity at the target')).toBeFocused();
  await page.keyboard.type('0..*');
  await page.keyboard.press('Enter');
  expect(await data()).toMatchObject({ label: 'har', targetLabel: '0..*' });

  // Ét klik på en eksisterende tekst redigerer den (ingen dobbeltklik).
  await page.mouse.click(10, 300);
  await page.locator(`[data-relation-labels="${edgeId}"]`).getByText('0..*').click();
  const target = page.getByLabel('Multiplicity at the target');
  await expect(target).toBeFocused();
  await target.fill('1..*');
  await page.keyboard.press('Enter');
  expect(await data()).toMatchObject({ targetLabel: '1..*' });

  // Slet fra værktøjslinjen; kan fortrydes.
  await page.mouse.click(10, 300);
  await page.mouse.move(hit.x + hit.width / 2, hit.y + hit.height / 2);
  await tools.getByRole('button', { name: 'Delete relation' }).click();
  expect((await docState(page)).edges).toHaveLength(0);
  await expect(tools).toHaveCount(0);
  await page.keyboard.press('Control+z');
  expect((await docState(page)).edges).toHaveLength(1);
});

test('en forbindelse til en note bliver en stiplet note-forbindelse', async ({ page }) => {
  await startUml(page);
  await page.getByRole('button', { name: 'New note' }).click();
  await page.getByRole('textbox', { name: 'Note' }).fill('Husk validering');
  await page.keyboard.press('Control+Enter');
  await connect(page, 'Husk validering', 'Class', 'left');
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
    expect(saved.suggestedFilename()).toBe('Butik.swerk');
    const savedText = await readFile(await saved.path(), 'utf8');
    expect(JSON.parse(savedText).diagramType).toBe('uml-class');

    await newDocument(page, 'Mind map');
    await expect(node(page, 'Central idea')).toBeVisible();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Open' }).click();
    await (
      await chooser
    ).setFiles({
      name: 'Butik.swerk',
      mimeType: 'application/json',
      buffer: Buffer.from(savedText),
    });
    await expect(node(page, 'Betalbar')).toBeVisible();
    expect(await docState(page)).toEqual(original);
    await expect(page.getByRole('button', { name: 'New class' })).toBeVisible();

    await page.getByRole('button', { name: 'Export' }).click();
    const pumlPending = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: /^PlantUML/ }).click();
    const puml = await pumlPending;
    expect(puml.suggestedFilename()).toBe('Butik.puml');
    const pumlText = await readFile(await puml.path(), 'utf8');
    expect(pumlText).toContain('interface Betalbar {');
    expect(pumlText).toContain('Ordre ..|> Betalbar');
    expect(pumlText).toContain('Ordre "1" *-- "1..*" Linje : har');

    await page.getByRole('button', { name: 'Export' }).click();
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
  await page.getByRole('button', { name: 'Arrange' }).click();
  const doc = await docState(page);
  const y = (name: string) => (doc.nodes.find((n) => n.text === name)?.data.y as number) ?? NaN;
  expect(y('Dyr')).toBeLessThan(y('Hund'));
  expect(y('Hund')).toBe(y('Kat'));
  await page.keyboard.press('Control+z');
  const undone = await docState(page);
  expect(undone.nodes.find((n) => n.text === 'Dyr')?.data.y).toBe(y('Dyr') + 200);
});
