// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  connect,
  docState,
  expectViewportSettled,
  idOf,
  importOutline,
  newDocument,
  node,
  openApp,
  readAutosave,
  stableBox,
  useFallbackFileApi,
} from './helpers';

const nameEditor = (page: Page) => page.getByRole('textbox', { name: 'Name' });

async function dragBy(page: Page, x: number, y: number, dx: number, dy: number) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 4, y + dy / 4, { steps: 4 });
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

/** React Flow panorerer selv, når der trækkes tættere end dette på lærredets kant. */
const EDGE = 60;

/**
 * Trækker fra midten af `box` til `to` uden at lærredet flytter sig. Auto-panoreringen ved kanten
 * flytter lærredet et stykke, der afhænger af hvor mange billeder der når at blive tegnet, så et
 * træk derud rammer et uforudsigeligt sted.
 */
async function dragInPlace(
  page: Page,
  box: { x: number; y: number; width: number; height: number },
  to: { x: number; y: number },
) {
  const canvas = await page.locator('.react-flow').boundingBox();
  if (!canvas) throw new Error('mangler lærred');
  expect(to.x).toBeGreaterThan(canvas.x + EDGE);
  expect(to.x).toBeLessThan(canvas.x + canvas.width - EDGE);
  expect(to.y).toBeGreaterThan(canvas.y + EDGE);
  expect(to.y).toBeLessThan(canvas.y + canvas.height - EDGE);
  const view = page.locator('.react-flow__viewport');
  const before = await view.getAttribute('style');
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await dragBy(page, from.x, from.y, to.x - from.x, to.y - from.y);
  await expectViewportSettled(page);
  expect(await view.getAttribute('style')).toBe(before);
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('mangler element på lærredet');
  return box;
}

