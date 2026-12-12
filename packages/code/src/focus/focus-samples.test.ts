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

  it('har ingen commands, handlers, DTO’er, controllere eller tests med', () => {
    expect(names(outline).filter((n) => APPLICATION.test(n))).toEqual([]);
    expect(new Set(selected(outline).map((t) => t.path[0]))).toEqual(
      new Set(['GigBooking.Domain']),
    );
    expect(names(outline).length).toBeLessThan(30);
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

  it('har ingen commands, handlers, DTO’er eller controllere med', () => {
    const wrong = selected(outline).filter((t) => APPLICATION.test(t.name));
    expect(wrong.map((t) => `${t.path.join('/')}/${t.name}`)).toEqual([]);
  });
});
