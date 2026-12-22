// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineExamples } from '@schemawerk/core';
import { UML_CLASS_TYPE_ID } from '../constants';
import basicsDa from './basics.da.json';
import basicsEn from './basics.en.json';
import webshopDa from './webshop.da.json';
import webshopEn from './webshop.en.json';
import { SOURCES } from './sources';

/** Typens indbyggede eksempler (genereret .swerk-indhold pr. sprog). */
export const classExamples = defineExamples(UML_CLASS_TYPE_ID, SOURCES, {
  basics: { en: basicsEn, da: basicsDa },
  webshop: { en: webshopEn, da: webshopDa },
});
