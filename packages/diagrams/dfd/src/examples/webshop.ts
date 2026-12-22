// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ExampleSpec } from './build';

/** En webshop i Gane & Sarson: kontekstdiagram og niveau 1 med ordrer, betaling og lager. */
export function webshop(n: (da: string, en: string) => string): ExampleSpec {
  const order = n('Bestilling', 'Order');
  const confirmation = n('Ordrebekræftelse', 'Confirmation');
  const request = n('Betalingsanmodning', 'Payment request');
  const receipt = n('Kvittering', 'Receipt');
  return {
    id: 'webshop',
    title: n('Webshop', 'Web shop'),
    notation: 'gane-sarson',
    elements: [
      { key: 'sys', kind: 'p', name: n('Webshop', 'Web shop') },
      { key: 'customer', kind: 'e', name: n('Kunde', 'Customer') },
      { key: 'gateway', kind: 'e', name: n('Betalingstjeneste', 'Payment service') },
      { key: 'take', kind: 'p', name: n('Modtag ordre', 'Take order'), in: 'sys' },
      { key: 'charge', kind: 'p', name: n('Håndtér betaling', 'Handle payment'), in: 'sys' },
      { key: 'ship', kind: 'p', name: n('Pak og send', 'Pack and ship'), in: 'sys' },
      { key: 'items', kind: 's', name: n('Varer', 'Products'), in: 'sys' },
      { key: 'orders', kind: 's', name: n('Ordrer', 'Orders'), in: 'sys' },
    ],
    flows: [
      ['customer', 'sys', order],
      ['sys', 'customer', confirmation],
      ['sys', 'gateway', request],
      ['gateway', 'sys', receipt],
      ['items', 'take', n('Priser', 'Prices')],
      ['take', 'orders', n('Ny ordre', 'New order')],
      ['take', 'charge', n('Ordrebeløb', 'Order amount')],
      ['charge', 'orders', n('Betalingsstatus', 'Payment status')],
      ['orders', 'ship', n('Betalte ordrer', 'Paid orders')],
      ['ship', 'items', n('Lagertræk', 'Stock withdrawal')],
    ],
    attach: [
      [order, 'take'],
      [confirmation, 'take'],
      [request, 'charge'],
      [receipt, 'charge'],
    ],
  };
}
