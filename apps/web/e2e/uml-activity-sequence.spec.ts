// Copyright (c) 2026 Henrik Juhl. All rights reserved.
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

const nameEditor = (page: Page) => page.getByRole('textbox', { name: 'Name' });

async function dragBy(page: Page, x: number, y: number, dx: number, dy: number) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 4, y + dy / 4, { steps: 4 });
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

async function exportText(page: Page, format: RegExp) {
  await page.getByRole('button', { name: 'Export' }).click();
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
    await newDocument(page, 'UML activity diagram');
    await expect(node(page, 'Action')).toBeVisible();
  });

  test('bygger et forløb med tastatur og kontrolelementer, med vagter og baner', async ({
    page,
  }) => {
    // Handlingen er valgt: skriv for at omdøbe.
    await page.keyboard.type('Modtag ordre');
    await page.keyboard.press('Enter');
    await expect(node(page, 'Modtag ordre')).toBeVisible();

    await page.getByRole('button', { name: 'Control node' }).click();
    await page.getByRole('menuitem', { name: 'Decision' }).click();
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
    await page.getByLabel('Guard, e.g. [in stock]').fill('[på lager]');
    await page.keyboard.press('Enter');
    await expect(page.getByText('[på lager]')).toBeVisible();

    // En ny bane, og en handling trukket ind i den.
    await page.getByRole('button', { name: 'New lane' }).click();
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

  test('en svømmebane kan trækkes bredere end indholdet og smallere igen', async ({ page }) => {
    await page.getByRole('button', { name: 'New lane' }).click();
    await expect(nameEditor(page)).toBeFocused();
    await page.keyboard.type('Lager');
    await page.keyboard.press('Enter');
    const laneNode = page.locator('[data-node-type="uml.lane"]');
    const laneData = async () =>
      (await docState(page)).nodes.find((n) => n.type === 'uml.lane')?.data ?? {};
    const before = await stableBox(laneNode);

    // Træk i højre kant: banen bliver bredere, og venstre kant bliver stående.
    const right = await stableBox(laneNode.locator('[data-resize="right"]'));
    await dragBy(page, right.x + right.width / 2, right.y + 120, 150, 0);
    await expect.poll(async () => (await laneData()).padRight).toBeGreaterThan(80);
    const wide = await stableBox(laneNode);
    expect(wide.width).toBeGreaterThan(before.width + 100);
    expect(Math.abs(wide.x - before.x)).toBeLessThan(2);

    // Venstre kant mod venstre: også bredere; Ctrl+Z fortryder.
    const left = await stableBox(laneNode.locator('[data-resize="left"]'));
    await dragBy(page, left.x + left.width / 2, left.y + 120, -60, 0);
    await expect.poll(async () => (await laneData()).padLeft).toBeGreaterThan(24);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await laneData()).padLeft).toBeUndefined();

    // Højre kant tilbage mod venstre (forbi indholdet): smallere, men ikke under udgangspunktet.
    const right2 = await stableBox(laneNode.locator('[data-resize="right"]'));
    await dragBy(page, right2.x + right2.width / 2, right2.y + 120, -400, 0);
    await expect.poll(async () => (await laneData()).padRight).toBeUndefined();
    const narrow = await stableBox(laneNode);
    expect(Math.abs(narrow.width - before.width)).toBeLessThan(2);

    // Bredere via højreklikmenuen.
    await laneNode.locator('.act-lane-title').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Wider lane' }).click();
    await expect.poll(async () => (await laneData()).padRight).toBe(40);
  });

  test('importerer og eksporterer Mermaid', async ({ page }) => {
    await importOutline(
      page,
      '---\ntitle: Retur\n---\nflowchart TD\n  s@{ shape: sm-circ }\n  subgraph K ["Kunde"]\n    a("Send vare retur")\n  end\n  s --> a --> d{ }\n  d -->|godkendt| r("Refundér")\n  d -->|afvist| e@{ shape: fr-circ }\n  r --> e',
      'Mermaid (activity)',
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
    await newDocument(page, 'UML sequence diagram');
    await expect(node(page, 'System')).toBeAttached();
  });

  test('deltagere, beskeder med tekst, nyt svar og rækkefølge', async ({ page }) => {
    let doc = await docState(page);
    expect(doc.nodes.map((n) => n.text)).toEqual(['User', 'System']);

    // Ny deltager efter System.
    await page.locator('[data-node-text="System"] .seq-header').click();
    await page.keyboard.press('Insert');
    await expect(nameEditor(page)).toBeFocused();
    await page.keyboard.type('Database');
    await page.keyboard.press('Enter');
    doc = await docState(page);
    expect(doc.nodes.map((n) => n.text)).toEqual(['User', 'System', 'Database']);

    // Træk en besked fra System til Database og skriv teksten med det samme.
    await connect(page, 'System', 'Database');
    await expect(page.getByLabel('Message, e.g. order(item)')).toBeFocused();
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
    await page.getByRole('menuitemradio', { name: /^Reply/ }).click();
    await page.mouse.click(5, 300);
    await connect(page, 'Database', 'System', 'left');
    await page.keyboard.type('række');
    await page.keyboard.press('Enter');
    doc = await docState(page);
    expect(doc.edges.at(-1)).toMatchObject({ type: 'uml.reply-message', data: { label: 'række' } });
    const count = doc.edges.length;
    await connect(page, 'User', 'System');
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
    await expect(page.getByRole('button', { name: /^Relation: Reply/ })).toBeVisible();
  });

  test('træk en deltager sidelæns for at ændre rækkefølgen', async ({ page }) => {
    const header = await stableBox(page.locator('[data-node-text="User"] .seq-header'));
    const system = await stableBox(page.locator('[data-node-text="System"] .seq-header'));
    await dragBy(
      page,
      header.x + header.width / 2,
      header.y + header.height / 2,
      system.x + system.width - header.x,
      0,
    );
    const doc = await docState(page);
    expect(doc.nodes.map((n) => n.text)).toEqual(['System', 'User']);
    await page.keyboard.press('Control+z');
    expect((await docState(page)).nodes.map((n) => n.text)).toEqual(['User', 'System']);
  });

  test('importerer og eksporterer PlantUML', async ({ page }) => {
    await importOutline(
      page,
      '@startuml\ntitle Login\nactor Bruger\nparticipant App\nBruger -> App : log ind\nApp -> App : valider\nApp --> Bruger : velkommen\n@enduml',
      'PlantUML (sequence)',
    );
    await expect(node(page, 'App')).toBeAttached();
    const exported = await exportText(page, /^PlantUML/);
    expect(exported.name).toBe('Login.puml');
    expect(exported.text).toContain('actor "Bruger" as P1');
    expect(exported.text).toContain('P2 -> P2 : valider');
    expect(exported.text).toContain('P2 --> P1 : velkommen');
  });

  test('rammer (alt/else, loop) og aktiveringsbjælker', async ({ page }) => {
    await importOutline(
      page,
      [
        '@startuml',
        'actor Kunde',
        'participant Shop',
        'participant Lager',
        'Kunde -> Shop : bestil',
        'Shop -> Lager : reserver',
        'Lager --> Shop : ok',
        'Shop --> Kunde : kvittering',
        'Shop -> Kunde : beklager',
        '@enduml',
      ].join('\n'),
      'PlantUML (sequence)',
    );
    await expect(node(page, 'Lager')).toBeAttached();
    // Kaldene aktiverer Shop, Lager og (til sidst) Kunde.
    await expect(page.locator('.seq-bar')).toHaveCount(3);

    const clickMessage = async (label: string) => {
      const doc = await docState(page);
      const id = doc.edges.find((e) => e.data.label === label)?.id ?? '';
      const hit = await stableBox(page.locator(`[data-relation-id="${id}"] .uml-hit`));
      await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height / 2);
      return id;
    };
    const frameMenu = async (item: string | RegExp) => {
      await page.getByRole('button', { name: 'Frame' }).click();
      await page.getByRole('menuitem', { name: item }).click();
    };
    const guardEditor = page.getByRole('textbox', { name: 'Condition' });

    // alt om "bestil": hele kaldet til og med svaret "kvittering" kommer med.
    await clickMessage('bestil');
    await frameMenu(/^alt/);
    await expect(guardEditor).toBeFocused();
    await page.keyboard.type('på lager');
    await page.keyboard.press('Enter');
    let doc = await docState(page);
    const alt = doc.nodes.find((n) => n.type === 'uml.fragment');
    expect(alt).toMatchObject({ text: 'på lager', data: { operator: 'alt' } });
    expect(doc.edges.map((e) => e.data.in ?? null)).toEqual([
      alt?.id,
      alt?.id,
      alt?.id,
      alt?.id,
      null,
    ]);
    await expect(page.locator('.seq-tab')).toHaveText('alt');

    // Else-gren fra "kvittering" (klik gennem rammen på beskeden).
    await clickMessage('kvittering');
    await frameMenu(/^New else branch/);
    await expect(guardEditor).toBeFocused();
    await page.keyboard.type('udsolgt');
    await page.keyboard.press('Enter');
    doc = await docState(page);
    const branch = doc.nodes.find((n) => n.type === 'uml.else');
    expect(branch).toMatchObject({ text: 'udsolgt', data: { fragment: alt?.id } });
    await expect(page.locator('.seq-else .seq-guard')).toHaveText('[udsolgt]');

    // loop om "reserver" (inde i alt), og Alt+↓ på "beklager" er uændret (sidst, udenfor).
    await clickMessage('reserver');
    await frameMenu(/^loop/);
    await page.keyboard.type('for hver vare');
    await page.keyboard.press('Enter');
    doc = await docState(page);
    const loop = doc.nodes.find((n) => n.data.operator === 'loop');
    expect(loop?.data.in).toBe(alt?.id);
    await expect(page.locator('.seq-fragment')).toHaveCount(2);
    await page.screenshot({ path: 'test-results/sekvens-rammer.png' });

    // "beklager" op med Alt+↑: ind i else-grenen.
    const sorry = await clickMessage('beklager');
    await page.keyboard.press('Alt+ArrowUp');
    doc = await docState(page);
    expect(doc.edges.find((e) => e.id === sorry)?.data.in).toBe(branch?.id);

    // Klik på loopens fane vælger rammen; Delete pakker den ud, Ctrl+Z gendanner.
    await page.locator(`[data-node-id="${loop?.id}"] .seq-tab`).click();
    await page.keyboard.press('Delete');
    doc = await docState(page);
    expect(doc.nodes.some((n) => n.id === loop?.id)).toBe(false);
    expect(doc.edges.find((e) => e.data.label === 'reserver')?.data.in).toBe(alt?.id);
    await page.keyboard.press('Control+z');
    expect((await docState(page)).nodes.some((n) => n.id === loop?.id)).toBe(true);

    const exported = await exportText(page, /^PlantUML/);
    expect(exported.text).toContain('alt på lager');
    expect(exported.text).toContain('  loop for hver vare');
    expect(exported.text).toContain('else udsolgt');
    expect(exported.text).toContain('activate P3');
  });

  test('group, ref og manuelt styrede aktiveringer', async ({ page }) => {
    await importOutline(
      page,
      [
        '@startuml',
        'actor Kunde',
        'participant Shop',
        'participant Lager',
        'Kunde -> Shop : bestil',
        'Shop -> Lager : reserver',
        'Lager --> Shop : ok',
        'Shop --> Kunde : kvittering',
        '@enduml',
      ].join('\n'),
      'PlantUML (sequence)',
    );
    await expect(page.locator('.seq-bar')).toHaveCount(2);
    const clickMessage = async (label: string) => {
      const doc = await docState(page);
      const id = doc.edges.find((e) => e.data.label === label)?.id ?? '';
      const hit = await stableBox(page.locator(`[data-relation-id="${id}"] .uml-hit`));
      await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height / 2);
      return id;
    };
    const menu = async (button: string, item: string | RegExp) => {
      await page.getByRole('button', { name: button }).click();
      await page.getByRole('menuitem', { name: item }).click();
    };

    // group med navn om "reserver".
    await clickMessage('reserver');
    await menu('Frame', /^group/);
    await page.getByRole('textbox', { name: 'Name' }).fill('Reservation');
    await page.keyboard.press('Enter');
    await expect(page.locator('.seq-guard', { hasText: 'Reservation' })).toBeVisible();
    await expect(page.locator('.seq-guard', { hasText: '[Reservation]' })).toHaveCount(0);

    // ref efter "bestil": dækker Kunde og Shop; navnet og dækningen redigeres i formularen.
    await clickMessage('bestil');
    await menu('Frame', /^ref/);
    const refName = page.getByRole('textbox', { name: 'Name of the interaction' });
    await expect(refName).toBeFocused();
    await refName.fill('Log ind');
    await page.getByRole('combobox', { name: 'Covers to participant' }).selectOption({
      label: 'Lager',
    });
    await refName.press('Enter');
    let doc = await docState(page);
    const ref = doc.edges.find((e) => e.type === 'uml.ref');
    expect(ref).toMatchObject({
      source: await idOf(page, 'Kunde'),
      target: await idOf(page, 'Lager'),
      data: { label: 'Log ind' },
    });
    expect(doc.edges.indexOf(ref as never)).toBe(1);
    const box = page.locator(`[data-relation-id="${ref?.id}"]`);
    await expect(box.getByText('Log ind')).toBeVisible();

    // Klik markerer ref'en; Alt+↓ flytter den senere i tiden – her ind i group-rammen.
    const rect = await stableBox(box.locator('.seq-ref-box'));
    await page.mouse.click(rect.x + 20, rect.y + rect.height - 8);
    await page.keyboard.press('Alt+ArrowDown');
    doc = await docState(page);
    const group = doc.nodes.find((n) => n.data.operator === 'group');
    expect(doc.edges.find((e) => e.id === ref?.id)?.data.in).toBe(group?.id);

    // Aktivering: kaldet til Lager uden bjælke, derefter alle bjælker skjult.
    await clickMessage('reserver');
    await page.getByRole('button', { name: 'Activation' }).click();
    const own = page.getByRole('menuitemcheckbox', {
      name: 'The selected message activates the receiver',
    });
    await expect(own).toHaveAttribute('aria-checked', 'true');
    await own.click();
    await expect(page.locator('.seq-bar')).toHaveCount(1);
    await page.getByRole('button', { name: 'Activation' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Show activation bars' }).click();
    await expect(page.locator('.seq-bar')).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect(page.locator('.seq-bar')).toHaveCount(1);
    await page.screenshot({ path: 'test-results/sekvens-group-ref.png' });

    const exported = await exportText(page, /^PlantUML/);
    expect(exported.text).toContain('group Reservation\n  ref over P1, P2, P3 : Log ind');
    expect(exported.text).toContain('activate P2');
    expect(exported.text).not.toContain('activate P3');
  });
});
