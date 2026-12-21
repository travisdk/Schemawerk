// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { expectViewportSettled, idOf, node, welcome } from './helpers';

async function openBooking(page: Page) {
  await page.goto('/');
  await welcome(page)
    .getByRole('region', { name: 'Examples' })
    .getByRole('group', { name: 'C4 model' })
    .getByRole('button', { name: 'Booking system (C4)', exact: true })
    .click();
  await expect(node(page, 'Booking system')).toBeVisible();
  await expectViewportSettled(page);
}

const derived = async (page: Page, from: string, to: string) =>
  page.locator(
    `[data-relation-id="derived:${await idOf(page, from)}:${await idOf(page, to)}"][data-derived]`,
  );

/** Klik midt på selve linjen, der hvor brugeren ville pege. */
async function clickLine(
  page: Page,
  relation: ReturnType<Page['locator']>,
  button: 'left' | 'right' = 'left',
) {
  const point = await relation.locator('.uml-line').evaluate((el: SVGPathElement) => {
    const at = el.getPointAtLength(el.getTotalLength() * 0.3);
    const screen = new DOMPoint(at.x, at.y).matrixTransform(el.getScreenCTM() ?? undefined);
    return { x: screen.x, y: screen.y };
  });
  await page.mouse.click(point.x, point.y, { button });
}

const panel = (page: Page) => page.getByRole('dialog', { name: 'Implied relation' });

test('systemkonteksten viser afledte relationer, og forklaringen nævner dem', async ({ page }) => {
  await openBooking(page);
  for (const [from, to] of [
    ['Guest', 'Booking system'],
    ['Receptionist', 'Booking system'],
    ['Booking system', 'Payment provider'],
  ] as const) {
    const relation = await derived(page, from, to);
    await expect(relation).toHaveCount(1);
    await expect(relation.locator('.uml-end').first()).toBeVisible();
    await expect(relation.locator('.uml-line')).toHaveAttribute('stroke-dasharray', /\d/);
  }
  for (const text of ['Books rooms using', 'Manages bookings using', 'Collects payments using'])
    await expect(page.getByText(text).first()).toBeVisible();
  await expect(page.getByTestId('c4-legend')).toContainText('Implied relation');
});

test('en afledt relation viser sine kilder, kan ikke slettes og fører til niveauet', async ({
  page,
}) => {
  await openBooking(page);
  const relation = await derived(page, 'Guest', 'Booking system');
  await clickLine(page, relation);
  await expect(panel(page)).toContainText('Guest → Web booking: Books rooms using');

  await page.keyboard.press('Delete');
  await expect(page.getByText(/An implied relation cannot be deleted/)).toBeVisible();
  await expect(relation).toHaveCount(1);
  await page.keyboard.press('F2');
  await expect(page.getByRole('textbox')).toHaveCount(0);

  // Højreklikmenuen behandler den som en relation: ingen kopiering, og «Delete» forklarer i stedet.
  await clickLine(page, relation, 'right');
  await expect(page.getByRole('menuitem', { name: /Copy/ })).toHaveCount(0);
  await page.getByRole('menuitem', { name: /^Delete/ }).click();
  await expect(page.getByText(/An implied relation cannot be deleted/).first()).toBeVisible();
  await expect(relation).toHaveCount(1);

  await panel(page)
    .getByRole('button', { name: /Go to System context › Booking system/ })
    .click();
  await expect(node(page, 'Web booking')).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator('[data-testid="relation"].uml-selected')).toHaveCount(1);
});

test('containerniveauet, nået med tastaturet, viser de direkte relationer', async ({ page }) => {
  await openBooking(page);
  await node(page, 'Booking system').click();
  await page.keyboard.press('Control+ArrowDown');
  await expect(node(page, 'Web booking')).toBeVisible();
  await expectViewportSettled(page);
  for (const text of ['Books rooms using', 'Manages bookings using', 'Collects payments using'])
    await expect(page.getByText(text).first()).toBeVisible();
  await expect(page.locator('[data-derived]')).toHaveCount(0);
  await expect(page.getByTestId('c4-legend')).not.toContainText('Implied relation');
});