test.describe('use case-diagram', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page);
    await newDocument(page, 'UML use case diagram');
    await expect(node(page, 'System')).toBeAttached();
  });

  test('nyt diagram, aktør, use case i systemet og relationer', async ({ page }) => {
    let doc = await docState(page);
    expect(doc.nodes.map((n) => n.type).sort()).toEqual(['uml.actor', 'uml.system', 'uml.usecase']);
    expect(doc.edges).toHaveLength(1);

    await page.getByRole('button', { name: 'New actor' }).click();
    await expect(nameEditor(page)).toBeFocused();
    await page.keyboard.type('Kunde');
    await page.keyboard.press('Enter');
    await expect(node(page, 'Kunde')).toBeVisible();

    // Dobbeltklik inde i systemets ramme laver en use case som medlem.
    const frame = await node(page, 'System').boundingBox();
    if (!frame) throw new Error('mangler ramme');
    await page.mouse.dblclick(frame.x + frame.width / 2, frame.y + frame.height - 20);
    await expect(nameEditor(page)).toBeFocused();
    await page.keyboard.type('Betal');
    await page.keyboard.press('Enter');
    doc = await docState(page);
    const systemId = doc.nodes.find((n) => n.type === 'uml.system')?.id;
    expect(doc.nodes.find((n) => n.text === 'Betal')?.data.system).toBe(systemId);

    // Aktør → use case bliver en association.
    await connect(page, 'Kunde', 'Betal');
    doc = await docState(page);
    expect(doc.edges.at(-1)).toMatchObject({
      type: 'uml.uc-association',
      source: await idOf(page, 'Kunde'),
      target: await idOf(page, 'Betal'),
    });

    // Use case → use case med «include».
    await page.getByRole('button', { name: /^Relation:/ }).click();
    await page.getByRole('menuitemradio', { name: /^Include/ }).click();
    await connect(page, 'Betal', 'Use case', 'bottom');
    doc = await docState(page);
    const include = doc.edges.at(-1);
    expect(include).toMatchObject({ type: 'uml.include', source: await idOf(page, 'Betal') });
    await expect(
      page.locator(`[data-relation-labels="${include?.id}"]`).getByText('«include»'),
    ).toBeVisible();
  });

  test('use cases bliver medlem ved at blive trukket ind og ud, og rammen flytter sine medlemmer', async ({
    page,
  }) => {
    const useCase = node(page, 'Use case');
    const system = node(page, 'System');
    await expectViewportSettled(page);

    // Træk ud: lige under rammen.
    const inside = await boxOf(useCase);
    const frameBefore = await boxOf(system);
    await dragInPlace(page, inside, {
      x: inside.x + inside.width / 2,
      y: frameBefore.y + frameBefore.height + inside.height,
    });
    let doc = await docState(page);
    expect(doc.nodes.find((n) => n.text === 'Use case')?.data.system).toBeUndefined();
    await expect(system.getByText('Drag use cases in here')).toBeVisible();

    // Træk ind igen: midt i rammen.
    const frame = await boxOf(system);
    await dragInPlace(page, await boxOf(useCase), {
      x: frame.x + frame.width / 2,
      y: frame.y + frame.height / 2,
    });
    doc = await docState(page);
    const systemId = doc.nodes.find((n) => n.type === 'uml.system')?.id;
    expect(doc.nodes.find((n) => n.text === 'Use case')?.data.system).toBe(systemId);

    // Træk i rammens titel: use casen følger med.
    const before = doc.nodes.find((n) => n.text === 'Use case')?.data as { x: number; y: number };
    const title = await boxOf(system.locator('.uc-system-title'));
    const grip = { ...title, width: 40 };
    await dragInPlace(page, grip, {
      x: grip.x + grip.width / 2 + 120,
      y: grip.y + grip.height / 2 + 80,
    });
    const after = (await docState(page)).nodes.find((n) => n.text === 'Use case')?.data as {
      x: number;
      y: number;
    };
    expect(after.x - before.x).toBeGreaterThan(80);
    expect(after.y - before.y).toBeGreaterThan(40);

    // Slet rammen: use casen bliver.
    await node(page, 'System').locator('.uc-system-title').click();
    await page.keyboard.press('Delete');
    doc = await docState(page);
    expect(doc.nodes.map((n) => n.type).sort()).toEqual(['uml.actor', 'uml.usecase']);
    expect(doc.nodes.find((n) => n.text === 'Use case')?.data.system).toBeUndefined();
    await page.keyboard.press('Control+z');
    expect((await docState(page)).nodes).toHaveLength(3);
  });

  test('importerer og eksporterer PlantUML', async ({ page }) => {
    await useFallbackFileApi(page);
    // Uden en skrevet autosave kommer genindlæsningen til velkomstskærmen, hvor «Ny» ikke findes.
    await expect.poll(() => readAutosave(page)).not.toBeNull();
    await page.reload();
    await newDocument(page, 'UML use case diagram');
    await importOutline(
      page,
      '@startuml\ntitle Bibliotek\nactor Låner\nrectangle Bibliotek {\n  usecase "Lån bog" as UC1\n  usecase "Find bog" as UC2\n}\nLåner -- UC1\nUC1 ..> UC2 : <<include>>\n@enduml',
      'PlantUML (use case)',
    );
    await expect(node(page, 'Lån bog')).toBeVisible();
    await page.getByRole('button', { name: 'Export' }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: /^PlantUML/ }).click();
    const text = await readFile(await (await pending).path(), 'utf8');
    expect(text).toContain('rectangle "Bibliotek" {');
    expect(text).toContain('usecase "Lån bog" as UC1');
    expect(text).toContain('A1 -- UC1');
    expect(text).toContain('UC1 ..> UC2 : <<include>>');
  });
});

