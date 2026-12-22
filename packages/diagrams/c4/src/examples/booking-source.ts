// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { C4Example } from './source-types';
import { both } from './source-types';

/** Et lille bookingsystem med to niveauer. */
export const booking: C4Example = {
  id: 'booking',
  title: both('Bookingsystem (C4)', 'Booking system (C4)'),
  description: both(
    'Et lille bookingsystem med to niveauer, så man kan prøve navigationen',
    'A small booking system with two levels, to try the navigation',
  ),
  nodes: [
    {
      id: 'gaest',
      kind: 'person',
      name: both('Gæst', 'Guest'),
      description: both('Booker et værelse', 'Books a room'),
      at: { x: 0, y: 0 },
    },
    {
      id: 'personale',
      kind: 'person',
      zone: 'hotel',
      name: both('Receptionist', 'Receptionist'),
      description: both('Administrerer bookinger', 'Manages bookings'),
      at: { x: 0, y: 320 },
    },
    {
      id: 'booking',
      kind: 'system',
      zone: 'hotel',
      name: both('Bookingsystem', 'Booking system'),
      description: both('Værelser og reservationer', 'Rooms and reservations'),
      at: { x: 360, y: 140 },
    },
    {
      id: 'betaling',
      kind: 'system',
      name: both('Betalingsudbyder', 'Payment provider'),
      description: both('Tager imod betalinger', 'Takes payments'),
      external: true,
      at: { x: 800, y: 140 },
    },
    {
      id: 'web',
      kind: 'container',
      owner: 'booking',
      zone: 'systemgraense',
      name: both('Webbooking', 'Web booking'),
      technology: both('React', 'React'),
      description: both('Bookingsiden for gæster', 'The booking page for guests'),
      shape: 'browser',
      at: { x: 120, y: 60 },
    },
    {
      id: 'api',
      kind: 'container',
      owner: 'booking',
      zone: 'systemgraense',
      name: both('Booking-API', 'Booking API'),
      technology: both('Node.js', 'Node.js'),
      description: both('Reservationer og tilgængelighed', 'Reservations and availability'),
      at: { x: 420, y: 60 },
    },
    {
      id: 'db',
      kind: 'container',
      owner: 'booking',
      zone: 'systemgraense',
      name: both('Database', 'Database'),
      technology: both('PostgreSQL', 'PostgreSQL'),
      description: both('Værelser og bookinger', 'Rooms and bookings'),
      shape: 'database',
      at: { x: 420, y: 240 },
    },
    {
      id: 'systemgraense',
      kind: 'boundary',
      owner: 'booking',
      boundaryKind: 'system',
      name: both('Bookingsystem', 'Booking system'),
      at: { x: 90, y: 20 },
    },
    {
      id: 'hotel',
      kind: 'boundary',
      boundaryKind: 'enterprise',
      name: both('Hotellet', 'The hotel'),
      at: { x: -40, y: -60 },
    },
  ],
  links: [
    { from: 'gaest', to: 'web', label: both('Booker værelser via', 'Books rooms using') },
    {
      from: 'personale',
      to: 'api',
      label: both('Administrerer bookinger via', 'Manages bookings using'),
    },
    {
      from: 'web',
      to: 'api',
      label: both('Kalder', 'Calls'),
      technology: both('JSON/HTTPS', 'JSON/HTTPS'),
    },
    {
      from: 'api',
      to: 'db',
      label: both('Læser og skriver', 'Reads and writes'),
      technology: both('SQL/TCP', 'SQL/TCP'),
    },
    {
      from: 'api',
      to: 'betaling',
      label: both('Opkræver betaling via', 'Collects payments using'),
      technology: both('HTTPS', 'HTTPS'),
    },
  ],
};
