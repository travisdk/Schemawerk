import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  connect,
  docState,
  idOf,
  importOutline,
  newDocument,
  node,
  openApp,
  stableBox,
  useFallbackFileApi,
} from './helpers';

const nameEditor = (page: Page) => page.getByRole('textbox', { name: 'Navn' });

async function dragBy(page: Page, x: number, y: number, dx: number, dy: number) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 4, y + dy / 4, { steps: 4 });
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

async function exportText(page: Page, format: RegExp) {
  await page.getByRole('button', { name: 'Eksportér' }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: format }).click();
  const download = await pending;
  return {
    name: download.suggestedFilename(),
    text: await readFile(await download.path(), 'utf8'),
  };
}

test.describe('aktivitetsdiagram', () => {
  test.beforeEach(async ({ page }) => {
    await useFallbackFileApi(page);
    await openApp(page);
    await newDocument(page, 'UML-aktivitetsdiagram');
    await expect(node(page, 'Handling')).toBeVisible();
  });

  test('bygger et forløb med tastatur og kontrolelementer, med vagter og baner', async ({
    page,
  }) => {
    // Handlingen er valgt: skriv for at omdøbe.
    await page.keyboard.type('Modtag ordre');
    await page.keyboard.press('Enter');
    await expect(node(page, 'Modtag ordre')).toBeVisible();

    await page.getByRole('button', { name: 'Kontrolelement' }).click();
    await page.getByRole('menuitem', { name: 'Beslutning' }).click();
    let doc = await docState(page);
    const decision = doc.nodes.find((n) => n.type === 'uml.decision');
    expect(doc.edges.at(-1)).toMatchObject({
      source: await idOf(page, 'Modtag ordre'),
      target: decision?.id,
    });

    // Insert fra beslutningen: ny handling, forbundet.
    await page.keyboard.press('Insert');
    await expect(nameEditor(page)).toBeFocused();
    await page.keyboard.type('Pak varer');
    await page.keyboard.press('Enter');
    doc = await docState(page);
    const guardEdge = doc.edges.at(-1);
    expect(guardEdge).toMatchObject({
      source: decision?.id,
      target: await idOf(page, 'Pak varer'),
    });

    // Vagt på flowet fra beslutningen.
    const hit = await page.locator(`[data-relation-id="${guardEdge?.id}"] .uml-hit`).boundingBox();
    if (!hit) throw new Error('mangler flow');
    await page.mouse.dblclick(hit.x + hit.width / 2, hit.y + hit.height / 2);
    await page.getByLabel('Vagt, fx [på lager]').fill('[på lager]');
    await page.keyboard.press('Enter');
    await expect(page.getByText('[på lager]')).toBeVisible();

    // En ny bane, og en handling trukket ind i den.
    await page.getByRole('button', { name: 'Ny bane' }).click();
    await expect(nameEditor(page)).toBeFocused();
    await page.keyboard.type('Lager');
    await page.keyboard.press('Enter');
    const lane = await stableBox(page.locator('[data-node-type="uml.lane"]'));
    const action = await stableBox(node(page, 'Pak varer'));
    await dragBy(
      page,
      action.x + action.width / 2,
      action.y + action.height / 2,
      lane.x + lane.width / 2 - (action.x + action.width / 2),
      lane.y + lane.height / 2 - (action.y + action.height / 2),
    );
    doc = await docState(page);
    const laneId = doc.nodes.find((n) => n.type === 'uml.lane')?.id;
    expect(doc.nodes.find((n) => n.text === 'Pak varer')?.data.lane).toBe(laneId);
    expect(doc.nodes.find((n) => n.type === 'uml.lane')?.text).toBe('Lager');
  });

  test('importerer og eksporterer Mermaid', async ({ page }) => {
    await importOutline(
      page,
      '---\ntitle: Retur\n---\nflowchart TD\n  s@{ shape: sm-circ }\n  subgraph K ["Kunde"]\n    a("Send vare retur")\n  end\n  s --> a --> d{ }\n  d -->|godkendt| r("Refundér")\n  d -->|afvist| e@{ shape: fr-circ }\n  r --> e',
      'Mermaid (aktivitet)',
    );
    await expect(node(page, 'Refundér')).toBeVisible();
    const exported = await exportText(page, /^Mermaid/);
    expect(exported.name).toBe('Retur.mmd');
    expect(exported.text).toContain('subgraph L1 ["Kunde"]');
    expect(exported.text).toContain('shape: sm-circ');
    expect(exported.text).toMatch(/-->\|"godkendt"\|/);
    expect(exported.text).toMatch(/-->\|"afvist"\|/);
  });
});

