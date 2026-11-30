// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ExampleSource } from '@schemawerk/core';

/** Kilderne til use case-eksemplerne (PlantUML). Det genererede indhold ligger ved siden af. */

const lines = (...rows: string[]) => rows.join('\n');
const ORTHOGONAL = { '@document': { routing: 'orthogonal' } };

interface CafeText {
  readonly cafe: string;
  readonly customer: string;
  readonly barista: string;
  readonly order: string;
  readonly pay: string;
  readonly brew: string;
}

const cafe = (x: CafeText) =>
  lines(
    '@startuml',
    'left to right direction',
    `actor "${x.customer}" as A1`,
    `actor "${x.barista}" as A2`,
    `rectangle "${x.cafe}" {`,
    `  usecase "${x.order}" as UC1`,
    `  usecase "${x.pay}" as UC2`,
    `  usecase "${x.brew}" as UC3`,
    '}',
    'A1 -- UC1',
    'UC1 ..> UC2 : <<include>>',
    'A2 -- UC3',
    '@enduml',
  );

type LibraryKey =
  | 'system'
  | 'borrower'
  | 'student'
  | 'librarian'
  | 'payments'
  | 'search'
  | 'borrow'
  | 'reserve'
  | 'renew'
  | 'login'
  | 'fine'
  | 'register'
  | 'catalogue';

const library = (x: Record<LibraryKey, string>) =>
  lines(
    '@startuml',
    'left to right direction',
    `actor "${x.borrower}" as A1`,
    `actor "${x.student}" as A2`,
    `actor "${x.librarian}" as A3`,
    `actor "${x.payments}" as A4`,
    `rectangle "${x.system}" {`,
    `  usecase "${x.search}" as UC1`,
    `  usecase "${x.borrow}" as UC2`,
    `  usecase "${x.reserve}" as UC3`,
    `  usecase "${x.renew}" as UC4`,
    `  usecase "${x.login}" as UC5`,
    `  usecase "${x.fine}" as UC6`,
    `  usecase "${x.register}" as UC7`,
    `  usecase "${x.catalogue}" as UC8`,
    '}',
    'A2 --|> A1',
    'A1 -- UC1',
    'A1 -- UC2',
    'A1 -- UC3',
    'A1 -- UC4',
    'A3 -- UC7',
    'A3 -- UC8',
    'UC6 -- A4',
    'UC2 ..> UC5 : <<include>>',
    'UC3 ..> UC5 : <<include>>',
    'UC4 ..> UC5 : <<include>>',
    'UC6 ..> UC4 : <<extend>>',
    '@enduml',
  );

export const SOURCES: readonly ExampleSource[] = [
  {
    id: 'cafe',
    importer: 'plantuml-usecase',
    title: { en: 'Café', da: 'Café' },
    description: {
      en: 'Two actors, a system boundary and an include',
      da: 'To aktører, en systemgrænse og en include',
    },
    text: {
      en: cafe({
        cafe: 'Café',
        customer: 'Customer',
        barista: 'Barista',
        order: 'Order coffee',
        pay: 'Pay',
        brew: 'Brew coffee',
      }),
      da: cafe({
        cafe: 'Café',
        customer: 'Kunde',
        barista: 'Barista',
        order: 'Bestil kaffe',
        pay: 'Betal',
        brew: 'Brygge kaffe',
      }),
    },
  },
  {
    id: 'library',
    importer: 'plantuml-usecase',
    title: { en: 'Library system', da: 'Bibliotekssystem' },
    styles: ORTHOGONAL,
    description: {
      en: 'Several actors with include, extend and generalization',
      da: 'Flere aktører med include, extend og generalisering',
    },
    text: {
      en: library({
        system: 'Library system',
        borrower: 'Borrower',
        student: 'Student',
        librarian: 'Librarian',
        payments: 'Payment service',
        search: 'Search catalogue',
        borrow: 'Borrow book',
        reserve: 'Reserve book',
        renew: 'Renew loan',
        login: 'Log in',
        fine: 'Pay late fee',
        register: 'Register borrower',
        catalogue: 'Add book',
      }),
      da: library({
        system: 'Bibliotekssystem',
        borrower: 'Låner',
        student: 'Studerende',
        librarian: 'Bibliotekar',
        payments: 'Betalingstjeneste',
        search: 'Søg i kataloget',
        borrow: 'Lån bog',
        reserve: 'Reservér bog',
        renew: 'Forny lån',
        login: 'Log ind',
        fine: 'Betal gebyr',
        register: 'Opret låner',
        catalogue: 'Tilføj bog',
      }),
    },
  },
];
