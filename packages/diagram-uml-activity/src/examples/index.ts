// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineExamples } from '@schemawerk/core';
import { UML_ACTIVITY_TYPE_ID } from '../constants';
import coffeeDa from './coffee.da.json';
import coffeeEn from './coffee.en.json';
import ordersDa from './orders.da.json';
import ordersEn from './orders.en.json';
import { SOURCES } from './sources';

/** Typens indbyggede eksempler (genereret .swerk-indhold pr. sprog). */
export const activityExamples = defineExamples(UML_ACTIVITY_TYPE_ID, SOURCES, {
  coffee: { en: coffeeEn, da: coffeeDa },
  orders: { en: ordersEn, da: ordersDa },
});
