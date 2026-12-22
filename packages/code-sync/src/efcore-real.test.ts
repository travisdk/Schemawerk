// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { documentToModel, formatIndex } from '@schemawerk/diagram-er';
import { beforeAll, describe, expect, it } from 'vitest';
import { createCodeImportService } from './service';
import { sameStructure } from './test-signatures';
import { fixture, nodeWasm } from './test-utils';

/**
 * Sammenligning med rigtig EF Core. `fixtures/efcore-real` er et lille EF Core 10-projekt (SQL Server) med
 * TPH, TPT, TPC, OwnsOne/OwnsMany/OwnsOne med egen tabel, mange-til-mange med og uden UsingEntity og
 * sammensatte, unikke og filtrerede indekser. `Migrations/ShopContextModelSnapshot.cs` er skrevet af
 * `dotnet ef migrations add`, så den er EF Cores egen model; testen kræver ikke dotnet. Skal modellen ændres:
 * opret et projekt med Model.cs og EfCheck.csproj, kør `dotnet ef migrations add Init` og kopiér snapshotten.
 */

const importer = createCodeImportService(nodeWasm);
const files = fixture('efcore-real');

async function load(efSource: 'context' | 'snapshot') {
  const result = await importer.import(files, {
    languages: ['csharp'],
    includePrivate: false,
    target: 'er',
    efSource,
  });
  return { ...result, model: documentToModel(result.document) };
}

let context: Awaited<ReturnType<typeof load>>;
let snapshot: Awaited<ReturnType<typeof load>>;

beforeAll(async () => {
  [context, snapshot] = await Promise.all([load('context'), load('snapshot')]);
});

const table = (m: typeof context, name: string) => {
  const e = m.model.entities.find((x) => x.name === name);
  if (!e) throw new Error(`missing ${name}: ${m.model.entities.map((x) => x.name).join(', ')}`);
  return e;
};
const columnNames = (m: typeof context, name: string) =>
  table(m, name)
    .attributes.map((a) => a.name)
    .sort();

describe('EF Core (rigtig ModelSnapshot): DbContext og ModelSnapshot giver det samme', () => {
  it('tabeller, kolonner, nøgler, nullable, indekser og relationer er ens', () => {
    expect(sameStructure(context.document, snapshot.document)).toEqual([]);
  });

  it('ingen advarsler, og nullable er læst fra projektfilen', () => {
    expect(context.warnings).toEqual([]);
    expect(snapshot.warnings).toEqual([]);
  });

  it('tabelnavnene er EF Cores', () => {
    const names = context.model.entities.map((e) => e.name).sort();
    expect(names).toEqual(
      [
        'Animals',
        'Cars',
        'Circles',
        'Clubs',
        'Courses',
        'Customers',
        'CustomerBilling',
        'Customers_Phones',
        'Enrollment',
        'Joined',
        'Members',
        'Orders',
        'Posts',
        'PostTag',
        'Products',
        'Squares',
        'Students',
        'Suppliers',
        'Suppliers_Faxes',
        'Suppliers_Phones',
        'Tags',
        'Trucks',
        'Vehicles',
      ].sort(),
    );
  });
});

describe('EF Core (rigtig ModelSnapshot): arv', () => {
  it('TPH: én tabel med discriminator og afledte kolonner', () => {
    for (const m of [context, snapshot])
      expect(columnNames(m, 'Animals')).toEqual(
        ['Barks', 'Breed', 'Discriminator', 'Id', 'Indoor', 'Name', 'Nickname'].sort(),
      );
  });

  it('TPT: de afledte tabeller har kun egne kolonner og nøglen', () => {
    for (const m of [context, snapshot]) {
      expect(columnNames(m, 'Cars')).toEqual(['Doors', 'Id']);
      expect(columnNames(m, 'Trucks')).toEqual(['Id', 'Load']);
    }
  });

  it('TPC: ingen tabel til den abstrakte rod, og de konkrete tabeller har alle kolonner', () => {
    for (const m of [context, snapshot]) {
      expect(m.model.entities.some((e) => e.name === 'Shape' || e.name === 'Shapes')).toBe(false);
      expect(columnNames(m, 'Circles')).toEqual(['Id', 'Label', 'Radius']);
      expect(columnNames(m, 'Squares')).toEqual(['Id', 'Label', 'Side']);
    }
  });
});

describe('EF Core (rigtig ModelSnapshot): owned og mange-til-mange', () => {
  it('owned i samme tabel, egen tabel og samlinger (delt type: Ejerens tabel_Navigation)', () => {
    for (const m of [context, snapshot]) {
      expect(columnNames(m, 'Customers')).toEqual(
        ['Email', 'Home_Geo_Lat', 'Home_Geo_Lng', 'Home_Street', 'Home_Zip', 'Id', 'Tax'].sort(),
      );
      expect(columnNames(m, 'CustomerBilling')).toEqual(['CustomerId', 'Iban', 'Note']);
      expect(columnNames(m, 'Customers_Phones')).toEqual(['CustomerId', 'Id', 'Kind', 'Number']);
      expect(columnNames(m, 'Suppliers_Faxes')).toEqual(['Id', 'Kind', 'Number', 'SupplierId']);
    }
  });

  it('mange-til-mange: koblingstabeller med navne, nøgler og egne kolonner', () => {
    for (const m of [context, snapshot]) {
      expect(columnNames(m, 'PostTag')).toEqual(['PostsId', 'TagsId']);
      expect(table(m, 'PostTag').attributes.every((a) => a.pk)).toBe(true);
      expect(columnNames(m, 'Enrollment')).toEqual(['CourseRef', 'Enrolled', 'StudentRef']);
      const enrolled = table(m, 'Enrollment').attributes.find((a) => a.name === 'Enrolled');
      expect(enrolled?.nullable).toBe(false);
      const joined = table(m, 'Joined').attributes.filter((a) => a.pk);
      expect(joined.map((a) => a.name).sort()).toEqual(['ClubId', 'MemberId']);
    }
  });
});

describe('EF Core (rigtig ModelSnapshot): indekser', () => {
  const indexes = (m: typeof context, name: string) =>
    (table(m, name).indexes ?? []).map(formatIndex).sort();

  it('sammensatte, unikke, navngivne og filtrerede indekser, også fra [Index]', () => {
    expect(indexes(context, 'Orders')).toEqual(['IX (Placed)', 'UQ (Number, CustomerId)']);
    expect(indexes(context, 'Products')).toEqual(
      [
        'IX (Category, Rank)',
        'IX (Stock) WHERE [Stock] > 0',
        'UQ UX_Product_Barcode (Barcode) WHERE [Barcode] IS NOT NULL',
        'UQ UX_Product_CategoryStock (Category, Stock)',
      ].sort(),
    );
    expect(table(context, 'Products').attributes.find((a) => a.name === 'Sku')?.unique).toBe(true);
  });

  it('ModelSnapshot har de samme indekser, og SQL Servers automatiske filter er med', () => {
    expect(indexes(snapshot, 'Orders')).toEqual(indexes(context, 'Orders'));
    expect(indexes(snapshot, 'Products')).toEqual(indexes(context, 'Products'));
    expect(indexes(snapshot, 'Customers')).toEqual(['UQ (Tax) WHERE [Tax] IS NOT NULL']);
    expect(table(context, 'Customers').attributes.find((a) => a.name === 'Tax')?.unique).toBe(true);
  });

  it('EF Cores automatiske indekser på fremmednøgler vises ikke', () => {
    expect(indexes(snapshot, 'Customers_Phones')).toEqual([]);
    expect(indexes(snapshot, 'Joined')).toEqual([]);
  });
});