test.describe('tilstandsdiagram', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page);
    await newDocument(page, 'UML state diagram');
    await expect(node(page, 'State')).toBeVisible();
  });

  test('bygger et forløb med Insert, redigerer tilstande og transitioner', async ({ page }) => {
    let doc = await docState(page);
    expect(doc.nodes.map((n) => n.type)).toEqual(['uml.initial', 'uml.state']);

    // Tilstanden er valgt; Enter redigerer navn og aktiviteter.
    await page.keyboard.press('Enter');
    const editor = page.getByRole('textbox', { name: 'State name' });
    await expect(editor).toBeFocused();
    await page.keyboard.type('Klar');
    await page.getByRole('button', { name: 'Add activity' }).click();
    await page.keyboard.type('entry / nulstil');
    await page.keyboard.press('Control+Enter');
    await expect(node(page, 'Klar').getByText('entry / nulstil')).toBeVisible();

    // Insert: ny tilstand under den valgte, forbundet med en transition.
    await page.keyboard.press('Insert');
    await expect(editor).toBeFocused();
    await page.keyboard.type('Kører');
    await page.keyboard.press('Control+Enter');
    doc = await docState(page);
    const transition = doc.edges.at(-1);
    expect(transition).toMatchObject({
      type: 'uml.transition',
      source: await idOf(page, 'Klar'),
      target: await idOf(page, 'Kører'),
    });

    // Redigér transitionens tekst via formularen.
    const hit = await page.locator(`[data-relation-id="${transition?.id}"] .uml-hit`).boundingBox();
    if (!hit) throw new Error('mangler transition');
    await page.mouse.dblclick(hit.x + hit.width / 2, hit.y + hit.height / 2);
    await page.getByLabel('Event [guard] / action').fill('start [klar] / log');
    await page.keyboard.press('Enter');
    doc = await docState(page);
    expect(doc.edges.find((e) => e.id === transition?.id)?.data).toEqual({
      label: 'start [klar] / log',
    });
    await expect(page.getByText('start [klar] / log')).toBeVisible();

    // Transition tilbage og til sig selv (løkke).
    await connect(page, 'Kører', 'Klar', 'right');
    await connect(page, 'Kører', 'Kører', 'top');
    doc = await docState(page);
    const koerer = await idOf(page, 'Kører');
    expect(
      doc.edges.some(
        (e) => e.source === koerer && e.target === doc.nodes.find((n) => n.text === 'Klar')?.id,
      ),
    ).toBe(true);
    expect(doc.edges.some((e) => e.source === koerer && e.target === koerer)).toBe(true);
  });

  test('sammensatte tilstande: undertilstand, træk ind og ud, flyt og slet med indhold', async ({
    page,
  }) => {
    const parentOf = async (text: string) =>
      (await docState(page)).nodes.find((n) => n.text === text)?.data.parent ?? null;
    const editor = page.getByRole('textbox', { name: 'State name' });

    // Højreklik → Ny undertilstand: Tilstand bliver en ramme om den nye.
    await node(page, 'State').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'New substate' }).click();
    await expect(editor).toBeFocused();
    await page.keyboard.type('Indre');
    await page.keyboard.press('Control+Enter');
    const outerId = await idOf(page, 'State');
    expect(await parentOf('Indre')).toBe(outerId);
    const frame = node(page, 'State');
    await expect(frame.locator('[data-composite="true"]')).toBeVisible();

    // Insert ved Indre: en søskende i samme ramme.
    await page.keyboard.press('Insert');
    await expect(editor).toBeFocused();
    await page.keyboard.type('Indre 2');
    await page.keyboard.press('Control+Enter');
    expect(await parentOf('Indre 2')).toBe(outerId);

    // Træk Indre 2 ud af rammen: den forlader den.
    const inner2 = await stableBox(node(page, 'Indre 2'));
    await dragBy(page, inner2.x + inner2.width / 2, inner2.y + inner2.height / 2, 420, 0);
    expect(await parentOf('Indre 2')).toBeNull();

    // … og tilbage ind (under Indre, inden for rammen): rammen fremhæves under træk.
    const out = await stableBox(node(page, 'Indre 2'));
    const target = await stableBox(node(page, 'Indre'));
    const frameBox = await stableBox(frame);
    const drop = { x: target.x + target.width / 2, y: frameBox.y + frameBox.height - 10 };
    await page.mouse.move(out.x + out.width / 2, out.y + out.height / 2);
    await page.mouse.down();
    // Lille første ryk: React Flow starter først trækket efter nogle pixel.
    await page.mouse.move(out.x + out.width / 2 + 3, out.y + out.height / 2 + 3, { steps: 3 });
    await page.mouse.move(drop.x, drop.y, { steps: 12 });
    await expect(frame.locator('.st-drop')).toBeVisible();
    await expect(node(page, 'Indre').locator('.st-drop')).toHaveCount(0);
    await page.mouse.up();
    expect(await parentOf('Indre 2')).toBe(outerId);
    await expect(page.locator('.st-drop')).toHaveCount(0);

    // Klik inde i rammens tomme flade går igennem (dobbeltklik laver en tilstand dér).
    const box = await stableBox(frame);
    const inside = { x: box.x + box.width - 16, y: box.y + box.height - 16 };
    await page.mouse.dblclick(inside.x, inside.y);
    await expect(editor).toBeFocused();
    await page.keyboard.type('Fra dobbeltklik');
    await page.keyboard.press('Control+Enter');
    expect(await parentOf('Fra dobbeltklik')).toBe(outerId);

    // Træk i rammens hoved: indholdet følger med.
    const before = (await docState(page)).nodes.find((n) => n.text === 'Indre')?.data as {
      x: number;
      y: number;
    };
    const header = await stableBox(frame.locator('.st-composite-header'));
    await dragBy(page, header.x + 12, header.y + header.height / 2, 160, 80);
    const after = (await docState(page)).nodes.find((n) => n.text === 'Indre')?.data as {
      x: number;
      y: number;
    };
    expect(after.x - before.x).toBeGreaterThan(80);
    expect(after.y - before.y).toBeGreaterThan(40);
    expect(await parentOf('Indre')).toBe(outerId);

    // Slet rammen: indholdet forsvinder med, og fortryd bringer det hele tilbage.
    await frame.locator('.st-composite-header').click();
    await page.keyboard.press('Delete');
    let doc = await docState(page);
    expect(doc.nodes.map((n) => n.type)).toEqual(['uml.initial']);
    await page.keyboard.press('Control+z');
    doc = await docState(page);
    expect(doc.nodes).toHaveLength(5);
    expect(doc.nodes.filter((n) => n.data.parent === outerId)).toHaveLength(3);
  });

  test('start, slut og valg; ugyldige transitioner afvises', async ({ page }) => {
    await page.getByRole('button', { name: 'Choice', exact: true }).click();
    await page.getByRole('button', { name: 'Final', exact: true }).click();
    let doc = await docState(page);
    expect(doc.nodes.map((n) => n.type)).toEqual([
      'uml.initial',
      'uml.state',
      'uml.choice',
      'uml.final',
    ]);
    // Valg blev forbundet fra tilstanden, slut fra valget.
    expect(
      doc.edges.map((e) => [
        doc.nodes.find((n) => n.id === e.source)?.type,
        doc.nodes.find((n) => n.id === e.target)?.type,
      ]),
    ).toEqual([
      ['uml.initial', 'uml.state'],
      ['uml.state', 'uml.choice'],
      ['uml.choice', 'uml.final'],
    ]);
    // En transition ind i startpunktet afvises.
    const start = page.locator('[data-node-type="uml.initial"]');
    const state = node(page, 'State');
    await state.hover();
    const handle = await state.locator('.dmx-connector-top').boundingBox();
    const target = await start.boundingBox();
    if (!handle || !target) throw new Error('mangler positioner');
    await dragBy(
      page,
      handle.x + handle.width / 2,
      handle.y + handle.height / 2,
      target.x + target.width / 2 - (handle.x + handle.width / 2),
      target.y + target.height / 2 - (handle.y + handle.height / 2),
    );
    doc = await docState(page);
    expect(doc.edges).toHaveLength(3);
  });

  test('eksporterer PlantUML og SVG', async ({ page }) => {
    await useFallbackFileApi(page);
    // Uden en skrevet autosave kommer genindlæsningen til velkomstskærmen, hvor «Ny» ikke findes.
    await expect.poll(() => readAutosave(page)).not.toBeNull();
    await page.reload();
    await newDocument(page, 'UML state diagram');
    await importOutline(
      page,
      '@startuml\ntitle Lampe\n[*] --> Slukket\nSlukket --> Tændt : tryk\nTændt --> Slukket : tryk\nTændt --> Tændt : dæmp\n@enduml',
      'PlantUML (state)',
    );
    await expect(node(page, 'Tændt')).toBeVisible();
    await page.getByRole('button', { name: 'Export' }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: /^PlantUML/ }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe('Lampe.puml');
    const text = await readFile(await download.path(), 'utf8');
    expect(text).toContain('[*] --> S1');
    expect(text).toContain('S2 --> S2 : dæmp');

    await page.getByRole('button', { name: 'Export' }).click();
    const svgPending = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: /^SVG/ }).click();
    const svg = await readFile(await (await svgPending).path(), 'utf8');
    for (const t of ['Slukket', 'Tændt', 'tryk', 'dæmp']) expect(svg).toContain(`>${t}</text>`);
  });
});
