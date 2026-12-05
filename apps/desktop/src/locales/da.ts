// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Translation } from '@schemawerk/core';
import type { en } from './en';

/** Danske tekster for desktop. */
export const da: Translation<typeof en> = {
  'code.overwriteTitle': 'Erstat eksisterende filer?',
  'code.overwriteFiles':
    'Disse filer findes allerede i mappen og ville blive erstattet: {files}. Erstat dem?',
  'code.replace': 'Erstat',
  'confirm.discardOk': 'Kassér',
  'confirm.cancel': 'Annullér',
  'confirm.close': 'Dokumentet har ændringer der ikke er gemt. Vil du lukke alligevel?',
  'confirm.closeOk': 'Luk uden at gemme',
  'pdf.overwrite': 'Filen {file} findes allerede. Vil du erstatte den?',
};
