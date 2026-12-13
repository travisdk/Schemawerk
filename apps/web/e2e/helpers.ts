// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, type Locator, type Page } from '@playwright/test';

/** Fjerner File System Access API, så appen bruger download/filvælger-fallback. */
export async function useFallbackFileApi(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    delete w.showOpenFilePicker;
    delete w.showSaveFilePicker;
    Object.defineProperty(window, 'showOpenFilePicker', { value: undefined });
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined });
    Object.defineProperty(window, 'showDirectoryPicker', { value: undefined });
  });
}

/** Åbner appen og vælger en diagramtype på velkomstskærmen (standard: mind map). */
export async function openApp(page: Page, typeLabel = 'Mind map') {
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/');
  await welcome(page).getByRole('button', { name: typeLabel, exact: true }).click();
  await expect(page.locator('[data-testid="diagram-node"]').first()).toBeVisible();
}

export const welcome = (page: Page) => page.getByRole('region', { name: 'Welcome to Schemawerk' });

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
    const api = window.schemawerk;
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
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: typeLabel, exact: true }).click();
}

export async function importOutline(page: Page, markdown: string, format = 'Markdown outline') {
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  const escaped = format.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await page.getByRole('menuitem', { name: new RegExp(`^${escaped}`) }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill(markdown);
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialog).toBeHidden();
}

export async function typeAndCommit(page: Page, text: string) {
  await expect(page.getByRole('textbox', { name: 'Topic text' })).toBeFocused();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Topic text' })).toHaveCount(0);
}

export const SAMPLE = '# Projekt\n- A\n  - A1\n  - A2\n- B\n  - B1\n- C\n- D\n';

interface DocView {
  nodes: { id: string; type: string; text: string; data: Record<string, unknown> }[];
  edges: {
    id: string;
    type: string;
    source: string;
    target: string;
    data: Record<string, unknown>;
  }[];
  styles: Record<string, Record<string, unknown>>;
}

export function docState(page: Page): Promise<DocView> {
  return page.evaluate(() => {
    const state = window.schemawerk?.store.getState();
    if (!state) throw new Error('Editor-API mangler');
    return JSON.parse(
      JSON.stringify({ nodes: state.doc.nodes, edges: state.doc.edges, styles: state.doc.styles }),
    ) as never;
  });
}

export const idOf = async (page: Page, text: string) =>
  (await docState(page)).nodes.find((n) => n.text === text)?.id ?? '';

/** Trækker en forbindelse fra en prik på kilden hen på målet. */
export async function connect(page: Page, from: string, to: string, side = 'right') {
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

/** Venter til et elements position er stabil (fx efter at lærredet har panoreret animeret). */
export async function stableBox(locator: Locator) {
  let previous = await locator.boundingBox();
  for (let i = 0; i < 40; i++) {
    await locator.page().waitForTimeout(50);
    const current = await locator.boundingBox();
    if (current && previous && current.x === previous.x && current.y === previous.y) return current;
    previous = current;
  }
  throw new Error('Elementets position blev ikke stabil');
}

/** Autosave-posten i IndexedDB (databasen schemawerk, lageret autosave, nøglen current); null hvis der ingen er. */
export function readAutosave(page: Page): Promise<string | null> {
  return page.evaluate(
    () =>
      new Promise<string | null>((resolve, reject) => {
        const open = indexedDB.open('schemawerk');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('autosave')) {
            db.close();
            resolve(null);
            return;
          }
          const get = db.transaction('autosave').objectStore('autosave').get('current');
          get.onsuccess = () => {
            db.close();
            resolve((get.result as string | undefined) ?? null);
          };
          get.onerror = () => reject(get.error);
        };
      }),
  );
}

/**
 * Venter til lærredet står stille: to billeder er tegnet (så ventende effekter er kørt), og ingen
 * animeret panorering eller zoom er i gang (d3 mærker elementet, så længe den varer).
 */
export async function expectViewportSettled(page: Page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await page.waitForFunction(
    () => {
      const pane = document.querySelector('.react-flow__renderer');
      return pane !== null && !('__transition' in pane);
    },
    undefined,
    { polling: 'raf' },
  );
}
