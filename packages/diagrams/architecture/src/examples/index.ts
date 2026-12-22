// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineExamples } from '@schemawerk/core';
import { ARCHITECTURE_TYPE_ID } from '../constants';
import hybridDa from './hybrid.da.json';
import hybridEn from './hybrid.en.json';
import webshopDa from './webshop.da.json';
import webshopEn from './webshop.en.json';
import { ARCHITECTURE_EXAMPLES } from './sources';

/** Typens indbyggede eksempler (genereret .swerk-indhold pr. sprog). */
export const architectureExamples = defineExamples(
  ARCHITECTURE_TYPE_ID,
  ARCHITECTURE_EXAMPLES.map(({ id, title, description }) => ({
    id,
    title,
    description,
    importer: '',
    text: {},
  })),
  {
    webshop: { en: webshopEn, da: webshopDa },
    hybrid: { en: hybridEn, da: hybridDa },
  },
);
