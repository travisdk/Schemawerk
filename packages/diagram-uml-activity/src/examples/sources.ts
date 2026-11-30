// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ExampleSource } from '@schemawerk/core';

/** Kilderne til aktivitetseksemplerne (Mermaid-flowchart). Det genererede indhold ligger ved siden af. */

const lines = (...rows: string[]) => rows.join('\n');

const coffee = (
  x: Record<'boil' | 'grind' | 'brew' | 'milk' | 'add' | 'serve' | 'yes' | 'no', string>,
) =>
  lines(
    'flowchart TD',
    '  s@{ shape: sm-circ }',
    `  a("${x.boil}")`,
    `  b("${x.grind}")`,
    `  c("${x.brew}")`,
    `  d{"${x.milk}"}`,
    `  m("${x.add}")`,
    `  v("${x.serve}")`,
    '  e@{ shape: fr-circ }',
    '  s --> a --> b --> c --> d',
    `  d -->|${x.yes}| m`,
    `  d -->|${x.no}| v`,
    '  m --> v --> e',
  );

type OrderKey =
  | 'customer'
  | 'sales'
  | 'warehouse'
  | 'place'
  | 'check'
  | 'stock'
  | 'yes'
  | 'no'
  | 'supplier'
  | 'approve'
  | 'invoice'
  | 'pack'
  | 'ship'
  | 'receive'
  | 'pay';

const orders = (x: Record<OrderKey, string>) =>
  lines(
    'flowchart TD',
    `  subgraph L1 ["${x.customer}"]`,
    '    s@{ shape: sm-circ }',
    `    a("${x.place}")`,
    `    r("${x.receive}")`,
    `    p("${x.pay}")`,
    '    e@{ shape: fr-circ }',
    '  end',
    `  subgraph L2 ["${x.sales}"]`,
    `    c("${x.check}")`,
    `    ok("${x.approve}")`,
    '    f@{ shape: fork }',
    `    i("${x.invoice}")`,
    '    j@{ shape: join }',
    '  end',
    `  subgraph L3 ["${x.warehouse}"]`,
    `    d{"${x.stock}"}`,
    `    o("${x.supplier}")`,
    `    k("${x.pack}")`,
    `    sh("${x.ship}")`,
    '  end',
    '  s --> a --> c --> d',
    `  d -->|${x.yes}| ok`,
    `  d -->|${x.no}| o`,
    '  o --> d',
    '  ok --> f',
    '  f --> k',
    '  f --> i',
    '  k --> j',
    '  i --> j',
    '  j --> sh --> r --> p --> e',
  );

export const SOURCES: readonly ExampleSource[] = [
  {
    id: 'coffee',
    importer: 'mermaid-activity',
    title: { en: 'Making coffee', da: 'Lav kaffe' },
    description: {
      en: 'Actions in order with one decision',
      da: 'Handlinger i rækkefølge med én beslutning',
    },
    text: {
      en: coffee({
        boil: 'Boil water',
        grind: 'Grind beans',
        brew: 'Brew coffee',
        milk: 'Milk?',
        add: 'Add milk',
        serve: 'Serve',
        yes: 'yes',
        no: 'no',
      }),
      da: coffee({
        boil: 'Kog vand',
        grind: 'Mal bønner',
        brew: 'Bryg kaffe',
        milk: 'Mælk?',
        add: 'Hæld mælk i',
        serve: 'Server',
        yes: 'ja',
        no: 'nej',
      }),
    },
  },
  {
    id: 'orders',
    importer: 'mermaid-activity',
    title: { en: 'Order processing', da: 'Ordrebehandling' },
    description: {
      en: 'Swimlanes, decisions and parallel work with fork and join',
      da: 'Svømmebaner, beslutninger og parallelt arbejde med fork og join',
    },
    text: {
      en: orders({
        customer: 'Customer',
        sales: 'Sales',
        warehouse: 'Warehouse',
        place: 'Place order',
        check: 'Check order',
        stock: 'In stock?',
        yes: 'yes',
        no: 'no',
        supplier: 'Order from supplier',
        approve: 'Approve order',
        invoice: 'Send invoice',
        pack: 'Pack items',
        ship: 'Ship parcel',
        receive: 'Receive parcel',
        pay: 'Pay invoice',
      }),
      da: orders({
        customer: 'Kunde',
        sales: 'Salg',
        warehouse: 'Lager',
        place: 'Afgiv ordre',
        check: 'Kontrollér ordre',
        stock: 'På lager?',
        yes: 'ja',
        no: 'nej',
        supplier: 'Bestil hos leverandør',
        approve: 'Godkend ordre',
        invoice: 'Send faktura',
        pack: 'Pak varer',
        ship: 'Send pakke',
        receive: 'Modtag pakke',
        pay: 'Betal faktura',
      }),
    },
  },
];
