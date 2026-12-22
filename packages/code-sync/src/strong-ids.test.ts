// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeImportOptions, SourceFile } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { createCodeImportService } from './service';
import { nodeWasm } from './test-utils';

const service = createCodeImportService(nodeWasm);

const file = (name: string, text: string): SourceFile => ({ path: `Shop.Domain/${name}.cs`, text });
const domain = (text: string) => `#nullable enable
namespace Shop.Domain;
${text}`;

/** Id'er som record struct, record og struct; generiske baseklasser i to led. */
const MODEL = file(
  'Model',
  domain(`
public readonly record struct ArtistId(Guid Value);
public record VenueId(int Value);
public struct TagId { public long Value { get; set; } }
public record PaymentReference(Guid Value);
public record Money(decimal Amount);

public abstract class Entity<TId> { public TId Id { get; set; } = default!; public override int GetHashCode() => 0; }
public abstract class AggregateRoot<TId> : Entity<TId> { public int Version { get; set; } }

public class Artist : AggregateRoot<ArtistId> { public string Name { get; set; } = ""; }
public class Venue : Entity<VenueId> { public ArtistId? HouseArtistId { get; set; } }
public class Tag : Entity<TagId> { public TagId? ParentId { get; set; } }
public class Gig : Entity<int>
{
    public ArtistId ArtistId { get; set; }
    public VenueId VenueId { get; set; } = default!;
    public List<TagId> TagIds { get; set; } = new();
    public PaymentReference Payment { get; set; } = default!;
}`),
);

const context = (configuration: string) =>
  file(
    'Db',
    domain(`
public class Db : DbContext
{
    public DbSet<Artist> Artists { get; set; } = null!;
    public DbSet<Venue> Venues { get; set; } = null!;
    public DbSet<Tag> Tags { get; set; } = null!;
    public DbSet<Gig> Gigs { get; set; } = null!;
    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Gig>().Ignore(g => g.Payment);
        ${configuration}
    }
}`),
  );

const CONVERSIONS = `
b.Entity<Gig>().Property(g => g.ArtistId).HasConversion(id => id.Value, v => new ArtistId(v));
b.Entity<Gig>().HasOne<Artist>().WithMany().HasForeignKey(g => g.ArtistId);
b.Entity<Artist>().Property(a => a.Id).HasConversion(id => id.Value, v => new ArtistId(v));`;

async function imported(options: Partial<CodeImportOptions>, files: readonly SourceFile[]) {
  const { document } = await service.import(files, {
    languages: ['csharp'],
    includePrivate: false,
    target: 'class',
    ...options,
  });
  const name = new Map(document.nodes.map((n) => [n.id, n.text]));
  return {
    names: document.nodes.map((n) => n.text).sort(),
    attributes: (text: string) =>
      document.nodes.find((n) => n.text === text)?.data.attributes as unknown as string[],
    edges: document.edges.map(
      (e) =>
        `${name.get(e.source)} ${e.type.slice(e.type.indexOf('.') + 1)} ${name.get(e.target)}` +
        (e.data.label ? ` ${String(e.data.label)}` : ''),
    ),
    edgeData: (label: string) => document.edges.find((e) => e.data.label === label)?.data,
    document,
  };
}

const ID_EDGES = [
  'Gig directed-association Artist ArtistId',
  'Gig directed-association Venue VenueId',
  'Gig directed-association Tag TagIds',
  'Venue directed-association Artist HouseArtistId',
  'Tag directed-association Tag ParentId',
];
const BY_ID_EDGES = ID_EDGES.map((e) => e.replace(/ (\w+)$/, ' «by id» $1'));
const idEdges = (edges: readonly string[]) =>
  edges.filter((e) => /^(Gig|Venue|Tag) directed-association (Artist|Venue|Tag) /.test(e));

describe('stærkt typede id’er i klassediagrammet', () => {
  it('bliver referencer til entiteten uden navigationer, for records og structs', async () => {
    const d = await imported({}, [MODEL]);
    expect(idEdges(d.edges).sort()).toEqual([...ID_EDGES].sort());
    expect(d.names).not.toContain('ArtistId');
    expect(d.names).not.toContain('VenueId');
    expect(d.names).not.toContain('TagId');
    expect(d.attributes('Gig')).toContain('+ ArtistId: ArtistId');
    expect(d.edgeData('ArtistId')?.targetLabel).toBe('1');
    expect(d.edgeData('HouseArtistId')?.targetLabel).toBe('0..1');
    expect(d.edgeData('TagIds')?.targetLabel).toBe('0..*');
  });

  it('kan vises som association med «by id», uden at andet ændres', async () => {
    const d = await imported({ idReferences: 'by-id' }, [MODEL]);
    expect(idEdges(d.edges).sort()).toEqual([...BY_ID_EDGES].sort());
    expect(d.edgeData('«by id» TagIds')?.targetLabel).toBe('0..*');
  });

  it('en omsluttet værdi der ikke er nogen entitets id, er stadig en almindelig type', async () => {
    const d = await imported({}, [MODEL]);
    expect(d.names).toContain('PaymentReference');
    expect(d.edges).toContain('Gig directed-association PaymentReference Payment');
  });

  it('har klassen også en navigation, vises kun den', async () => {
    const d = await imported({}, [
      MODEL,
      file('Booking', domain(`public class Booking { public ArtistId ArtistId { get; set; } public Artist Artist { get; set; } = null!; }`)),
    ]); // prettier-ignore
    expect(d.edges.filter((e) => e.startsWith('Booking'))).toEqual([
      'Booking directed-association Artist Artist',
    ]);
  });

  it('PlantUML og Mermaid bevarer referencen gennem eksport og import', async () => {
    const { document } = await imported({}, [MODEL]);
    const uml = await import('@schemawerk/diagram-uml-class');
    for (const [out, back] of [
      [uml.toPlantUml, uml.fromPlantUml],
      [uml.toMermaidClass, uml.fromMermaidClass],
    ] as const) {
      const round = back(out(document));
      const idLabelled = round.edges.filter((e) => e.type === 'uml.directed-association');
      expect(idLabelled.map((e) => e.data.label)).toEqual(
        expect.arrayContaining(['ArtistId', 'TagIds']),
      );
      expect(round.edges.some((e) => e.type === 'uml.id-reference')).toBe(false);
    }
  });
});

