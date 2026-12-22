// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { beforeAll, describe, expect, it } from 'vitest';
import type { CodeOutline } from '@schemawerk/core';
import { ESHOP_ROOT, GIG_ROOT, hasSample, readProjects } from '../sample-files';
import { createCodeImportService } from '../service';
import { nodeWasm } from '../test-utils';

/**
 * Domænefokus på rigtige projekter (kun læst). GigBooking angives med `SCHEMAWERK_GIGBOOKING` eller
 * `.samples/config.json`; eShop hentes med `pnpm fetch:samples`. Mangler mappen, springes testen over.
 */

const service = createCodeImportService(nodeWasm);

async function domainOf(root: string): Promise<CodeOutline> {
  return service.outline(readProjects(root), {
    languages: ['csharp'],
    includePrivate: false,
    target: 'class',
    filter: { focus: 'domain' },
  });
}

const APPLICATION = /(CommandHandler|QueryHandler|Command|Query|Validator|Dto|DTO|Controller)$/;

const selected = (outline: CodeOutline) => outline.types.filter((t) => t.selected);
const names = (outline: CodeOutline) => selected(outline).map((t) => t.name);

describe.skipIf(!hasSample(GIG_ROOT))('GigBooking: domænemodel', () => {
  let outline: CodeOutline;
  beforeAll(async () => {
    outline = await domainOf(GIG_ROOT);
  });

  it('har entiteter og værdiobjekter med', () => {
    expect(names(outline)).toEqual(
      expect.arrayContaining([
        'Artist',
        'Gig',
        'Venue',
        'ArtistId',
        'GigId',
        'VenueId',
        'Location',
      ]),
    );
  });

  it('har ingen commands, handlers, DTO’er, controllere, repositories, tjenester eller tests med', () => {
    expect(names(outline).filter((n) => APPLICATION.test(n))).toEqual([]);
    expect(names(outline).filter((n) => /Repository|UnitOfWork|Service/.test(n))).toEqual([]);
    expect(new Set(selected(outline).map((t) => t.path[0]))).toEqual(
      new Set(['GigBooking.Domain']),
    );
    expect(names(outline).length).toBeLessThan(30);
  });
});

describe.skipIf(!hasSample(GIG_ROOT))('GigBooking: diagrammerne', () => {
  /** Diagrammets noder og relationer med navne i stedet for id’er. */
  async function diagram(target: 'class' | 'er', foldInherited = false) {
    const { document } = await service.import(readProjects(GIG_ROOT), {
      languages: ['csharp'],
      includePrivate: false,
      target,
      foldInherited,
    });
    const name = new Map(document.nodes.map((n) => [n.id, n.text]));
    return {
      relations: document.edges.map((e) => `${name.get(e.source)} → ${name.get(e.target)}`),
      attributes: (text: string) =>
        JSON.stringify(document.nodes.find((n) => n.text === text)?.data.attributes),
    };
  }

  it('klassediagrammet har Gig → Artist og Gig → Venue, og Id på basisklassen', async () => {
    const d = await diagram('class');
    expect(d.relations).toEqual(
      expect.arrayContaining(['Gig → Artist', 'Gig → Venue', 'Artist → Entity<TId>']),
    );
    expect(d.attributes('Entity<TId>')).toContain('Id: TId');
  });

  it('foldet ind står Id på entiteterne', async () => {
    const d = await diagram('class', true);
    expect(d.relations).toEqual(expect.arrayContaining(['Gig → Artist', 'Gig → Venue']));
    expect(d.attributes('Artist')).toContain('Id: ArtistId');
    expect(d.attributes('Gig')).toContain('Id: GigId');
    expect(d.attributes('Venue')).toContain('Id: VenueId');
  });

  it('ER-diagrammet har de to relationer og Id i alle tabeller', async () => {
    const d = await diagram('er');
    expect(d.relations).toEqual(expect.arrayContaining(['Gigs → Artists', 'Gigs → Venues']));
    for (const table of ['Artists', 'Gigs', 'Venues'])
      expect(d.attributes(table)).toContain('"name":"Id"');
  });
});

describe.skipIf(!hasSample(ESHOP_ROOT))('eShop: domænemodel', () => {
  let outline: CodeOutline;
  beforeAll(async () => {
    outline = await domainOf(ESHOP_ROOT);
  }, 60_000);

  it('har entiteter og værdiobjekter med', () => {
    expect(names(outline)).toEqual(
      expect.arrayContaining(['Order', 'OrderItem', 'Buyer', 'Address', 'CatalogItem']),
    );
  });

  it('domænemodellen har ingen repositories eller unit of work med', () => {
    expect(names(outline).filter((n) => /Repository$|UnitOfWork$/.test(n))).toEqual([]);
    // Før repository-gruppen var der 23: IRepository, IUnitOfWork og to I…Repository var med.
    expect(selected(outline)).toHaveLength(19);
  });

  it('har ingen commands, handlers, DTO’er eller controllere med', () => {
    const wrong = selected(outline).filter((t) => APPLICATION.test(t.name));
    expect(wrong.map((t) => `${t.path.join('/')}/${t.name}`)).toEqual([]);
  });
});
