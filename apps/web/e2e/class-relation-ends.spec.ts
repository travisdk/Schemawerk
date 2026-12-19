// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import {
  connect,
  expectViewportSettled,
  importOutline,
  newDocument,
  node,
  openApp,
} from './helpers';

test('klassediagram: relationens felter hedder efter klasserne, og ender fremhæves', async ({
  page,
}) => {
  await openApp(page);
  await newDocument(page, 'UML class diagram');
  await importOutline(
    page,
    '@startuml\nclass Order\nclass OrderItem\nclass Customer\n@enduml',
    'PlantUML (class)',
  );
  await expectViewportSettled(page);
  await connect(page, 'Order', 'OrderItem');

  // Den nye relation er valgt: de to klasser er svagt fremhævet, den tredje ikke.
  await expect(node(page, 'Order')).toHaveAttribute('data-related', 'true');
  await expect(node(page, 'OrderItem')).toHaveAttribute('data-related', 'true');
  await expect(node(page, 'Customer')).not.toHaveAttribute('data-related', 'true');

  // Felterne hedder efter klasserne i hver ende.
  await page.keyboard.press('Enter');
  const form = page.locator('.uml-label-form');
  await expect(form).toContainText('At Order');
  await expect(form).toContainText('At OrderItem');
  await expect(
    form.getByRole('textbox', { name: 'Multiplicity at Order', exact: true }),
  ).toBeVisible();
  await expect(form.getByRole('textbox', { name: 'Multiplicity at OrderItem' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Pladserne til manglende multipliciteter hedder også efter klassen.
  await expect(
    page.getByRole('button', { name: 'Add multiplicity at Order', exact: true }),
  ).toBeAttached();
  await expect(page.getByRole('button', { name: 'Add multiplicity at OrderItem' })).toBeAttached();

  // Fravalgt: ingen fremhævning.
  await page.mouse.click(10, 300);
  await expect(node(page, 'Order')).not.toHaveAttribute('data-related', 'true');
});