describe('arv fra egne basisklasser', () => {
  it('vises med arvepil, også i domæne- og EF-fokus', async () => {
    for (const focus of ['domain', 'ef'] as const) {
      const d = await imported({ filter: { focus } }, [MODEL, context('')]);
      expect(d.edges).toContain('Artist generalization AggregateRoot<TId>');
      expect(d.edges).toContain('AggregateRoot<TId> generalization Entity<TId>');
      expect(d.edges).toContain('Gig generalization Entity<TId>');
      expect(d.attributes('Entity<TId>')).toEqual(['+ Id: TId']);
    }
  });

  it('kan foldes ind: medlemmerne står i de afledte klasser med den rigtige type', async () => {
    for (const focus of ['domain', 'ef', 'all'] as const) {
      const d = await imported({ foldInherited: true, filter: { focus } }, [MODEL, context('')]);
      expect(d.names).not.toContain('Entity<TId>');
      expect(d.names).not.toContain('AggregateRoot<TId>');
      expect(d.edges.filter((e) => e.includes('generalization'))).toEqual([]);
      expect(d.attributes('Artist')).toEqual([
        '+ Name: string',
        '+ Version: int',
        '+ Id: ArtistId',
      ]);
      expect(d.attributes('Gig')).toContain('+ Id: int');
      // Den arvede egen id er ingen reference; Object-metoderne gentages ikke.
      expect(d.edges).not.toContain('Artist id-reference Artist «id» Id');
      const gig = d.document.nodes.find((n) => n.text === 'Gig');
      expect(gig?.data.operations).toEqual([]);
    }
  });

  it('en konkret overtype er en del af modellen og foldes ikke væk', async () => {
    const d = await imported({ foldInherited: true }, [
      file('People', domain(`public class Person { public int Id { get; set; } }
public class Singer : Person { public string Voice { get; set; } = ""; }`)),
    ]); // prettier-ignore
    expect(d.edges).toEqual(['Singer generalization Person']);
    expect(d.attributes('Singer')).toEqual(['+ Voice: string']);
  });
});

async function tables(configuration: string) {
  const d = await imported({ target: 'er' }, [MODEL, context(configuration)]);
  const columns = (table: string) =>
    (d.document.nodes.find((n) => n.text === table)?.data.attributes as unknown as {
      name: string;
      type: string;
      nullable?: boolean;
      pk?: boolean;
    }[]).map((a) => `${a.name} ${a.type}${a.nullable !== false && !a.pk ? '?' : ''}`); // prettier-ignore
  const relations = d.document.edges.map((e) => {
    const name = (id: string) => d.document.nodes.find((n) => n.id === id)?.text;
    return `${name(e.source)} ${String(e.data.sourceCardinality)} → ${name(e.target)} ${String(e.data.targetCardinality)}`;
  });
  return { columns, relations: relations.sort(), names: d.names };
}

const RELATIONS = [
  'Gigs zero-or-more → Artists one',
  'Gigs zero-or-more → Tags zero-or-more',
  'Gigs zero-or-more → Venues one',
  'Tags zero-or-more → Tags zero-or-one',
  'Venues zero-or-more → Artists zero-or-one',
];

describe('stærkt typede id’er i ER-diagrammet', () => {
  it.each([
    ['uden HasConversion', ''],
    ['med HasConversion og HasOne uden navigation', CONVERSIONS],
  ])('%s: fremmednøgler, kardinalitet og nedarvede kolonner', async (_name, configuration) => {
    const er = await tables(configuration);
    expect(er.names).toEqual(['Artists', 'Gigs', 'Tags', 'Venues']);
    expect(er.relations).toEqual(RELATIONS);
    expect([...er.columns('Artists')].sort()).toEqual(['Id uuid', 'Name text', 'Version int']);
    expect(er.columns('Gigs')).toEqual(
      expect.arrayContaining(['Id int', 'ArtistId uuid', 'VenueId int', 'TagIds text']),
    );
    expect(er.columns('Venues')).toContain('HouseArtistId uuid?');
  });
});

describe('id-felter og navigationer (EF Core)', () => {
  const CODE = [
    file(
      'Order',
      domain(`public class Order {
      public int Id { get; set; }
      public int CustomerId { get; set; }
      public Customer Customer { get; set; } = null!;
    }`),
    ),
    file('Customer', domain('public class Customer { public int Id { get; set; } }')),
  ];

  it('giver kun én streg, og fremmednøglen er skjult som standard', async () => {
    const d = await imported({}, CODE);
    expect(d.edges.filter((e) => e.startsWith('Order'))).toEqual([
      'Order directed-association Customer Customer',
    ]);
    expect(d.attributes('Order').join(' ')).not.toContain('CustomerId');
  });

  it('kan vise fremmednøglen, stadig med én streg', async () => {
    const d = await imported({ hideForeignKeys: false }, CODE);
    expect(d.attributes('Order').join(' ')).toContain('CustomerId');
    expect(d.edges.filter((e) => e.startsWith('Order'))).toHaveLength(1);
  });
});
