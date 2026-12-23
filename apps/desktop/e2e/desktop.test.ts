// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import assert from 'node:assert/strict';
import type { ChildProcess } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  chooseDirectory,
  chooseFile,
  closeDialogs,
  missingTools,
  Session,
  startDriver,
  waitFor,
  x11,
} from './driver.ts';

/**
 * End-to-end-tests af den rigtige desktop-app (Tauri + WebKitGTK) via
 * tauri-driver. De native dele testes hele vejen: GTK-fildialogerne (styret
 * med xdotool), Tauri's fs-plugin og rettigheder, tastaturgenvejen Ctrl+S og
 * vinduestitlen. Køres via run-headless.ts på en virtuel skærm (Xvfb).
 */

const here = dirname(fileURLToPath(import.meta.url));
const APP = resolve(here, '../src-tauri/target/debug/schemawerk-desktop');
const PORT = 4444;
// Appens fs-rettigheder gælder $HOME, så testfilerne skal ligge der (ikke i /tmp).
const DIR = join(homedir(), '.cache', 'schemawerk-desktop-e2e', String(Date.now()));

const missing = missingTools(APP);

describe('desktop-app', { skip: missing.length ? `mangler ${missing.join(', ')}` : false }, () => {
  let driver: ChildProcess | undefined;
  let session: Session;
  let pid = 0;
  let main = '';

  /** Appens tilstand set fra editorens API i webview'et. */
  const state = () =>
    session.execute<{
      title: string;
      fileName: string | null;
      nodes: { id: string; type: string; text: string; data: Record<string, unknown> }[];
      edges: { id: string; data: Record<string, unknown> }[];
    }>(
      `const s = window.schemawerk.store.getState();
       return JSON.parse(JSON.stringify({
         title: s.doc.metadata.title, fileName: s.fileName, nodes: s.doc.nodes, edges: s.doc.edges,
       }));`,
    );
  /** Starter en API-handling uden at vente på den (en fildialog blokerer den). */
  const start = (call: string) => session.execute(`void window.schemawerk.${call}; return true;`);

  before(async () => {
    mkdirSync(DIR, { recursive: true });
    driver = await startDriver(PORT);
    session = await Session.create(`http://127.0.0.1:${PORT}`, APP);
    await waitFor('editor-API', () =>
      session.execute<boolean>('return Boolean(window.schemawerk)'),
    );
    pid = Number(execFileSync('pgrep', ['-n', '-f', APP], { encoding: 'utf8' }).trim());
    main = await waitFor('hovedvindue', () => x11.windows(pid)[0]);
  });

  afterEach(() => closeDialogs(pid));

  after(async () => {
    await session?.close().catch(() => undefined);
    driver?.kill();
    rmSync(DIR, { recursive: true, force: true });
  });

  it('starter på velkomstskærmen og åbner editoren ved valg af diagramtype', async () => {
    assert.equal(await session.title(), 'Schemawerk');
    await waitFor('vinduestitel', () => x11.name(main) === 'Schemawerk');
    await session.click(await session.find('.dmx-welcome-card', 'UML class diagram'));
    assert.ok(await session.find('.react-flow'));
    await waitFor('vinduestitel', () => x11.name(main).endsWith('– Schemawerk'));
    assert.match(await session.title(), /– Schemawerk$/);
  });

  it('Om-dialogen viser copyright og tredjepartslicenserne fra det indlejrede build', async () => {
    await session.click(await session.find('button[aria-label="About Schemawerk"]'));
    const dialog = await session.find('[role=dialog]', 'About Schemawerk');
    assert.ok(dialog);
    const text = () =>
      session.execute<string>("return document.querySelector('[role=dialog]')?.textContent ?? ''");
    assert.match(await text(), /Copyright \(c\) 2026 Henrik Juhl\. All rights reserved\./);
    assert.match(await text(), /Version \d+\.\d+/);
    await session.click(await session.find('[role=dialog] button', 'Third-party licenses'));
    const licenses = await waitFor('tredjepartslicenser', async () => {
      const t = await session.execute<string>(
        "return document.querySelector('.dmx-about-licenses')?.textContent ?? ''",
      );
      return t.length > 0 ? t : null;
    });
    // Både npm-pakker og Rust-crates fra Tauri-binæren er med.
    assert.match(licenses, /Third-party software notices and licenses/);
    assert.match(licenses, /react-dom/);
    assert.match(licenses, /\ntauri \d/);
    await session.click(await session.find('[role=dialog] button', 'Close'));
    await waitFor(
      'dialogen lukker',
      async () =>
        (await session.execute<number>(
          "return document.querySelectorAll('[role=dialog]').length",
        )) === 0,
    );
  });

  it('importerer Mermaid (sekvens) via værktøjslinjen og tegner rammer og bjælker', async () => {
    await session.click(await session.find('button', 'Import'));
    await session.click(await session.find('[role=menuitem]', 'Mermaid (sequence)'));
    const text = [
      '---',
      'title: Bestilling',
      '---',
      'sequenceDiagram',
      'actor K as Kunde',
      'participant W as Webshop',
      'K->>W: bestil',
      'alt paa lager',
      'W-->>K: ok',
      'else udsolgt',
      'W-)K: beklager',
      'end',
    ].join('\n');
    await session.type(await session.find('[role=dialog] textarea'), text);
    await session.click(await session.find('[role=dialog] button', 'Import'));
    const doc = await waitFor('importeret dokument', async () => {
      const s = await state();
      return s.title === 'Bestilling' ? s : null;
    });
    assert.deepEqual(
      doc.nodes.map((n) => [n.type, n.text]),
      [
        ['uml.seq-actor', 'Kunde'],
        ['uml.participant', 'Webshop'],
        ['uml.fragment', 'paa lager'],
        ['uml.else', 'udsolgt'],
      ],
    );
    // Én bjælke pr. gren: Webshop er aktiv før alt, svaret i første gren lukker den, og den anden gren
    // lader den stå til sin sidste besked.
    assert.equal(
      await waitFor('bjælke', () =>
        session.execute<number>("return document.querySelectorAll('.seq-bar').length"),
      ),
      2,
    );
    assert.ok(await session.find('.seq-tab', 'alt'));
  });

  it('Gem som går gennem GTK-dialogen og skriver filen med fs-pluginnet', async () => {
    const path = join(DIR, 'bestilling.swerk');
    const known = x11.windows(pid);
    await start('saveAs()');
    await chooseFile(pid, known, path, 'save');
    await waitFor('gemt fil', () => existsSync(path));
    const saved = JSON.parse(readFileSync(path, 'utf8')) as {
      format: string;
      nodes: { text: string }[];
    };
    assert.equal(saved.format, 'schemawerk');
    assert.ok(saved.nodes.some((n) => n.text === 'Webshop'));
    assert.equal((await state()).fileName, 'bestilling.swerk');
    await waitFor('titel uden ændringsmærke', () => {
      const name = x11.name(main);
      return !name.startsWith('•') && /bestilling/i.test(name);
    });
  });

  it('Ctrl+S gemmer ændringer til samme fil (genvej i appen, ingen GTK-menulinje)', async () => {
    const path = join(DIR, 'bestilling.swerk');
    await session.execute(
      `const s = window.schemawerk.store.getState();
       const id = s.doc.nodes.find((n) => n.text === 'Webshop').id;
       s.dispatch({ command: s.type.editText(s.context(), id, 'Netbutik') });
       return true;`,
    );
    await waitFor('ændringsmærke i titlen', () => x11.name(main).startsWith('•'));
    x11.activate(main);
    x11.key('ctrl+s');
    await waitFor('filen er opdateret', () => readFileSync(path, 'utf8').includes('Netbutik'));
    await waitFor('ændringsmærket forsvinder', () => !x11.name(main).startsWith('•'));
  });

  it('Åbn går gennem GTK-dialogen og læser filen', async () => {
    const source = JSON.parse(readFileSync(join(DIR, 'bestilling.swerk'), 'utf8')) as {
      metadata: { title: string };
    };
    source.metadata.title = 'Åbnet fra disk';
    const path = join(DIR, 'andet.swerk');
    writeFileSync(path, JSON.stringify(source));
    const known = x11.windows(pid);
    await start('open()');
    await chooseFile(pid, known, path, 'open');
    const opened = await waitFor('åbnet dokument', async () => {
      const s = await state();
      return s.title === 'Åbnet fra disk' ? s : null;
    });
    assert.equal(opened.fileName, 'andet.swerk');
    assert.ok(opened.nodes.some((n) => n.text === 'Netbutik'));
  });

  it('eksporterer Mermaid som tekst og PNG som binær fil', async () => {
    const mmd = join(DIR, 'bestilling.mmd');
    let known = x11.windows(pid);
    await start("exportAs('text:mermaid')");
    await chooseFile(pid, known, mmd, 'save');
    const text = await waitFor('Mermaid-fil', () => existsSync(mmd) && readFileSync(mmd, 'utf8'));
    assert.match(text, /^---\ntitle: Åbnet fra disk\n---\nsequenceDiagram\n/);
    assert.match(text, / {2}alt paa lager\n/);

    const png = join(DIR, 'bestilling.png');
    known = x11.windows(pid);
    await start("exportAs('png')");
    await chooseFile(pid, known, png, 'save');
    const bytes = await waitFor('PNG-fil', () => existsSync(png) && readFileSync(png));
    assert.deepEqual([...bytes.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  });
  it('en .diagrammix-fil fra før omdøbningen åbnes, og Gem skriver en ny .swerk-fil', async () => {
    const current = JSON.parse(readFileSync(join(DIR, 'andet.swerk'), 'utf8')) as Record<
      string,
      unknown
    > & { metadata: { title: string } };
    const old = {
      ...current,
      format: 'diagrammix',
      schemaVersion: 1,
      metadata: { ...current.metadata, title: 'Fra gammel fil' },
    };
    const legacyPath = join(DIR, 'gammel.diagrammix');
    const legacyText = JSON.stringify(old);
    writeFileSync(legacyPath, legacyText);
    let known = x11.windows(pid);
    await start('open()');
    await chooseFile(pid, known, legacyPath, 'open');
    await waitFor('åbnet gammel fil', async () => {
      const s = await state();
      return s.title === 'Fra gammel fil' && s.fileName === 'gammel.diagrammix';
    });

    // Gem viser en gem-dialog (den gamle fil overskrives ikke).
    const newPath = join(DIR, 'gammel.swerk');
    known = x11.windows(pid);
    await start('save()');
    await chooseFile(pid, known, newPath, 'save');
    await waitFor('ny .swerk-fil', () => existsSync(newPath));
    const saved = JSON.parse(readFileSync(newPath, 'utf8')) as {
      format: string;
      schemaVersion: number;
    };
    assert.equal(saved.format, 'schemawerk');
    assert.equal(saved.schemaVersion, 5);
    assert.equal(readFileSync(legacyPath, 'utf8'), legacyText);
    await waitFor('filnavn .swerk', async () => (await state()).fileName === 'gammel.swerk');
  });

  it('ER-diagram: entiteter, attributter og relation; gemmes, åbnes og eksporteres til SQL', async () => {
    await start("newDocument('er')");
    await waitFor('ER-diagram', async () => (await state()).nodes[0]?.type === 'er.entity');
    // Ny entitet via værktøjslinjen; indhold via editoren (samme kommandoer som formularen).
    await session.click(await session.find('button', 'New entity'));
    await session.execute(
      `const s = window.schemawerk.store.getState();
       s.commitEdit('orders\\nid: int PK');
       const t = window.schemawerk.store.getState();
       const [a, b] = t.doc.nodes;
       t.dispatch({ command: t.type.editText(t.context(), a.id, 'customer\\nid: int PK\\nemail: varchar(255) UQ NN') });
       const u = window.schemawerk.store.getState();
       const edge = u.type.connect(u.context(), a.id, b.id, 'er.non-identifying');
       u.dispatch(edge);
       const v = window.schemawerk.store.getState();
       const fk = v.type.actions.find((x) => x.id === 'add-foreign-key');
       v.dispatch(fk.run({ ...v.context(), selection: edge.select }));
       return true;`,
    );
    const built = await waitFor('ER-indhold', async () => {
      const s = await state();
      return s.edges.length === 1 && s.nodes.some((n) => n.text === 'orders') ? s : null;
    });
    const orders = built.nodes.find((n) => n.text === 'orders');
    assert.deepEqual(
      (orders?.data.attributes as { name: string }[]).map((a) => a.name),
      ['id', 'customer_id'],
    );
    assert.ok(await session.find('.er-entity-header', 'customer'));

    const path = join(DIR, 'shop.swerk');
    let known = x11.windows(pid);
    await start('saveAs()');
    await chooseFile(pid, known, path, 'save');
    await waitFor('gemt ER-fil', () => existsSync(path));
    assert.equal(JSON.parse(readFileSync(path, 'utf8')).diagramType, 'er');

    await start("newDocument('mindmap')");
    await waitFor('mind map', async () => (await state()).nodes[0]?.type === 'mindmap.root');
    known = x11.windows(pid);
    await start('open()');
    await chooseFile(pid, known, path, 'open');
    const opened = await waitFor('åbnet ER-fil', async () => {
      const s = await state();
      return s.fileName === 'shop.swerk' ? s : null;
    });
    assert.deepEqual(opened.nodes, built.nodes);

    const sql = join(DIR, 'shop.sql');
    known = x11.windows(pid);
    await start("exportAs('text:sql-postgresql')");
    await chooseFile(pid, known, sql, 'save');
    const text = await waitFor('SQL-fil', () => existsSync(sql) && readFileSync(sql, 'utf8'));
    assert.match(
      text,
      /CREATE TABLE customer \(\n {2}id int NOT NULL,\n {2}email varchar\(255\) NOT NULL UNIQUE,/,
    );
    assert.match(
      text,
      /ALTER TABLE orders ADD CONSTRAINT fk_orders_customer_id FOREIGN KEY \(customer_id\) REFERENCES customer \(id\);/,
    );
  });

  it('eksempler åbnes fra velkomstskærmen og menuen som nye dokumenter; Gem beder om et filnavn', async () => {
    await start('goHome()');
    await session.click(await session.find('button[data-example="uml-class:basics"]'));
    const fromWelcome = await waitFor('eksempel fra velkomstskærmen', async () => {
      const s = await state();
      return s.title === 'Customer and order' ? s : null;
    });
    assert.equal(fromWelcome.fileName, null);
    assert.ok(fromWelcome.nodes.length >= 2);

    await session.click(await session.find('button', 'Examples'));
    await session.click(await session.find('[role=menuitem]', 'Login with token'));
    const fromMenu = await waitFor('eksempel fra menuen', async () => {
      const s = await state();
      return s.title === 'Login with token' ? s : null;
    });
    assert.equal(fromMenu.fileName, null);

    // Gem går gennem gem-dialogen (eksemplet har intet filnavn), og eksemplet selv røres ikke.
    const path = join(DIR, 'login.swerk');
    const known = x11.windows(pid);
    await start('save()');
    await chooseFile(pid, known, path, 'save');
    await waitFor('gemt eksempel', () => existsSync(path));
    const saved = JSON.parse(readFileSync(path, 'utf8')) as { id: string; diagramType: string };
    assert.equal(saved.diagramType, 'uml-sequence');
    assert.notEqual(saved.id, 'example-login');
    await waitFor('filnavn', async () => (await state()).fileName === 'login.swerk');
  });
  it('en ændring af den åbne fil udefra (fx en AI) indlæses på lærredet som ét undo-trin', async () => {
    // Det forrige eksempel er gemt som login.swerk og er stadig åbent.
    const path = join(DIR, 'login.swerk');
    const before = await state();
    assert.equal(before.fileName, 'login.swerk');
    const file = JSON.parse(readFileSync(path, 'utf8')) as {
      nodes: { type: string; text: string }[];
    };
    const target = file.nodes.find((n) => n.type === 'uml.participant');
    assert.ok(target);
    const oldText = target.text;
    target.text = 'Skrevet udefra';
    writeFileSync(path, JSON.stringify(file));

    await waitFor('ændringen i dokumentet', async () =>
      (await state()).nodes.some((n) => n.text === 'Skrevet udefra'),
    );
    assert.ok(await session.find('.react-flow__node', 'Skrevet udefra'));
    // Filen er det samme som dokumentet: intet ændringsmærke, og ingen ny fil er skrevet.
    assert.ok(!x11.name(main).startsWith('•'));

    // Ét undo gendanner den tidligere version (og dokumentet er så ændret i forhold til filen).
    await session.execute('window.schemawerk.store.getState().undo(); return true;');
    await waitFor('fortrudt ændring', async () => {
      const s = await state();
      return (
        s.nodes.some((n) => n.text === oldText) && !s.nodes.some((n) => n.text === 'Skrevet udefra')
      );
    });
    await waitFor('ændringsmærke efter fortryd', () => x11.name(main).startsWith('•'));
  });
  it('kodeimport: vælger en mappe med EF Core-kode og får et ER-diagram', async () => {
    const project = join(DIR, 'shopcode');
    cpSync(resolve(here, '../../../packages/code-sync/fixtures/efcore'), project, {
      recursive: true,
    });
    // Det forrige trin efterlod et ændret dokument; markér det som gemt, så der ikke spørges.
    await session.execute(
      'const s = window.schemawerk.store.getState(); s.markSaved(s.doc, s.fileName ?? "x", s.fileRef); return true;',
    );
    await start('openCodeImport()');
    const known = x11.windows(pid);
    await session.click(await session.find('button', 'Choose folder…'));
    await chooseDirectory(pid, known, project);
    await session.find('[data-testid=code-summary]', 'Found 2 C# file(s)');
    await session.execute(
      "document.querySelectorAll('input[name=code-target]')[1].click(); return true;",
    );
    await waitFor('ER valgt', () =>
      session.execute<boolean>(
        "return document.querySelectorAll('input[name=code-target]')[1].checked",
      ),
    );
    await session.click(await session.find('[role=dialog] button.dmx-primary', 'Import'));
    const built = await waitFor('ER-diagram fra kode', async () => {
      const s = await state();
      return s.nodes.some((n) => n.type === 'er.entity' && n.text === 'Customers') ? s : null;
    });
    assert.equal(built.nodes.length, 5);
    assert.equal(built.edges.length, 4);
  });
  it('kodeimport: hver fokus-tilstand, og et navnerum fravalgt i træet', async () => {
    const project = join(DIR, 'focus');
    cpSync(resolve(here, '../../../packages/code-sync/fixtures/focus-cqrs'), project, {
      recursive: true,
    });
    const press = (css: string) =>
      session.execute(`document.querySelector(${JSON.stringify(css)}).click(); return true;`);
    const focus = (index: number) =>
      session.execute(
        `document.querySelectorAll('input[name=code-focus]')[${index}].click(); return true;`,
      );

    /** Importerer mappen med de valg `choose` laver, og venter på præcis de navne. */
    async function importing(
      choose: () => Promise<unknown>,
      expected: (names: string[]) => boolean,
    ) {
      await session.execute(
        'const s = window.schemawerk.store.getState(); s.markSaved(s.doc, s.fileName ?? "x", s.fileRef); return true;',
      );
      await start('openCodeImport()');
      const known = x11.windows(pid);
      await session.click(await session.find('button', 'Choose folder…'));
      await chooseDirectory(pid, known, project);
      await session.find('[data-testid=code-tree]');
      await choose();
      await session.click(await session.find('[role=dialog] button.dmx-primary', 'Import'));
      await waitFor('klassediagram med de valgte typer', async () =>
        expected((await state()).nodes.map((n) => n.text).sort()),
      );
      await waitFor('dialogen lukker', () =>
        session.execute<boolean>("return !document.querySelector('[role=dialog]')"),
      );
    }

    /** Det fokus, det importerede diagram husker (to fokus kan tegne de samme klasser). */
    const usedFocus = () =>
      session.execute<string>(
        'return window.schemawerk.store.getState().doc.nodes[0].data.code.settings.filter.focus',
      );
    const data = (names: string[]) =>
      names.join() === 'Customer,Entity<TId>,Money,Order,OrderLine,OrderStatus';

    // Radioknapperne: datamodellen, og under «Flere valg» domænemodel, projekter og alt.
    // Datamodel (EF Core), forvalgt.
    await importing(async () => undefined, data);
    assert.equal(await usedFocus(), 'ef');
    // Domænemodel: her de samme klasser som datamodellen.
    await importing(() => focus(1), data);
    assert.equal(await usedFocus(), 'domain');
    // Projekter: kun Shop.Application tilbage.
    await importing(
      async () => {
        await focus(2);
        for (const name of ['Api', 'Checks', 'Domain', 'Infrastructure'])
          await session.execute(
            `[...document.querySelectorAll('[role=dialog] label')].find((l) => l.textContent.trim() === 'Shop.${name}').querySelector('input').click(); return true;`,
          );
      },
      (names) => names.join() === 'IClock',
    );
    // Alt.
    await importing(
      () => focus(3),
      (names) => names.includes('OrderTests') && names.includes('PlaceOrderHandler'),
    );
    // Et navnerum fravalgt i træet.
    await importing(
      async () => {
        await focus(1);
        await press('input[aria-label="Shop.Domain/Entities"]');
      },
      (names) => names.join() === 'CustomerId,Entity<TId>,Money',
    );
  });

  it('kodeimport: nedarvede medlemmer med og uden indfoldning', async () => {
    const project = join(DIR, 'focus');
    const attributes = async () =>
      session.execute<string>(
        "return JSON.stringify(window.schemawerk.store.getState().doc.nodes.find((n) => n.text === 'Customer')?.data.attributes ?? null)",
      );
    for (const fold of [true, false]) {
      await session.execute(
        'const s = window.schemawerk.store.getState(); s.markSaved(s.doc, s.fileName ?? "x", s.fileRef); return true;',
      );
      await start('openCodeImport()');
      const known = x11.windows(pid);
      await session.click(await session.find('button', 'Choose folder…'));
      await chooseDirectory(pid, known, project);
      await session.find('[data-testid=code-tree]');
      // Det forrige trin fravalgte en gren; begynd forfra med fokus, og sæt indfoldningen.
      await session.execute(
        `const boxes = [...document.querySelectorAll('[role=dialog] label')];
         document.querySelectorAll('input[name=code-focus]')[1].click();
         document.querySelectorAll('input[name=code-focus]')[0].click();
         const box = boxes.find((l) => l.textContent.trim() === 'Fold inherited members into the classes').querySelector('input');
         if (box.checked !== ${fold}) box.click();
         return true;`,
      );
      await session.click(await session.find('[role=dialog] button.dmx-primary', 'Import'));
      await waitFor('dialogen lukker', () =>
        session.execute<boolean>("return !document.querySelector('[role=dialog]')"),
      );
      await waitFor(fold ? 'foldede medlemmer' : 'basisklasse', async () => {
        const names = (await state()).nodes.map((n) => n.text);
        return names.includes('Entity<TId>') === !fold;
      });
      assert.equal((await attributes()).includes('Id: CustomerId'), fold);
    }
  });

  it('kodeimport: «Opdater fra kode» tilføjer en ny kolonne og bevarer diagrammet', async () => {
    const project = join(DIR, 'updated');
    mkdirSync(project, { recursive: true });
    const write = (extra: string) =>
      writeFileSync(
        join(project, 'Db.cs'),
        `public class Customer { public int Id {get;set;} ${extra} }
public class Db : DbContext { public DbSet<Customer> Customers { get; set; } }`,
      );
    const choose = async () => {
      const known = x11.windows(pid);
      await session.click(await session.find('button', 'Choose folder…'));
      await chooseDirectory(pid, known, project);
    };
    const columns = () =>
      session.execute<string>(
        'return JSON.stringify(window.schemawerk.store.getState().doc.nodes[0]?.data ?? null)',
      );

    write('');
    await session.execute(
      'const s = window.schemawerk.store.getState(); s.markSaved(s.doc, s.fileName ?? "x", s.fileRef); return true;',
    );
    await start('openCodeImport()');
    await choose();
    await session.find('[data-testid=code-summary]');
    await session.execute(
      "document.querySelectorAll('input[name=code-target]')[1].click(); return true;",
    );
    await session.click(await session.find('[role=dialog] button.dmx-primary', 'Import'));
    await waitFor('ER-diagrammet', async () => (await columns()).includes('"Id"'));

    write('public int Points {get;set;}');
    await session.click(await session.find('button', 'Import'));
    await session.click(await session.find('[role=menuitem]', 'Update from code…'));
    await choose();
    await session.click(await session.find('[role=dialog] button.dmx-primary', 'Show changes'));
    await waitFor('ændringslisten', () =>
      session.execute<boolean>(
        "return Boolean(document.querySelector('[data-testid=code-changes]')?.textContent.includes('Customers.Points'))",
      ),
    );
    await session.click(await session.find('[role=dialog] button.dmx-primary', 'Update diagram'));
    await waitFor('kolonnen', async () => (await columns()).includes('Points'));
  });

  it('mind map-formater: FreeMind, OPML og XMind importeres fra fil, og mind map eksporteres til Mermaid', async () => {
    const mindmapFixtures = resolve(here, '../../../packages/diagrams/mindmap/fixtures');
    // Dokumentet skal være gemt, så importen ikke spørger med en native bekræftelse.
    const markSaved = () =>
      session.execute(
        "const s = window.schemawerk.store.getState(); s.markSaved(s.doc, s.fileName ?? 'x', s.fileRef); return true;",
      );
    const importFile = async (format: string, path: string, pick: string) => {
      await markSaved();
      await session.click(await session.find('button', 'Import'));
      await session.click(await session.find('[role=menuitem]', format));
      const known = x11.windows(pid);
      await session.click(await session.find('[role=dialog] button', pick));
      await chooseFile(pid, known, path, 'open');
    };

    await importFile('FreeMind', join(mindmapFixtures, 'freeplane-trip.mm'), 'From file…');
    await session.click(await session.find('[role=dialog] button.dmx-primary', 'Import'));
    const trip = await waitFor('FreeMind-dokument', async () => {
      const s = await state();
      return s.nodes.some((n) => n.text === 'Things to see') ? s : null;
    });
    assert.ok(trip.nodes.length >= 10);

    await importFile('OPML', join(mindmapFixtures, 'opml-tool.opml'), 'From file…');
    await session.click(await session.find('[role=dialog] button.dmx-primary', 'Import'));
    await waitFor('OPML-dokument', async () => (await state()).title === 'Projektidéer');

    // XMind: en zip med content.json, fra en midlertidig mappe (python3 pakker zip uden afhængigheder).
    const xmindDir = join(DIR, 'xmind');
    mkdirSync(xmindDir, { recursive: true });
    cpSync(join(mindmapFixtures, 'xmind', 'content.json'), join(xmindDir, 'content.json'));
    execFileSync('python3', ['-m', 'zipfile', '-c', join(DIR, 'plan.xmind'), 'content.json'], {
      cwd: xmindDir,
    });
    await importFile('XMind', join(DIR, 'plan.xmind'), 'Choose file…');
    await session.click(await session.find('[role=dialog] button.dmx-primary', 'Import'));
    await waitFor('XMind-dokument', async () => (await state()).title === 'Forår');

    const mmd = join(DIR, 'forår.mmd');
    const known = x11.windows(pid);
    await start("exportAs('text:mermaid-mindmap')");
    await chooseFile(pid, known, mmd, 'save');
    const text = await waitFor(
      'Mermaid mindmap-fil',
      () => existsSync(mmd) && readFileSync(mmd, 'utf8'),
    );
    assert.match(text, /^---\ntitle: Forår\n---\nmindmap\n/);
  });
  it('billede på en mind map-node: indsættes via udklipsholderen, fortrydes, gemmes, åbnes og eksporteres', async () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#3a7"/></svg>';
    const hasImage = (s: { nodes: { data: Record<string, unknown> }[] }) =>
      s.nodes.some((n) => n.data.image !== undefined);
    const root = (await state()).nodes[0]?.text ?? '';
    await session.click(await session.find('[data-testid="diagram-node"]', root));
    await session.execute(
      `const data = new DataTransfer();
       data.items.add(new File([${JSON.stringify(svg)}], 'pic.svg', { type: 'image/svg+xml' }));
       window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data }));
       return true;`,
    );
    await waitFor('billede på noden', async () => (hasImage(await state()) ? true : null));
    await start('undo()');
    await waitFor('billedet fortrudt', async () => (hasImage(await state()) ? null : true));
    await start('redo()');
    await waitFor('billedet gendannet', async () => (hasImage(await state()) ? true : null));

    const swerk = join(DIR, 'billede.swerk');
    let known = x11.windows(pid);
    await start('saveAs()');
    await chooseFile(pid, known, swerk, 'save');
    await waitFor(
      'gemt med billede',
      () => existsSync(swerk) && readFileSync(swerk, 'utf8').includes('"assets"'),
    );

    const svgOut = join(DIR, 'billede.svg');
    known = x11.windows(pid);
    await start("exportAs('svg')");
    await chooseFile(pid, known, svgOut, 'save');
    const svgText = await waitFor(
      'SVG med billede',
      () => existsSync(svgOut) && readFileSync(svgOut, 'utf8'),
    );
    assert.match(svgText, /<image href="data:image\/svg\+xml;base64,/);

    const pngOut = join(DIR, 'billede.png');
    known = x11.windows(pid);
    await start("exportAs('png')");
    await chooseFile(pid, known, pngOut, 'save');
    const bytes = await waitFor(
      'PNG med billede',
      () => existsSync(pngOut) && readFileSync(pngOut),
    );
    assert.deepEqual([...bytes.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);

    known = x11.windows(pid);
    await start('open()');
    await chooseFile(pid, known, swerk, 'open');
    const reopened = await waitFor('genåbnet med billede', async () => {
      const s = await state();
      return hasImage(s) && s.fileName === 'billede.swerk' ? s : null;
    });
    assert.ok(hasImage(reopened));

    // FreeMind-eksport: .mm-filen og en Images-mappe med billedet ved siden af den.
    const mm = join(DIR, 'billede.mm');
    known = x11.windows(pid);
    await start("exportAs('text:freemind')");
    await chooseFile(pid, known, mm, 'save');
    const mmText = await waitFor(
      '.mm med billede',
      () => existsSync(mm) && readFileSync(mm, 'utf8'),
    );
    assert.match(mmText, /NAME="ExternalObject"/);
    // Billederne skrives før .mm-filen, så mappen og billedet er der, når .mm-filen er der.
    const imagesDir = join(DIR, 'Images');
    const image = await waitFor('Images-mappen med billedet', () => {
      if (!existsSync(imagesDir)) return null;
      return readdirSync(imagesDir).find((name) => name.endsWith('.svg')) ?? null;
    });
    assert.match(image, /\.svg$/);
  });

  it('ikoner og markører: Alt+tal, ikonvælgeren, fortryd, gem, åbn og SVG med vektorikon', async () => {
    const root = (await state()).nodes[0]?.text ?? '';
    const dataOfRoot = async () => (await state()).nodes.find((n) => n.text === root)?.data ?? {};
    const hasRocket = async () =>
      ((await dataOfRoot()).icons as string[] | undefined)?.includes('lucide:rocket') === true;

    const rootNode = await session.find('[data-testid="diagram-node"]', root);
    // Fokus og klik: lærredet skal have fokus, så tastaturgenvejene rammer det valgte element.
    await session.execute('arguments[0].focus(); arguments[0].click(); return true;', [rootNode]);
    // Musen: ikonvælgeren åbnes fra værktøjslinjen, markøren sættes i markørfanen. Tastaturgenvejene
    // testes i web-e2e (xdotool-tastetryk når ikke Alt+tal i Xvfb-opsætningen).
    const clickByText = (label: string, selector: string) =>
      session.execute(
        `const el = [...document.querySelectorAll(arguments[0])].find(
           (b) => b.getClientRects().length > 0 && b.textContent.trim() === arguments[1]);
         if (!el) return false; el.click(); return true;`,
        [selector, label],
      );
    const pickerOpen = () =>
      session.execute<boolean>(
        `return document.querySelector('[role="dialog"] input[type="search"]') !== null;`,
      );
    await waitFor('ikonknappen', () =>
      clickByText('Icons', 'button').then((ok) => (ok ? true : null)),
    );
    await waitFor('ikonvælgeren åbnes', async () => ((await pickerOpen()) ? true : null));
    await session.execute(
      `[...document.querySelectorAll('[role="tab"]')].find((t) => t.textContent.trim() === 'Markers')?.click(); return true;`,
    );
    await waitFor('prioritet 4 på noden', async () => {
      await session.execute(
        `document.querySelector('[aria-label="Priority 4"]')?.click(); return true;`,
      );
      return ((await dataOfRoot()).markers as string[] | undefined)?.includes('priority:4')
        ? true
        : null;
    });
    x11.key('Escape');
    await waitFor('ikonvælgeren lukkes', async () => ((await pickerOpen()) ? null : true));
    await waitFor('ikonknappen igen', () =>
      clickByText('Icons', 'button').then((ok) => (ok ? true : null)),
    );
    await waitFor('ikonvælgeren åbnes igen', async () => ((await pickerOpen()) ? true : null));
    await session.type(await session.find('input[type="search"]'), 'rocket');
    await session.execute(
      `document.querySelector('[role="dialog"] [aria-label="rocket"]')?.click(); return true;`,
    );
    await waitFor('raketikonet på noden', async () => ((await hasRocket()) ? true : null));

    await start('undo()');
    await waitFor('ikonet fortrudt', async () => ((await hasRocket()) ? null : true));
    await start('redo()');
    await waitFor('ikonet gendannet', async () => ((await hasRocket()) ? true : null));

    const swerk = join(DIR, 'ikoner.swerk');
    let known = x11.windows(pid);
    await start('saveAs()');
    await chooseFile(pid, known, swerk, 'save');
    await waitFor(
      'gemt med ikon og markør',
      () =>
        existsSync(swerk) &&
        readFileSync(swerk, 'utf8').includes('lucide:rocket') &&
        readFileSync(swerk, 'utf8').includes('priority:4'),
    );
    assert.equal(JSON.parse(readFileSync(swerk, 'utf8')).schemaVersion, 5);

    const svgOut = join(DIR, 'ikoner.svg');
    known = x11.windows(pid);
    await start("exportAs('svg')");
    await chooseFile(pid, known, svgOut, 'save');
    const svgText = await waitFor(
      'SVG med ikon',
      () => existsSync(svgOut) && readFileSync(svgOut, 'utf8'),
    );
    // Lucide-geometrien tegnes som vektor; rådata "lucide:" må ikke med ud.
    assert.match(svgText, /M4\.5 16\.5c/);
    assert.doesNotMatch(svgText, /lucide:/);

    known = x11.windows(pid);
    await start('open()');
    await chooseFile(pid, known, swerk, 'open');
    const reopened = await waitFor('genåbnet med ikon og markør', async () => {
      const s = await state();
      const data = s.nodes.find((n) => n.text === root)?.data ?? {};
      return s.fileName === 'ikoner.swerk' &&
        (data.icons as string[] | undefined)?.includes('lucide:rocket') &&
        (data.markers as string[] | undefined)?.includes('priority:4')
        ? s
        : null;
    });
    assert.ok(reopened);
  });

  it('minikort: knappen slår det til og fra, og valget gemmes i indstillingerne', async () => {
    const count = () =>
      session.execute<number>("return document.querySelectorAll('.dmx-minimap').length");
    const toggle = async () => session.click(await session.find('button[aria-label="Minimap"]'));
    const shown = (await count()) === 1;
    await toggle();
    await waitFor('minikortet skifter', async () => (await count()) === (shown ? 0 : 1));
    const stored = await session.execute<string | null>(
      "return localStorage.getItem('schemawerk.preferences')",
    );
    assert.equal(JSON.parse(stored ?? '{}').minimap, shown ? 'never' : 'always');
    await toggle();
    await waitFor('minikortet skifter tilbage', async () => (await count()) === (shown ? 1 : 0));
  });

  const minimapCount = () =>
    session.execute<number>("return document.querySelectorAll('.dmx-minimap').length");

  it('minikort: Alt+M slår det til og fra med rigtige tastetryk', async () => {
    const shown = await minimapCount();
    x11.activate(main);
    x11.key('alt+m');
    await waitFor('genvejen skifter', async () => (await minimapCount()) === 1 - shown);
    x11.key('alt+m');
    await waitFor('genvejen skifter tilbage', async () => (await minimapCount()) === shown);
  });

  it('minikort: et rigtigt klik flytter udsnittet, og det er ikke med i SVG-eksporten', async () => {
    await start("newDocument('er')");
    await waitFor('ER-diagram', async () => (await state()).nodes[0]?.type === 'er.entity');
    if ((await minimapCount()) === 0) {
      await session.click(await session.find('button[aria-label="Minimap"]'));
      await waitFor('minikort vist', async () => (await minimapCount()) === 1);
    }
    const viewport = () =>
      session.execute<string>(
        "return document.querySelector('.react-flow__viewport').style.transform",
      );
    // Klik nær minikortets nederste højre hjørne med musen (skærmpixels i appens vindue).
    const at = await session.execute<{ x: number; y: number }>(
      `const box = document.querySelector('.dmx-minimap svg').getBoundingClientRect();
       return { x: Math.round((box.left + box.width * 0.9) * devicePixelRatio),
                y: Math.round((box.top + box.height * 0.9) * devicePixelRatio) };`,
    );
    // Udsnittet skal stå stille før klikket, så flytningen kun kan skyldes klikket.
    let last = '';
    const before = await waitFor('udsnittet står stille', async () => {
      await new Promise((done) => setTimeout(done, 300));
      const now = await viewport();
      const still = now === last;
      last = now;
      return still ? now : null;
    });
    x11.activate(main);
    x11.run('mousemove', '--window', main, String(at.x), String(at.y));
    x11.run('click', '1');
    await waitFor('udsnittet flyttes', async () => (await viewport()) !== before);

    const svgOut = join(DIR, 'minikort.svg');
    const known = x11.windows(pid);
    await start("exportAs('svg')");
    await chooseFile(pid, known, svgOut, 'save');
    const svg = await waitFor(
      'SVG-fil',
      () =>
        existsSync(svgOut) &&
        readFileSync(svgOut, 'utf8').includes('</svg>') &&
        readFileSync(svgOut, 'utf8'),
    );
    assert.equal(await minimapCount(), 1);
    assert.match(svg, /<text/);
    assert.doesNotMatch(svg, /minimap/i);
  });

  it('arkitekturoversigt: et eksempel med zoner åbnes, og ikonerne tegnes', async () => {
    // Uafhængig af rækkefølgen: et ændret dokument fra en anden test markeres som gemt, så der ikke
    // spørges, og testen lukker selv sit eksempel igen.
    await session.execute(
      'const s = window.schemawerk.store.getState(); s.markSaved(s.doc, s.fileName ?? "x", s.fileRef); return true;',
    );
    await start("openExample('architecture:hybrid')");
    const doc = await waitFor('eksemplet', async () => {
      const s = await state();
      return s.nodes.some((n) => n.type === 'arch.zone') ? s : null;
    });
    assert.equal(doc.fileName, null);
    assert.equal(doc.nodes.filter((n) => n.type === 'arch.zone').length, 3);
    // Ikonbiblioteket indlæses dovent i webview'et; alle komponenters ikoner skal blive til <svg>.
    for (const icon of ['globe', 'server', 'database', 'warehouse', 'user'])
      await waitFor(`ikonet ${icon}`, () =>
        session.execute<boolean>(
          `return Boolean(document.querySelector('[data-icon="lucide:${icon}"] svg'));`,
        ),
      );
    await start('goHome()');
    await waitFor('velkomstskærmen', () =>
      session.execute<boolean>('return window.schemawerk.store.getState().welcome'),
    );
  });
  it('Flowchart: login-eksemplet åbnes, og Insert indsætter et nyt trin', async () => {
    // Uafhængig af rækkefølgen: et ændret dokument fra en anden test markeres som gemt, og testen
    // går selv tilbage til velkomstskærmen igen.
    await session.execute(
      'const s = window.schemawerk.store.getState(); s.markSaved(s.doc, s.fileName ?? "x", s.fileRef); return true;',
    );
    await start("openExample('flowchart:login')");
    await waitFor('eksemplet', () =>
      session.execute<boolean>(
        `return document.querySelector('[data-testid="diagram-node"][data-node-text="Check password"]') !== null;`,
      ),
    );
    const shapes = () =>
      session.execute<number>(
        `return window.schemawerk.store.getState().doc.nodes.filter((n) => n.type === 'flowchart.shape').length;`,
      );
    const before = await shapes();
    // Et trin markeres med musen; det nye får en pil derfra.
    await session.click(
      await session.find('[data-testid="diagram-node"][data-node-text="Check password"]'),
    );
    x11.activate(main);
    x11.key('Insert');
    await waitFor('det nye trin', async () => (await shapes()) === before + 1);
    x11.key('Return');
    await session.execute(
      'const s = window.schemawerk.store.getState(); s.markSaved(s.doc, s.fileName ?? "x", s.fileRef); return true;',
    );
    await start('goHome()');
    await waitFor('velkomstskærmen', () =>
      session.execute<boolean>('return window.schemawerk.store.getState().welcome'),
    );
  });
  it('Frit diagram: netværkseksemplet åbnes med ikoner og linjer', async () => {
    // Uafhængig af rækkefølgen: et ændret dokument fra en anden test markeres som gemt, og testen
    // går selv tilbage til velkomstskærmen igen.
    await session.execute(
      'const s = window.schemawerk.store.getState(); s.markSaved(s.doc, s.fileName ?? "x", s.fileRef); return true;',
    );
    await start("openExample('freeform:network')");
    for (const icon of ['globe', 'router', 'server', 'database', 'laptop', 'monitor'])
      await waitFor(`ikonet ${icon}`, () =>
        session.execute<boolean>(
          `return Boolean(document.querySelector('[data-icon="lucide:${icon}"] svg'));`,
        ),
      );
    await waitFor('paletten og linjerne', () =>
      session.execute<boolean>(
        `return document.querySelectorAll('.ff-palette button').length > 20 && document.querySelectorAll('[data-testid="free-line"]').length >= 5;`,
      ),
    );
    await session.execute(
      'const s = window.schemawerk.store.getState(); s.markSaved(s.doc, s.fileName ?? "x", s.fileRef); return true;',
    );
    await start('goHome()');
    await waitFor('velkomstskærmen', () =>
      session.execute<boolean>('return window.schemawerk.store.getState().welcome'),
    );
  });
  it('C4-modellen: webshop-eksemplet åbnes, og Ctrl+ned går ned til containerniveauet', async () => {
    // Uafhængig af rækkefølgen: et ændret dokument fra en anden test markeres som gemt, og testen
    // lukker selv sit eksempel igen.
    await session.execute(
      'const s = window.schemawerk.store.getState(); s.markSaved(s.doc, s.fileName ?? "x", s.fileRef); return true;',
    );
    await start("openExample('c4:webshop')");
    await waitFor('eksemplet', () =>
      session.execute<boolean>(
        "return window.schemawerk.store.getState().doc.nodes.some((n) => n.type === 'c4.container');",
      ),
    );
    // Systemkonteksten: systemet markeres med musen og går ned med tastaturet.
    await session.click(
      await session.find('[data-testid="diagram-node"][data-node-text="Webshop"]'),
    );
    x11.activate(main);
    x11.key('ctrl+Down');
    await waitFor('containerniveauet', () =>
      session.execute<boolean>(
        `const s = window.schemawerk.store.getState();
         const system = s.doc.nodes.find((n) => n.type === 'c4.system' && n.text === 'Webshop');
         return system !== undefined && s.scope === system.id
           && document.querySelector('nav[aria-label="Levels"]')?.textContent?.includes('Webshop') === true;`,
      ),
    );
    await waitFor('containerne vises', () =>
      session.execute<boolean>(
        `return [...document.querySelectorAll('[data-testid="diagram-node"]')].some((el) => el.getAttribute('data-node-text') === 'API');`,
      ),
    );
    await start('goHome()');
    await waitFor('velkomstskærmen', () =>
      session.execute<boolean>('return window.schemawerk.store.getState().welcome'),
    );
  });
});
