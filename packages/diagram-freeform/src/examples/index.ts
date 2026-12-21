// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineExamples } from '@schemawerk/core';
import { FREEFORM_TYPE_ID } from '../constants';
import networkDa from './network.da.json';
import networkEn from './network.en.json';
import processDa from './process.da.json';
import processEn from './process.en.json';
import { SOURCES } from './sources';

/** Typens indbyggede eksempler (genereret .swerk-indhold pr. sprog; se examples.test.ts). */
export const freeformExamples = defineExamples(FREEFORM_TYPE_ID, SOURCES, {
  network: { en: networkEn, da: networkDa },
  process: { en: processEn, da: processDa },
});
