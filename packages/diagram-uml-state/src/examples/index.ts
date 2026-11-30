// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineExamples } from '@schemawerk/core';
import { UML_STATE_TYPE_ID } from '../constants';
import doorDa from './door.da.json';
import doorEn from './door.en.json';
import orderDa from './order.da.json';
import orderEn from './order.en.json';
import { SOURCES } from './sources';

/** Typens indbyggede eksempler (genereret .swerk-indhold pr. sprog). */
export const stateExamples = defineExamples(UML_STATE_TYPE_ID, SOURCES, {
  door: { en: doorEn, da: doorDa },
  order: { en: orderEn, da: orderDa },
});
