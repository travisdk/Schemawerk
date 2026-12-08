// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { writeFileSync } from 'node:fs';
import { documentToModel, formatIndex } from '@schemawerk/diagram-er';
import { describe, expect, it } from 'vitest';
import {
  CSPROJ,
  cachedEfCoreVersion,
  dotnetBuild,
  hasCommand,
  removeProject,
  tempProject,
  writeFiles,
} from './compile-helpers';
import { createCodeExportService } from './gen-service';
import { ESHOP_ROOT, GIG_ROOT, SAMPLES, hasSample, readCSharp } from './sample-files';
import { readProjectNullable } from './msbuild';
import { createCodeImportService } from './service';
import { erSignature, reimport, sameStructure } from './test-signatures';
import { nodeWasm } from './test-utils';

/**
 * Integrationstests mod rigtige projekter: GigBooking (kun læst) og Microsofts eShop (hentes med
 * `pnpm fetch:samples`). Findes mappen ikke, springes testene over med en besked.
 */

const importer = createCodeImportService(nodeWasm);
const exporter = createCodeExportService();
const efGenerator = exporter.generatorsFor('er').find((g) => g.id === 'csharp-efcore');
const DOTNET = hasCommand('dotnet');
const EF = cachedEfCoreVersion();

type SampleName = keyof typeof SAMPLES;

async function importEr(name: SampleName, source: 'context' | 'snapshot' = 'context') {
  const s = SAMPLES[name];
  const files = readCSharp(s.root, s.dirs);
  const result = await importer.import(files, {
    languages: ['csharp'],
    includePrivate: false,
    target: 'er',
    efSource: source,
  });
  return { ...result, model: documentToModel(result.document), files };
}

const shape = (m: ReturnType<typeof documentToModel>, table: string) => {
  const e = m.entities.find((x) => x.name === table);
  if (!e) throw new Error(`missing ${table}: ${m.entities.map((x) => x.name).join(', ')}`);
  return {
    columns: e.attributes.length,
    pk: e.attributes.filter((a) => a.pk).map((a) => a.name),
  };
};

const relationsOf = (m: ReturnType<typeof documentToModel>, source: string) =>
  m.relations
    .filter((r) => r.source === source)
    .map((r) => `${r.target}:${r.foreignKey?.columns.join('+')}`)
    .sort();

const indexesOf = (m: ReturnType<typeof documentToModel>, table: string) =>
  (m.entities.find((e) => e.name === table)?.indexes ?? []).map(formatIndex).sort();

const NULLABLE_GUESS = /guessed from the code/;

/** Importerer med filerne ændret (fx uden eller med en anden Nullable i projektfilerne). */
async function importWith(name: SampleName, change: (path: string, text: string) => string | null) {
  const s = SAMPLES[name];
  const files = readCSharp(s.root, s.dirs).flatMap((f) => {
    const text = change(f.path, f.text);
    return text === null ? [] : [{ ...f, text }];
  });
  const result = await importer.import(files, {
    languages: ['csharp'],
    includePrivate: false,
    target: 'er',
    efSource: 'context',
  });
  return { ...result, model: documentToModel(result.document) };
}

function describeSample(root: string, label: string, name: string, body: () => void) {
  const present = hasSample(root);
  if (!present)
    console.warn(`${label} findes ikke (${root}); integrationstestene for ${name} springes over.`);
  describe.skipIf(!present)(`${name} (rigtigt projekt)`, body);
}