test.describe('sekvensdiagram', () => {
  test.beforeEach(async ({ page }) => {
    await useFallbackFileApi(page);
    await openApp(page);
    await newDocument(page, 'UML-sekvensdiagram');
    await expect(node(page, 'System')).toBeAttached();
  });

  test('deltagere, beskeder med tekst, nyt svar og rækkefølge', async ({ page }) => {
    let doc = await docState(page);
    expect(doc.nodes.map((n) => n.text)).toEqual(['Bruger', 'System']);

    // Ny deltager efter System.
    await page.locator('[data-node-text="System"] .seq-header').click();
    await page.keyboard.press('Insert');
    await expect(nameEditor(page)).toBeFocused();
    await page.keyboard.type('Database');
    await page.keyboard.press('Enter');
    doc = await docState(page);
    expect(doc.nodes.map((n) => n.text)).toEqual(['Bruger', 'System', 'Database']);

    // Træk en besked fra System til Database og skriv teksten med det samme.
    await connect(page, 'System', 'Database');
    await expect(page.getByLabel('Besked, fx bestil(vare)')).toBeFocused();
    await page.keyboard.type('hent(id)');
    await page.keyboard.press('Enter');
    doc = await docState(page);
    const fetch = doc.edges.at(-1);
    expect(fetch).toMatchObject({
      type: 'uml.sync-message',
      source: await idOf(page, 'System'),
      target: await idOf(page, 'Database'),
      data: { label: 'hent(id)' },
    });

    // Svar: vælg type først, træk retur, og Escape fortryder en ny besked.
    await page.getByRole('button', { name: /^Relation:/ }).click();
    await page.getByRole('menuitemradio', { name: /^Svar/ }).click();
    await page.mouse.click(5, 300);
    await connect(page, 'Database', 'System', 'left');
    await page.keyboard.type('række');
    await page.keyboard.press('Enter');
    doc = await docState(page);
    expect(doc.edges.at(-1)).toMatchObject({ type: 'uml.reply-message', data: { label: 'række' } });
    const count = doc.edges.length;
    await connect(page, 'Bruger', 'System');
    await page.keyboard.press('Escape');
    expect((await docState(page)).edges).toHaveLength(count);

    // Alt+↑ flytter svaret før "hent(id)"; ingen besked mistes.
    const reply = doc.edges.at(-1)?.id ?? '';
    const hit = await page.locator(`[data-relation-id="${reply}"] .uml-hit`).boundingBox();
    if (!hit) throw new Error('mangler besked');
    await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height / 2);
    await page.keyboard.press('Alt+ArrowUp');
    doc = await docState(page);
    expect(doc.edges.map((e) => e.id).indexOf(reply)).toBe(doc.edges.length - 2);
    await expect(page.getByRole('button', { name: /^Relation: Svar/ })).toBeVisible();
  });

  test('træk en deltager sidelæns for at ændre rækkefølgen', async ({ page }) => {
    const header = await stableBox(page.locator('[data-node-text="Bruger"] .seq-header'));
    const system = await stableBox(page.locator('[data-node-text="System"] .seq-header'));
    await dragBy(
      page,
      header.x + header.width / 2,
      header.y + header.height / 2,
      system.x + system.width - header.x,
      0,
    );
    const doc = await docState(page);
    expect(doc.nodes.map((n) => n.text)).toEqual(['System', 'Bruger']);
    await page.keyboard.press('Control+z');
    expect((await docState(page)).nodes.map((n) => n.text)).toEqual(['Bruger', 'System']);
  });

  test('importerer og eksporterer PlantUML', async ({ page }) => {
    await importOutline(
      page,
      '@startuml\ntitle Login\nactor Bruger\nparticipant App\nBruger -> App : log ind\nApp -> App : valider\nApp --> Bruger : velkommen\n@enduml',
      'PlantUML (sekvens)',
    );
    await expect(node(page, 'App')).toBeAttached();
    const exported = await exportText(page, /^PlantUML/);
    expect(exported.name).toBe('Login.puml');
    expect(exported.text).toContain('actor "Bruger" as P1');
    expect(exported.text).toContain('P2 -> P2 : valider');
    expect(exported.text).toContain('P2 --> P1 : velkommen');
  });
});
