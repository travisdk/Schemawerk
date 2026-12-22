// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ExampleSource } from '@schemawerk/core';

/** Kilderne til flowchart-eksemplerne (Mermaid-flowchart). Det genererede indhold ligger ved siden af. */

const lines = (...rows: string[]) => rows.join('\n');

type LoginKey =
  'start' | 'enter' | 'check' | 'correct' | 'more' | 'open' | 'lock' | 'end' | 'yes' | 'no';

const login = (x: Record<LoginKey, string>) =>
  lines(
    'flowchart TD',
    `  s(["${x.start}"])`,
    `  a[/"${x.enter}"/]`,
    `  c["${x.check}"]`,
    `  d{"${x.correct}"}`,
    `  m{"${x.more}"}`,
    `  o["${x.open}"]`,
    `  l["${x.lock}"]`,
    `  e(["${x.end}"])`,
    '  s --> a --> c --> d',
    `  d -->|${x.yes}| o`,
    `  d -->|${x.no}| m`,
    `  m -->|${x.yes}| a`,
    `  m -->|${x.no}| l`,
    '  o --> e',
    '  l --> e',
  );

type OrderKey =
  | 'customer'
  | 'shop'
  | 'warehouse'
  | 'start'
  | 'place'
  | 'check'
  | 'stock'
  | 'order'
  | 'pack'
  | 'ship'
  | 'invoice'
  | 'receive'
  | 'end'
  | 'yes'
  | 'no';

const orders = (x: Record<OrderKey, string>) =>
  lines(
    'flowchart TD',
    `  subgraph K ["${x.customer}"]`,
    `    s(["${x.start}"])`,
    `    p["${x.place}"]`,
    `    r["${x.receive}"]`,
    `    e(["${x.end}"])`,
    '  end',
    `  subgraph W ["${x.shop}"]`,
    `    c["${x.check}"]`,
    `    d{"${x.stock}"}`,
    `    i@{ shape: doc, label: "${x.invoice}" }`,
    '  end',
    `  subgraph L ["${x.warehouse}"]`,
    `    o["${x.order}"]`,
    `    k["${x.pack}"]`,
    `    h["${x.ship}"]`,
    '  end',
    '  s --> p --> c --> d',
    `  d -->|${x.yes}| k`,
    `  d -->|${x.no}| o`,
    '  o --> k',
    '  k --> h --> i --> r --> e',
  );

export const SOURCES: readonly ExampleSource[] = [
  {
    id: 'login',
    importer: 'mermaid-flowchart',
    title: { en: 'Login', da: 'Login' },
    description: {
      en: 'Decisions with a loop back and two ways out',
      da: 'Beslutninger med en løkke tilbage og to udgange',
    },
    text: {
      en: login({
        start: 'Start',
        enter: 'Enter password',
        check: 'Check password',
        correct: 'Correct?',
        more: 'More attempts?',
        open: 'Open session',
        lock: 'Lock account',
        end: 'End',
        yes: 'yes',
        no: 'no',
      }),
      da: login({
        start: 'Start',
        enter: 'Indtast adgangskode',
        check: 'Kontrollér kode',
        correct: 'Korrekt?',
        more: 'Flere forsøg?',
        open: 'Åbn session',
        lock: 'Lås kontoen',
        end: 'Slut',
        yes: 'ja',
        no: 'nej',
      }),
    },
  },
  {
    id: 'orders',
    importer: 'mermaid-flowchart',
    title: { en: 'Order to parcel', da: 'Fra ordre til pakke' },
    description: {
      en: 'Swimlanes for customer, web shop and warehouse',
      da: 'Svømmebaner for kunde, webshop og lager',
    },
    text: {
      en: orders({
        customer: 'Customer',
        shop: 'Web shop',
        warehouse: 'Warehouse',
        start: 'Start',
        place: 'Place order',
        check: 'Check stock',
        stock: 'In stock?',
        order: 'Order from supplier',
        pack: 'Pack items',
        ship: 'Ship parcel',
        invoice: 'Send invoice',
        receive: 'Receive parcel',
        end: 'End',
        yes: 'yes',
        no: 'no',
      }),
      da: orders({
        customer: 'Kunde',
        shop: 'Webshop',
        warehouse: 'Lager',
        start: 'Start',
        place: 'Afgiv ordre',
        check: 'Tjek lager',
        stock: 'På lager?',
        order: 'Bestil hos leverandør',
        pack: 'Pak varer',
        ship: 'Send pakke',
        invoice: 'Send faktura',
        receive: 'Modtag pakke',
        end: 'Slut',
        yes: 'ja',
        no: 'nej',
      }),
    },
  },
];
