// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineExamples } from '@schemawerk/core';
import { FLOWCHART_TYPE_ID } from '../constants';
import loginDa from './login.da.json';
import loginEn from './login.en.json';
import ordersDa from './orders.da.json';
import ordersEn from './orders.en.json';
import { SOURCES } from './sources';

/** Typens indbyggede eksempler (genereret .swerk-indhold pr. sprog). */
export const flowchartExamples = defineExamples(FLOWCHART_TYPE_ID, SOURCES, {
  login: { en: loginEn, da: loginDa },
  orders: { en: ordersEn, da: ordersDa },
});
