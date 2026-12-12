// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { localized, type DiagramExample } from '@schemawerk/core';
import { SHOP_V2 } from './files';
import content from './shop.json';

/**
 * ER-diagrammet læst fra version 1 af eksempelkoden (genereret og kontrolleret af
 * `code-shop.test.ts`). «Opdater fra kode» tilbyder version 2, så man kan prøve det uden egen kode.
 */

export const SHOP_EXAMPLE_ID = 'er:code-shop';

export const SHOP_TITLE = { en: 'Web shop from C# code', da: 'Webshop fra C#-kode' };

const DESCRIPTION = {
  en: 'Read from EF Core code. Try “Update from code” to bring in version 2 of the code.',
  da: 'Læst fra EF Core-kode. Prøv «Opdater fra kode» og hent version 2 af koden ind.',
};

const titled = (title: string) => ({ ...content, metadata: { ...content.metadata, title } });

export const codeExamples: readonly DiagramExample[] = [
  {
    id: SHOP_EXAMPLE_ID,
    diagramType: 'er',
    title: () => localized(SHOP_TITLE),
    description: () => localized(DESCRIPTION),
    content: { en: titled(SHOP_TITLE.en), da: titled(SHOP_TITLE.da) },
    updateFiles: SHOP_V2,
  },
];