describeSample(GIG_ROOT, 'GigBooking', 'GigBooking', () => {
  it('tabeller, kolonner, nøgler og relationer, uden advarsler', async () => {
    const { model, warnings } = await importEr('GigBooking');
    expect(warnings).toEqual([]);
    expect(model.entities.map((e) => e.name).sort()).toEqual(['Artists', 'Gigs', 'Venues']);
    expect(shape(model, 'Artists')).toEqual({ columns: 3, pk: ['Id'] });
    expect(shape(model, 'Gigs')).toEqual({ columns: 4, pk: ['Id'] });
    expect(shape(model, 'Venues')).toEqual({ columns: 7, pk: ['Id'] });
    expect(relationsOf(model, 'Gigs')).toEqual(['Artists:ArtistId', 'Venues:VenueId']);
    const venues = model.entities.find((e) => e.name === 'Venues')?.attributes ?? [];
    expect(venues.find((a) => a.name === 'Location_CountryCode')).toMatchObject({
      type: 'varchar(2)',
      nullable: false,
    });
    expect(venues.find((a) => a.name === 'Id')?.type).toBe('uuid');
  });

  it('hele løsningen (også tests og WebAPI) giver det samme resultat', async () => {
    const all = readCSharp(GIG_ROOT, ['.']);
    const { document, warnings } = await importer.import(all, {
      languages: ['csharp'],
      includePrivate: false,
      target: 'er',
      efSource: 'context',
    });
    expect(warnings).toEqual([]);
    expect(
      documentToModel(document)
        .entities.map((e) => e.name)
        .sort(),
    ).toEqual(['Artists', 'Gigs', 'Venues']);
  });

  it('ModelSnapshot og DbContext giver de samme tabeller, kolonner og nøgler', async () => {
    const context = await importEr('GigBooking');
    const snap = await importEr('GigBooking', 'snapshot');
    expect(sameStructure(context.document, snap.document)).toEqual([]);
  });

  it('frem og tilbage giver samme model, og den genererede kode bygger', async () => {
    await roundTrip('GigBooking');
  });

  it('nullable læses fra projektfilerne (begge projekter har Nullable=enable), uden at gætte', async () => {
    const { files, warnings } = await importEr('GigBooking');
    expect(warnings.some((w) => NULLABLE_GUESS.test(w))).toBe(false);
    const nullable = readProjectNullable(files, () => undefined);
    const sources = files.filter((f) => f.path.endsWith('.cs')).map((f) => f.path);
    expect(sources.length).toBeGreaterThan(10);
    for (const path of sources) expect(nullable.of(path), path).toBe(true);
    const without = await importWith('GigBooking', (path, text) =>
      /\.(csproj|props|targets)$/.test(path) ? null : text,
    );
    expect(without.model.entities.map((e) => e.name).sort()).toEqual(['Artists', 'Gigs', 'Venues']);
  });

  it('har ingen egne indekser; EF Cores automatiske på fremmednøgler vises ikke', async () => {
    const { model } = await importEr('GigBooking');
    expect(model.entities.flatMap((e) => e.indexes ?? [])).toEqual([]);
  });
});

