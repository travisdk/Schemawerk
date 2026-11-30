// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineExamples } from '@schemawerk/core';
import { UML_USECASE_TYPE_ID } from '../constants';
import cafeDa from './cafe.da.json';
import cafeEn from './cafe.en.json';
import libraryDa from './library.da.json';
import libraryEn from './library.en.json';
import { SOURCES } from './sources';

/** Typens indbyggede eksempler (genereret .swerk-indhold pr. sprog). */
export const useCaseExamples = defineExamples(UML_USECASE_TYPE_ID, SOURCES, {
  cafe: { en: cafeEn, da: cafeDa },
  library: { en: libraryEn, da: libraryDa },
});
