// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ExampleSource } from '@schemawerk/core';

/**
 * Kilderne til ER-eksemplerne (PlantUML, som kan udtrykke påkrævede felter).
 * Tabel- og kolonnenavne er engelske i begge sprog, som det er normalt i
 * databaser; relationernes tekster oversættes. Det genererede
 * .swerk-indhold ligger ved siden af.
 */

const lines = (...rows: string[]) => rows.join('\n');
const ORTHOGONAL = { '@document': { routing: 'orthogonal' } };

const library = (l: Record<'wrote' | 'copy' | 'borrows' | 'of', string>) =>
  lines(
    '@startuml',
    'entity book {',
    '  * id : int <<PK>>',
    '  --',
    '  * isbn : varchar(13) <<UQ>>',
    '  * title : varchar(200)',
    '}',
    'entity author {',
    '  * id : int <<PK>>',
    '  --',
    '  * name : varchar(100)',
    '}',
    'entity book_author {',
    '  * book_id : int <<PK>> <<FK>>',
    '  * author_id : int <<PK>> <<FK>>',
    '}',
    'entity copy {',
    '  * id : int <<PK>>',
    '  --',
    '  * book_id : int <<FK>>',
    '  shelf : varchar(20)',
    '}',
    'entity member {',
    '  * id : int <<PK>>',
    '  --',
    '  * email : varchar(255) <<UQ>>',
    '}',
    'entity loan {',
    '  * id : int <<PK>>',
    '  --',
    '  * member_id : int <<FK>>',
    '  * copy_id : int <<FK>>',
    '  * due : date',
    '  returned : date',
    '}',
    `book ||--o{ book_author : ${l.wrote}`,
    `author ||--|{ book_author : ${l.wrote}`,
    `book ||..|{ copy : ${l.copy}`,
    `member ||..o{ loan : ${l.borrows}`,
    `copy ||..o{ loan : ${l.of}`,
    '@enduml',
  );

type WebshopLabel = 'places' | 'contains' | 'ordered' | 'holds' | 'groups' | 'ships' | 'reviews';

const webshop = (l: Record<WebshopLabel, string>) =>
  lines(
    '@startuml',
    'entity customer {',
    '  * id : int <<PK>>',
    '  --',
    '  * email : varchar(255) <<UQ>>',
    '  * name : varchar(100)',
    '}',
    'entity loyalty_card {',
    '  * customer_id : int <<PK>> <<FK>>',
    '  --',
    '  * points : int = 0',
    '}',
    'entity address {',
    '  * id : int <<PK>>',
    '  --',
    '  * street : varchar(100)',
    '  * city : varchar(60)',
    '}',
    'entity orders {',
    '  * id : int <<PK>>',
    '  --',
    '  * customer_id : int <<FK>>',
    '  address_id : int <<FK>>',
    "  * status : varchar(20) = 'new'",
    '}',
    'entity order_line {',
    '  * order_id : int <<PK>> <<FK>>',
    '  * line_no : int <<PK>>',
    '  --',
    '  * product_sku : varchar(20) <<FK>>',
    '  * quantity : int = 1',
    '}',
    'entity product {',
    '  * sku : varchar(20) <<PK>>',
    '  --',
    '  * name : varchar(100)',
    '  * price : decimal(10,2)',
    '}',
    'entity category {',
    '  * id : int <<PK>>',
    '  --',
    '  * name : varchar(60) <<UQ>>',
    '}',
    'entity product_category {',
    '  * product_sku : varchar(20) <<PK>> <<FK>>',
    '  * category_id : int <<PK>> <<FK>>',
    '}',
    `customer ||..o{ orders : ${l.places}`,
    `customer |o..o| loyalty_card : ${l.holds}`,
    `orders }o..o| address : ${l.ships}`,
    `orders ||--|{ order_line : ${l.contains}`,
    `product ||..o{ order_line : ${l.ordered}`,
    `product ||--o{ product_category : ${l.groups}`,
    `category ||--o{ product_category : ${l.groups}`,
    '@enduml',
  );

export const SOURCES: readonly ExampleSource[] = [
  {
    id: 'library',
    importer: 'plantuml-er',
    title: { en: 'Library database', da: 'Bibliotekets database' },
    styles: ORTHOGONAL,
    description: {
      en: 'Books, authors, copies and loans; many-to-many via a link table',
      da: 'Bøger, forfattere, eksemplarer og udlån; mange-til-mange via en koblingstabel',
    },
    text: {
      en: library({ wrote: 'written by', copy: 'has copies', borrows: 'borrows', of: 'lent as' }),
      da: library({
        wrote: 'skrevet af',
        copy: 'har eksemplarer',
        borrows: 'låner',
        of: 'udlånt som',
      }),
    },
  },
  {
    id: 'webshop',
    importer: 'plantuml-er',
    title: { en: 'Webshop database', da: 'Webshoppens database' },
    description: {
      en: 'All cardinalities, identifying and non-identifying relationships, a link table',
      da: 'Alle kardinaliteter, identificerende og ikke-identificerende relationer, en koblingstabel',
    },
    styles: ORTHOGONAL,
    text: {
      en: webshop({
        places: 'places',
        contains: 'contains',
        ordered: 'ordered as',
        holds: 'holds',
        groups: 'grouped in',
        ships: 'ships to',
        reviews: 'writes',
      }),
      da: webshop({
        places: 'afgiver',
        contains: 'indeholder',
        ordered: 'bestilt som',
        holds: 'har',
        groups: 'grupperet i',
        ships: 'sendes til',
        reviews: 'skriver',
      }),
    },
  },
];
