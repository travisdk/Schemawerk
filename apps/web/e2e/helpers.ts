import { expect, type Page } from '@playwright/test';

/** Fjerner File System Access API, så appen bruger download/filvælger-fallback. */
export async function useFallbackFileApi(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    delete w.showOpenFilePicker;
    delete w.showSaveFilePicker;
    Object.defineProperty(window, 'showOpenFilePicker', { value: undefined });
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined });
  });
}

export async function openApp(page: Page) {
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/');
  await expect(page.locator('[data-testid="diagram-node"]').first()).toBeVisible();
}

export const node = (page: Page, text: string) =>
  page.locator(`[data-testid="diagram-node"][data-node-text="${text}"]`);

export const selectedText = (page: Page) =>
  page.locator('[data-testid="diagram-node"][data-selected="true"]').getAttribute('data-node-text');

export async function expectSelected(page: Page, text: string) {
  await expect(page.locator('[data-testid="diagram-node"][data-selected="true"]')).toHaveAttribute(
    'data-node-text',
    text,
  );
}

/** Dokumentets struktur som Markdown-outline, læst direkte fra editorens tilstand. */
export function outline(page: Page): Promise<string> {
  return page.evaluate(() => {
    const api = window.diagrammix;
    if (!api) throw new Error('Editor-API mangler');
    const state = api.store.getState();
    const exporter = state.type.textExports?.[0];
    if (!exporter) throw new Error('Ingen eksport');
    return exporter.export(state.doc);
  });
}

export async function expectOutline(page: Page, expected: string) {
  await expect.poll(() => outline(page)).toBe(expected);
}

export async function newDocument(page: Page, typeLabel: string) {
  await page.getByRole('button', { name: 'Ny', exact: true }).click();
  await page.getByRole('menuitem', { name: typeLabel, exact: true }).click();
}

export async function importOutline(page: Page, markdown: string, format = 'Markdown-outline') {
  await page.getByRole('button', { name: 'Importér', exact: true }).click();
  await page.getByRole('menuitem', { name: new RegExp(`^${format}`) }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill(markdown);
  await dialog.getByRole('button', { name: 'Importér', exact: true }).click();
  await expect(dialog).toBeHidden();
}

export async function typeAndCommit(page: Page, text: string) {
  await expect(page.getByRole('textbox', { name: 'Emnetekst' })).toBeFocused();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Emnetekst' })).toHaveCount(0);
}

export const SAMPLE = '# Projekt\n- A\n  - A1\n  - A2\n- B\n  - B1\n- C\n- D\n';
