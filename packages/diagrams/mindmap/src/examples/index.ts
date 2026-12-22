// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineExamples } from '@schemawerk/core';
import { MINDMAP_TYPE_ID } from '../constants';
import tripDa from './trip.da.json';
import tripEn from './trip.en.json';
import projectDa from './project.da.json';
import projectEn from './project.en.json';
import { SOURCES } from './sources';

/** Typens indbyggede eksempler (genereret .swerk-indhold pr. sprog). */
export const mindMapExamples = defineExamples(MINDMAP_TYPE_ID, SOURCES, {
  trip: { en: tripEn, da: tripDa },
  project: { en: projectEn, da: projectDa },
});
