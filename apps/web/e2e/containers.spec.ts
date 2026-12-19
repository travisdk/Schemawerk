// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { docState, expectViewportSettled, importOutline, newDocument, openApp } from './helpers';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const byText = (page: Page, text: string) =>
  page.locator(`[data-testid="diagram-node"][data-node-text="${text}"]`);

async function box(locator: Locator): Promise<Box> {
  const found = await locator.boundingBox();
  if (!found) throw new Error('mangler boks');
  return found;
}

const center = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const inside = (inner: Box, outer: Box, margin = 0) =>
  inner.x >= outer.x + margin &&
  inner.y >= outer.y + margin &&
  inner.x + inner.width <= outer.x + outer.width - margin &&
  inner.y + inner.height <= outer.y + outer.height - margin;

/** Trækker et element, så dets midtpunkt havner i `to`; `during` kører, mens musen stadig er nede. */
async function dragCenterTo(
  page: Page,
  element: Locator,
  to: { x: number; y: number },
  during?: () => Promise<void>,
) {
  const own = await box(element);
  const grab = { x: own.x + own.width / 2, y: own.y + own.height / 2 };
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  await page.mouse.move(grab.x + 6, grab.y + 6, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 14 });
  await during?.();
  await page.mouse.up();
  await expectViewportSettled(page);
}

interface Setup {
  readonly type: string;
  readonly format: string;
  readonly text: string;
  readonly container: string;
  readonly moving: string;
  readonly containerType: string;
  /** Containere af samme type som andre elementer (tilstande) findes på teksten. */
  readonly containerText?: string;
  /** Der hvor beholderen tages fat i for at flytte den. */
  readonly handle?: string;
}

const SETUPS: readonly Setup[] = [
  {
    type: 'UML use case diagram',
    format: 'PlantUML (use case)',
    text: '@startuml\nrectangle Butik {\n  usecase (Køb) as K\n  usecase (Betal) as B\n}\nusecase (Frit) as F\nK --> B\n@enduml',
    container: 'Butik',
    moving: 'Frit',
    containerType: 'uml.system',
  },
  {
    type: 'UML activity diagram',
    format: 'Mermaid (activity)',
    text: 'flowchart TD\n  subgraph L1 ["Lager"]\n    A["Pak"]\n    B["Send"]\n  end\n  C["Frit"]\n  A --> B\n',
    container: 'Lager',
    moving: 'Frit',
    containerType: 'uml.lane',
  },
  {
    type: 'UML state diagram',
    format: 'PlantUML (state)',
    text: '@startuml\nstate Betaling {\n  state Godkend\n  state Afvis\n  Godkend --> Afvis\n}\nstate Frit\n@enduml',
    container: 'Betaling',
    moving: 'Frit',
    containerType: 'uml.state',
    containerText: 'Betaling',
    handle: '.st-composite-header',
  },
];

for (const setup of SETUPS) {
  test.describe(setup.type, () => {
    test.beforeEach(async ({ page }) => {
      await openApp(page);
      await newDocument(page, setup.type);
      await importOutline(page, setup.text, setup.format);
      await expectViewportSettled(page);
    });

    const container = (page: Page) =>
      setup.containerText
        ? byText(page, setup.containerText)
        : page.locator(`[data-node-type="${setup.containerType}"]`);

    test('et element slippet halvt over kanten med midtpunktet udenfor, lægges helt udenfor', async ({
      page,
    }) => {
      const frame = await box(container(page));
      const moving = byText(page, setup.moving);
      const size = await box(moving);
      // Midtpunktet lidt udenfor højre kant: elementet ville ellers hænge halvt ind.
      const target = { x: frame.x + frame.width + size.width / 4, y: frame.y + frame.height / 2 };
      await dragCenterTo(page, moving, target, async () => {
        await expect(container(page)).not.toHaveAttribute('data-drop-target', 'true');
      });
      const after = await box(moving);
      expect(overlaps(after, await box(container(page)))).toBe(false);
      const doc = await docState(page);
      const data = doc.nodes.find((n) => n.text === setup.moving)?.data;
      expect(data?.system ?? data?.lane ?? data?.parent).toBeUndefined();
    });

    test('beholderen fremhæves under trækket; slip med midtpunktet inde gør elementet til medlem', async ({
      page,
    }) => {
      const frame = await box(container(page));
      const moving = byText(page, setup.moving);
      await dragCenterTo(page, moving, center(frame), async () => {
        await expect(container(page)).toHaveAttribute('data-drop-target', 'true');
      });
      const doc = await docState(page);
      const id = doc.nodes.find((n) =>
        setup.containerText ? n.text === setup.containerText : n.type === setup.containerType,
      )?.id;
      const data = doc.nodes.find((n) => n.text === setup.moving)?.data;
      expect(data?.system ?? data?.lane ?? data?.parent).toBe(id);
      // Helt inden for kanten, med luft rundt om.
      expect(inside(await box(moving), await box(container(page)), 8)).toBe(true);
      await expect(container(page)).not.toHaveAttribute('data-drop-target', 'true');
    });

    test('et medlem trukket ud med midtpunktet udenfor bliver frit og ligger helt udenfor', async ({
      page,
    }) => {
      const frame = await box(container(page));
      const member = byText(page, setup.moving);
      await dragCenterTo(page, member, center(frame));
      const first = await box(container(page));
      await dragCenterTo(page, member, {
        x: first.x + first.width + (await box(member)).width / 4,
        y: first.y + first.height / 2,
      });
      const doc = await docState(page);
      const data = doc.nodes.find((n) => n.text === setup.moving)?.data;
      expect(data?.system ?? data?.lane ?? data?.parent).toBeUndefined();
      expect(overlaps(await box(member), await box(container(page)))).toBe(false);
    });

    test('flyttes beholderen, følger medlemmerne med, og de ligger stadig helt inden for', async ({
      page,
    }) => {
      const doc = await docState(page);
      const members = doc.nodes.filter(
        (n) => (n.data.system ?? n.data.lane ?? n.data.parent) !== undefined,
      );
      expect(members.length).toBeGreaterThan(0);
      const title = container(page)
        .locator(setup.handle ?? '[class*="-title"]')
        .first();
      const before = await box(container(page));
      const t = await box(title);
      await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2);
      await page.mouse.down();
      await page.mouse.move(t.x + t.width / 2 + 40, t.y + t.height / 2 + 80, { steps: 10 });
      await page.mouse.up();
      await expectViewportSettled(page);
      const after = await box(container(page));
      expect(after.x).toBeGreaterThan(before.x + 20);
      for (const m of members) {
        expect(inside(await box(byText(page, m.text)), after)).toBe(true);
      }
    });
  });
}

test('en systemgrænse kan ikke gøres mindre end sine medlemmer', async ({ page }) => {
  await openApp(page);
  await newDocument(page, 'UML use case diagram');
  await importOutline(
    page,
    '@startuml\nrectangle Butik {\n  usecase (Køb) as K\n  usecase (Betal) as B\n}\nK --> B\n@enduml',
    'PlantUML (use case)',
  );
  await expectViewportSettled(page);
  const system = page.locator('[data-node-type="uml.system"]');
  const title = await box(system.locator('.uc-system-title'));
  await page.mouse.click(title.x + title.width / 2, title.y + title.height / 2);
  const handle = await box(page.locator('[data-resize="se"]'));
  const start = center(handle);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x - 600, start.y - 400, { steps: 12 });
  await page.mouse.up();
  await expectViewportSettled(page);
  const frame = await box(system);
  for (const text of ['Køb', 'Betal']) {
    expect(inside(await box(byText(page, text)), frame)).toBe(true);
  }
});
