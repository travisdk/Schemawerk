// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ExampleSource } from '@schemawerk/core';

/** Kilderne til tilstandseksemplerne (PlantUML). Det genererede indhold ligger ved siden af. */

const lines = (...rows: string[]) => rows.join('\n');

const door = (
  x: Record<'closed' | 'open' | 'locked' | 'opens' | 'closes' | 'lock' | 'unlock', string>,
) =>
  lines(
    '@startuml',
    `state "${x.closed}" as S1`,
    `state "${x.open}" as S2`,
    `state "${x.locked}" as S3`,
    '[*] --> S1',
    `S1 --> S2 : ${x.opens}`,
    `S2 --> S1 : ${x.closes}`,
    `S1 --> S3 : ${x.lock}`,
    `S3 --> S1 : ${x.unlock}`,
    '@enduml',
  );

type OrderKey =
  | 'new'
  | 'reserve'
  | 'processing'
  | 'awaiting'
  | 'remind'
  | 'packing'
  | 'label'
  | 'paid'
  | 'shipped'
  | 'track'
  | 'delivered'
  | 'cancelled'
  | 'refund'
  | 'confirm'
  | 'carrier'
  | 'arrives'
  | 'signed'
  | 'retry'
  | 'cancel'
  | 'notify';

const order = (x: Record<OrderKey, string>) =>
  lines(
    '@startuml',
    `state "${x.new}" as S1`,
    `S1 : entry / ${x.reserve}`,
    `state "${x.processing}" as S2 {`,
    `  state "${x.awaiting}" as S3`,
    `  S3 : do / ${x.remind}`,
    `  state "${x.packing}" as S4`,
    `  S4 : entry / ${x.label}`,
    '  [*] --> S3',
    `  S3 --> S4 : ${x.paid}`,
    '}',
    `state "${x.shipped}" as S5`,
    `S5 : do / ${x.track}`,
    `state "${x.delivered}" as S6`,
    `S6 : entry / ${x.notify}`,
    `state "${x.cancelled}" as S7`,
    `S7 : entry / ${x.refund}`,
    'state C1 <<choice>>',
    '[*] --> S1',
    `S1 --> S2 : ${x.confirm}`,
    `S2 --> S5 : ${x.carrier}`,
    `S5 --> C1 : ${x.arrives}`,
    `C1 --> S6 : [${x.signed}]`,
    `C1 --> S5 : [${x.retry}]`,
    `S1 --> S7 : ${x.cancel}`,
    `S2 --> S7 : ${x.cancel}`,
    'S6 --> [*]',
    'S7 --> [*]',
    '@enduml',
  );

export const SOURCES: readonly ExampleSource[] = [
  {
    id: 'door',
    importer: 'plantuml-state',
    title: { en: 'Door', da: 'Dør' },
    description: {
      en: 'Three states and the transitions between them',
      da: 'Tre tilstande og overgangene mellem dem',
    },
    text: {
      en: door({
        closed: 'Closed',
        open: 'Open',
        locked: 'Locked',
        opens: 'open',
        closes: 'close',
        lock: 'lock',
        unlock: 'unlock',
      }),
      da: door({
        closed: 'Lukket',
        open: 'Åben',
        locked: 'Låst',
        opens: 'åbn',
        closes: 'luk',
        lock: 'lås',
        unlock: 'lås op',
      }),
    },
  },
  {
    id: 'order',
    importer: 'plantuml-state',
    title: { en: 'Life of an order', da: 'En ordres livsforløb' },
    description: {
      en: 'Composite states, entry and do activities, a choice and final states',
      da: 'Sammensatte tilstande, entry- og do-aktiviteter, et valg og slutpunkter',
    },
    text: {
      en: order({
        new: 'New',
        reserve: 'reserve stock',
        processing: 'Processing',
        awaiting: 'Awaiting payment',
        remind: 'send reminder',
        packing: 'Packing',
        label: 'print label',
        paid: 'paid',
        shipped: 'Shipped',
        track: 'track parcel',
        delivered: 'Delivered',
        cancelled: 'Cancelled',
        refund: 'refund payment',
        confirm: 'confirm',
        carrier: 'to carrier',
        arrives: 'arrives',
        signed: 'signed for',
        retry: 'not home',
        cancel: 'cancel',
        notify: 'send receipt',
      }),
      da: order({
        new: 'Ny',
        reserve: 'reservér varer',
        processing: 'Under behandling',
        awaiting: 'Afventer betaling',
        remind: 'send påmindelse',
        packing: 'Pakkes',
        label: 'udskriv label',
        paid: 'betalt',
        shipped: 'Afsendt',
        track: 'følg pakken',
        delivered: 'Leveret',
        cancelled: 'Annulleret',
        refund: 'tilbagebetal',
        confirm: 'bekræft',
        carrier: 'til fragtfirma',
        arrives: 'ankommer',
        signed: 'kvitteret',
        retry: 'ikke hjemme',
        cancel: 'annullér',
        notify: 'send kvittering',
      }),
    },
  },
];
