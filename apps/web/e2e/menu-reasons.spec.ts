// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import { docState, importOutline, newDocument, openApp, stableBox } from './helpers';

test('sekvensdiagram: grå rammepunkter forklarer hvorfor, og en tom ramme kan indsættes', async ({
  page,
}) => {
  await openApp(page);
  await newDocument(page, 'UML sequence diagram');
  await importOutline(
    page,
    '@startuml\nactor A\nparticipant B\nA -> B : et\nB -> A : to\n@enduml',
    'PlantUML (sequence)',
  );
  await page.getByRole('button', { name: 'Frame' }).click();
  // Ramme-typerne er nu til at vælge uden en valgt besked; else-grenen er grå med en forklaring.
  await expect(page.getByRole('menuitem', { name: /^loop/ })).toBeEnabled();
  const branch = page.getByRole('menuitem', { name: /^New else branch/ });
  await expect(branch).toBeDisabled();
  await expect(branch).toContainText('Select a message inside a frame first');
  await page.getByRole('menuitem', { name: /^loop/ }).click();
  await page.keyboard.type('for ever');
  await page.keyboard.press('Enter');

  const frame = (await docState(page)).nodes.find((n) => n.type === 'uml.fragment');
  expect(frame?.data.operator).toBe('loop');
  const box = page.locator(`[data-node-id="${frame?.id}"]`);
  await expect(box.locator('.seq-tab')).toHaveText('loop');
  const last = await stableBox(page.locator('.react-flow__edge .uml-hit').last());
  const frameBox = await stableBox(box.locator('.seq-tab'));
  expect(frameBox.y).toBeGreaterThan(last.y);

  // Alt+pil ned på den sidste besked flytter den ind i rammen.
  await page.mouse.click(last.x + last.width / 2, last.y + last.height / 2);
  await page.keyboard.press('Alt+ArrowDown');
  const doc = await docState(page);
  expect(doc.edges.at(-1)?.data.in).toBe(frame?.id);
  expect(doc.nodes.some((n) => n.id === frame?.id)).toBe(true);
});

test('grå menupunkter i alle diagramtyper forklarer hvorfor', async ({ page }) => {
  await openApp(page);
  let seen = 0;
  for (const type of [
    'UML sequence diagram',
    'UML class diagram',
    'UML state diagram',
    'UML activity diagram',
    'ER diagram',
  ]) {
    await newDocument(page, type);
    await page.locator('[data-testid="diagram-node"]').first().click();
    const menus = page.getByRole('toolbar').locator('button[aria-haspopup="menu"]:enabled');
    for (let i = 0; i < (await menus.count()); i++) {
      await menus.nth(i).click();
      const grey = page.getByRole('menu').locator('[role^="menuitem"]:disabled');
      for (const item of await grey.all()) {
        seen++;
        await expect(
          item.locator('.dmx-menu-description'),
          `${type}: ${await item.innerText()}`,
        ).not.toHaveText('');
      }
      await page.keyboard.press('Escape');
    }
  }
  expect(seen).toBeGreaterThan(0);
});
