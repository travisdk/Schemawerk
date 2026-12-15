// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { docState, importOutline, node, openApp, useFallbackFileApi } from './helpers';

async function exportMermaid(page: Page) {
  await page.getByRole('button', { name: 'Export' }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /^Mermaid/ }).click();
  const download = await pending;
  return {
    name: download.suggestedFilename(),
    text: await readFile(await download.path(), 'utf8'),
  };
}

test.beforeEach(async ({ page }) => {
  await useFallbackFileApi(page);
  await openApp(page);
});

test('klassediagram: importerer og eksporterer Mermaid', async ({ page }) => {
  await importOutline(
    page,
    [
      '---',
      'title: Butik',
      '---',
      'classDiagram',
      '  class Kunde {',
      '    +navn: String',
      '    +bestil() Ordre',
      '  }',
      '  <<interface>> Betaling',
      '  Kunde "1" --> "*" Ordre : afgiver',
      '  Ordre ..> Betaling',
    ].join('\n'),
    'Mermaid (class)',
  );
  await expect(node(page, 'Betaling')).toBeAttached();
  const doc = await docState(page);
  expect(doc.nodes.map((n) => n.text)).toEqual(['Kunde', 'Betaling', 'Ordre']);
  const exported = await exportMermaid(page);
  expect(exported.name).toBe('Butik.mmd');
  expect(exported.text).toContain('classDiagram');
  expect(exported.text).toContain('    <<interface>>');
  expect(exported.text).toContain('  Kunde "1" --> "*" Ordre : afgiver');
  expect(exported.text).toContain('  Ordre ..> Betaling');
});

test('tilstandsdiagram: importerer og eksporterer Mermaid', async ({ page }) => {
  await importOutline(
    page,
    'stateDiagram-v2\n  [*] --> Klar\n  Klar --> Kører : start\n  Kører : do / kør\n  Kører --> [*]',
    'Mermaid (state)',
  );
  await expect(node(page, 'Kører')).toBeAttached();
  const exported = await exportMermaid(page);
  // WebKit erstatter mellemrum i download-navne med _.
  expect(exported.name).toMatch(/^State[ _]diagram\.mmd$/);
  expect(exported.text).toContain('stateDiagram-v2');
  expect(exported.text).toContain('  S2 : do / kør');
  expect(exported.text).toContain('  S1 --> S2 : start');
});

test('sekvensdiagram: importerer og eksporterer Mermaid med rammer og aktiveringer', async ({
  page,
}) => {
  await importOutline(
    page,
    [
      'sequenceDiagram',
      '  actor K as Kunde',
      '  participant W as Webshop',
      '  K->>W: bestil',
      '  alt på lager',
      '    W-->>K: ok',
      '  else udsolgt',
      '    W-)K: beklager',
      '  end',
    ].join('\n'),
    'Mermaid (sequence)',
  );
  await expect(node(page, 'Webshop')).toBeAttached();
  await expect(page.locator('.seq-tab')).toHaveText('alt');
  // Én bjælke pr. gren: Webshop er aktiv før alt, svaret i første gren lukker den, og den anden gren
  // lader den stå til sin sidste besked.
  await expect(page.locator('.seq-bar')).toHaveCount(2);
  const exported = await exportMermaid(page);
  expect(exported.text).toBe(
    [
      '---',
      'title: Sequence diagram',
      '---',
      'sequenceDiagram',
      '  actor P1 as Kunde',
      '  participant P2 as Webshop',
      '  P1->>P2: bestil',
      '  activate P2',
      '  alt på lager',
      '    P2-->>P1: ok',
      '    deactivate P2',
      '  else udsolgt',
      '    P2-)P1: beklager',
      '  end',
      '',
    ].join('\n'),
  );
});
