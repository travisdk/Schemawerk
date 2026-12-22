// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ExampleSource } from '@schemawerk/core';
import { NETWORK, PROCESS } from './texts';

/**
 * Eksemplerne er bygget med kode (`build.ts`), fordi et frit diagram ikke har noget tekstformat;
 * `importer` og `text` bruges derfor ikke. Det genererede indhold ligger ved siden af.
 */
export const SOURCES: readonly ExampleSource[] = [
  {
    id: 'network',
    importer: '',
    title: { en: NETWORK.en.title, da: NETWORK.da.title },
    description: {
      en: 'Internet, router, server, database and two computers, drawn with icons.',
      da: 'Internet, router, server, database og to computere, tegnet med ikoner.',
    },
    text: {},
  },
  {
    id: 'process',
    importer: '',
    title: { en: PROCESS.en.title, da: PROCESS.da.title },
    description: {
      en: 'Shapes, free lines, text boxes and colours.',
      da: 'Figurer, frie linjer, tekstbokse og farver.',
    },
    text: {},
  },
];