describeSample(ESHOP_ROOT, 'eShop (pnpm fetch:samples)', 'eShop', () => {
  it('Catalog: tabeller, kolonner, nøgler og relationer, uden advarsler', async () => {
    const { model, warnings } = await importEr('Catalog');
    expect(warnings).toEqual([]);
    expect(model.entities.map((e) => e.name).sort()).toEqual([
      'Catalog',
      'CatalogBrand',
      'CatalogType',
      'IntegrationEventLog',
    ]);
    expect(shape(model, 'Catalog')).toEqual({ columns: 12, pk: ['Id'] });
    expect(relationsOf(model, 'Catalog')).toEqual([
      'CatalogBrand:CatalogBrandId',
      'CatalogType:CatalogTypeId',
    ]);
    expect(
      model.entities
        .find((e) => e.name === 'Catalog')
        ?.attributes.find((a) => a.name === 'Embedding')?.type,
    ).toBe('vector(384)');
  });

  it('Ordering: owned Address, backing fields, UseHiLo, enum som tekst og sletteadfærd', async () => {
    const { model, warnings } = await importEr('Ordering');
    expect(warnings).toEqual([]);
    expect(model.entities.map((e) => e.name).sort()).toEqual([
      'IntegrationEventLog',
      'buyers',
      'orderItems',
      'orders',
      'paymentmethods',
      'requests',
    ]);
    expect(shape(model, 'orders')).toEqual({ columns: 11, pk: ['Id'] });
    const orders = model.entities.find((e) => e.name === 'orders')?.attributes ?? [];
    expect(
      orders
        .filter((a) => a.name.startsWith('Address_'))
        .map((a) => a.name)
        .sort(),
    ).toEqual([
      'Address_City',
      'Address_Country',
      'Address_State',
      'Address_Street',
      'Address_ZipCode',
    ]);
    expect(orders.find((a) => a.name === 'OrderStatus')?.type).toBe('varchar(30)');
    expect(orders.find((a) => a.name === 'PaymentMethodId')).toBeDefined();
    const payments = model.entities
      .find((e) => e.name === 'paymentmethods')
      ?.attributes.map((a) => a.name)
      .sort();
    expect(payments).toEqual(['Alias', 'BuyerId', 'Id', 'PaymentToken']);
    expect(relationsOf(model, 'orders')).toEqual([
      'buyers:BuyerId',
      'paymentmethods:PaymentMethodId',
    ]);
    expect(
      model.relations.find((r) => r.source === 'orders' && r.target === 'paymentmethods')?.onDelete,
    ).toBe('Restrict');
    expect(relationsOf(model, 'orderItems')).toEqual(['orders:OrderId']);
    expect(relationsOf(model, 'paymentmethods')).toEqual(['buyers:BuyerId']);
  });

  it('Webhooks: en tabel', async () => {
    const { model, warnings } = await importEr('Webhooks');
    expect(warnings).toEqual([]);
    expect(model.entities.map((e) => e.name)).toEqual(['Subscriptions']);
    expect(shape(model, 'Subscriptions')).toEqual({ columns: 6, pk: ['Id'] });
  });

  it('Identity: IdentityDbContext giver de syv standardtabeller og ApplicationUsers egne kolonner', async () => {
    const { model, warnings } = await importEr('Identity');
    expect(warnings).toEqual([]);
    expect(model.entities.map((e) => e.name).sort()).toEqual([
      'AspNetRoleClaims',
      'AspNetRoles',
      'AspNetUserClaims',
      'AspNetUserLogins',
      'AspNetUserRoles',
      'AspNetUserTokens',
      'AspNetUsers',
    ]);
    expect(shape(model, 'AspNetUsers')).toEqual({ columns: 22, pk: ['Id'] });
    expect(model.relations).toHaveLength(6);
  });

  it.each(['Catalog', 'Ordering', 'Webhooks', 'Identity'] as const)(
    '%s: ModelSnapshot og DbContext giver de samme tabeller, kolonner og nøgler',
    async (name) => {
      const context = await importEr(name);
      const snap = await importEr(name, 'snapshot');
      expect(sameStructure(context.document, snap.document)).toEqual([]);
    },
  );

  it('indekser: HasIndex fra DbContext og ModelSnapshot, og Identitys egne', async () => {
    for (const source of ['context', 'snapshot'] as const) {
      const catalog = (await importEr('Catalog', source)).model;
      expect(indexesOf(catalog, 'Catalog')).toEqual(['IX (Name)']);
      const webhooks = (await importEr('Webhooks', source)).model;
      expect(indexesOf(webhooks, 'Subscriptions')).toEqual(['IX (Type)', 'IX (UserId)']);
      const identity = (await importEr('Identity', source)).model;
      expect(indexesOf(identity, 'AspNetUsers')).toEqual(['IX EmailIndex (NormalizedEmail)']);
    }
  });

  it('nullable læses fra de enkelte projekters .csproj, og Directory.Build.props fra mappen over følger med', async () => {
    const { files, warnings } = await importEr('Ordering');
    expect(warnings).toEqual([]);
    expect(files.map((f) => f.path)).toContain('../Directory.Build.props');
    expect(files.filter((f) => f.path.endsWith('.csproj'))).toHaveLength(3);
    const nullable = readProjectNullable(files, () => undefined);
    expect(nullable.of('Ordering.Domain/AggregatesModel/OrderAggregate/Order.cs')).toBe(
      /<Nullable>enable/.test(
        files.find((f) => f.path === 'Ordering.Domain/Ordering.Domain.csproj')?.text ?? '',
      ),
    );
  });

  it.each(['Catalog', 'Webhooks'] as const)(
    '%s: uden projektfiler gættes nullable, med en besked; med dem gættes der ikke',
    async (name) => {
      const guessed = await importWith(name, (path, text) =>
        /\.(csproj|props|targets)$/.test(path) ? null : text,
      );
      expect(guessed.warnings.some((w) => NULLABLE_GUESS.test(w))).toBe(true);
      expect((await importEr(name)).warnings).toEqual([]);
    },
  );

  it.each(['Catalog', 'Ordering', 'Webhooks', 'Identity'] as const)(
    '%s: frem og tilbage giver samme model, og den genererede kode bygger',
    async (name) => {
      await roundTrip(name);
    },
  );
});

async function roundTrip(name: SampleName) {
  const { document } = await importEr(name);
  if (!efGenerator) throw new Error('mangler generator');
  const { files, warnings } = efGenerator.generate(document, { namespace: 'Sample' });
  expect(warnings).toEqual([]);
  const back = await reimport(files, 'csharp', 'er');
  expect(erSignature(back.document)).toEqual(erSignature(document));
  if (DOTNET && EF) {
    const root = tempProject();
    try {
      writeFiles(root, files);
      writeFileSync(`${root}/Generated.csproj`, CSPROJ(EF));
      const result = dotnetBuild(root);
      expect(result.ok, result.output).toBe(true);
    } finally {
      removeProject(root);
    }
  }
}
