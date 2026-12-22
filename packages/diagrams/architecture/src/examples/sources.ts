// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Localized } from '@schemawerk/core';

export interface ExampleZone {
  readonly id: string;
  readonly name: Localized;
  readonly in?: string;
  readonly color?: string;
}

export interface ExampleElement {
  readonly id: string;
  readonly person?: boolean;
  readonly name: Localized;
  readonly note?: Localized;
  readonly icon?: string;
  readonly in?: string;
  readonly color?: string;
}

export interface ExampleLink {
  readonly from: string;
  readonly to: string;
  readonly label?: Localized;
  readonly both?: boolean;
}

export interface ArchitectureExample {
  readonly id: string;
  readonly title: Localized;
  readonly description: Localized;
  readonly zones: readonly ExampleZone[];
  readonly elements: readonly ExampleElement[];
  readonly links: readonly ExampleLink[];
}

const both = (da: string, en: string): Localized => ({ da, en });

const webshop: ArchitectureExample = {
  id: 'webshop',
  title: both('Webshop', 'Online shop'),
  description: both(
    'Kunde, webshop, betaling, lager og e-mail',
    'Customer, shop, payment, stock and email',
  ),
  zones: [],
  elements: [
    { id: 'customer', person: true, name: both('Kunde', 'Customer') },
    {
      id: 'shop',
      name: both('Webshop', 'Online shop'),
      note: both('Varer og bestillinger', 'Products and orders'),
      icon: 'shopping-cart',
      color: 'blue',
    },
    { id: 'payment', name: both('Betaling', 'Payment'), icon: 'credit-card', color: 'green' },
    { id: 'stock', name: both('Lager', 'Stock'), icon: 'package', color: 'amber' },
    { id: 'mail', name: both('E-mail', 'Email'), icon: 'mail', color: 'purple' },
  ],
  links: [
    { from: 'customer', to: 'shop', label: both('Bestiller', 'Orders') },
    { from: 'shop', to: 'payment', label: both('Betaler', 'Charges') },
    { from: 'shop', to: 'stock', label: both('Reserverer', 'Reserves') },
    { from: 'shop', to: 'mail', label: both('Kvittering', 'Receipt') },
  ],
};

const hybrid: ArchitectureExample = {
  id: 'hybrid',
  title: both('Sky og hos kunden', 'Cloud and on-premises'),
  description: both(
    'En løsning delt mellem skyen og kundens eget net',
    'A solution split between the cloud and the customer’s own network',
  ),
  zones: [
    { id: 'cloud', name: both('I skyen', 'In the cloud'), color: 'blue' },
    { id: 'site', name: both('Hos kunden', 'At the customer') },
    { id: 'lan', name: both('Internt netværk', 'Internal network'), in: 'site', color: 'teal' },
  ],
  elements: [
    { id: 'buyer', person: true, name: both('Kunde', 'Customer') },
    { id: 'web', name: both('Webshop', 'Online shop'), icon: 'globe', in: 'cloud' },
    { id: 'db', name: both('Database', 'Database'), icon: 'database', in: 'cloud' },
    {
      id: 'api',
      name: both('Ordreservice', 'Order service'),
      note: both('Modtager ordrer', 'Receives orders'),
      icon: 'server',
      in: 'cloud',
    },
    { id: 'erp', name: both('Lagersystem', 'Warehouse system'), icon: 'warehouse', in: 'lan' },
    { id: 'staff', person: true, name: both('Medarbejder', 'Employee'), in: 'site' },
  ],
  links: [
    { from: 'buyer', to: 'web', label: both('Bestiller', 'Orders') },
    { from: 'web', to: 'api' },
    { from: 'api', to: 'db', both: true },
    { from: 'api', to: 'erp', label: both('Ordrer', 'Orders') },
    { from: 'staff', to: 'erp', label: both('Pakker', 'Packs') },
  ],
};

export const ARCHITECTURE_EXAMPLES: readonly ArchitectureExample[] = [webshop, hybrid];
