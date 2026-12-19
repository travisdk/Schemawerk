// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineExamples } from '@schemawerk/core';
import { C4_TYPE_ID } from '../constants';
import { C4_EXAMPLES } from './sources';
import webshopDa from './webshop.da.json';
import webshopEn from './webshop.en.json';
import bookingDa from './booking.da.json';
import bookingEn from './booking.en.json';

export { buildC4Example } from './build';
export { C4_EXAMPLES } from './sources';

/** Typens indbyggede eksempler (genereret .swerk-indhold pr. sprog). */
export const c4Examples = defineExamples(
  C4_TYPE_ID,
  C4_EXAMPLES.map(({ id, title, description }) => ({
    id,
    title,
    description,
    importer: '',
    text: {},
  })),
  {
    webshop: { en: webshopEn, da: webshopDa },
    booking: { en: bookingEn, da: bookingDa },
  },
);
