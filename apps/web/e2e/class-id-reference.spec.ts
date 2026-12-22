// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import {
  connect,
  expectViewportSettled,
  importOutline,
  newDocument,
  node,
  openApp,
  useFallbackFileApi,
} from './helpers';

const fixtures = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'packages',
  'code-sync',
  'fixtures',
);

const relations = (page: Page) =>
  page.evaluate(() => {
    const doc = window.schemawerk?.store.getState().doc;
    return (doc?.edges ?? []).map((e) => ({ type: e.type, label: String(e.data.label ?? '') }));
  });

async function importIds(
  page: Page,
  setup?: (dialog: ReturnType<Page['getByRole']>) => Promise<void>,
) {
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByRole('menuitem', { name: /^Code \(C#, TypeScript\)/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Import code as a diagram' });
  const chooser = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Choose folder…' }).click();
  await (await chooser).setFiles(join(fixtures, 'csharp-ids'));
  await expect(dialog.getByTestId('code-summary')).toBeVisible();
  await setup?.(dialog);
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expectViewportSettled(page);
}

test.beforeEach(async ({ page }) => {
  await useFallbackFileApi(page);
  await openApp(page);
});

test('id-felt og navigation giver én association, og fremmednøglen kan vises', async ({ page }) => {
  await importIds(page);
  expect(await relations(page)).toEqual([{ type: 'uml.directed-association', label: 'Customer' }]);
  await expect(node(page, 'Order')).not.toContainText('CustomerId');
  await expect(node(page, 'Order')).toContainText('Id: int');
});

test('valgene i importen: vis fremmednøglen, og id-referencer med «by id»', async ({ page }) => {
  await importIds(page, async (dialog) => {
    await dialog.getByLabel('Hide foreign key fields that belong to a navigation').uncheck();
    await expect(dialog.getByLabel('Id references without a navigation are shown as')).toHaveValue(
      'association',
    );
  });
  await expect(node(page, 'Order')).toContainText('CustomerId');
  expect(await relations(page)).toHaveLength(1);
});

test('stereotypen «by id» sættes i hånden fra højreklikmenuen og kan fjernes igen', async ({
  page,
}) => {
  await newDocument(page, 'UML class diagram');
  await importOutline(page, '@startuml\nclass Order\nclass Customer\n@enduml', 'PlantUML (class)');
  await expectViewportSettled(page);
  await connect(page, 'Order', 'Customer');

  const rightClickLine = async () => {
    const id = await page.evaluate(
      () => window.schemawerk?.store.getState().doc.edges[0]?.id ?? '',
    );
    const middle = await page
      .locator(`[data-relation-id="${id}"] .uml-line`)
      .evaluate((el: SVGPathElement) => {
        const m = el.getScreenCTM();
        const p = el.getPointAtLength(el.getTotalLength() / 2);
        if (!m) throw new Error('mangler matrix');
        return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f };
      });
    await page.mouse.click(middle.x, middle.y, { button: 'right' });
  };
  await rightClickLine();
  await page.getByRole('menuitemradio', { name: 'Reference by id («by id»)' }).click();
  expect((await relations(page))[0]?.label).toBe('«by id»');

  await rightClickLine();
  await page.getByRole('menuitemradio', { name: 'Reference by id («by id»)' }).click();
  expect((await relations(page))[0]?.label).toBe('');
});
