// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineExamples } from '@schemawerk/core';
import { ER_TYPE_ID } from '../constants';
import libraryDa from './library.da.json';
import libraryEn from './library.en.json';
import { SOURCES } from './sources';
import webshopDa from './webshop.da.json';
import webshopEn from './webshop.en.json';

/** ER-diagrammets indbyggede eksempler (genereret .swerk-indhold pr. sprog). */
export const erExamples = defineExamples(ER_TYPE_ID, SOURCES, {
  library: { en: libraryEn, da: libraryDa },
  webshop: { en: webshopEn, da: webshopDa },
});
