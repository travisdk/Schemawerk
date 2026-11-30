// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineExamples } from '@schemawerk/core';
import { UML_SEQUENCE_TYPE_ID } from '../constants';
import coffeeDa from './coffee.da.json';
import coffeeEn from './coffee.en.json';
import loginDa from './login.da.json';
import loginEn from './login.en.json';
import { SOURCES } from './sources';

/** Typens indbyggede eksempler (genereret .swerk-indhold pr. sprog). */
export const sequenceExamples = defineExamples(UML_SEQUENCE_TYPE_ID, SOURCES, {
  coffee: { en: coffeeEn, da: coffeeDa },
  login: { en: loginEn, da: loginDa },
});
