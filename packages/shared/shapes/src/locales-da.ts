// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Translation } from '@schemawerk/core';
import type { en } from './locales-en';

/** Danske navne på figurerne. */
export const da: Translation<typeof en> = {
  'shape.process': 'Trin',
  'shape.decision': 'Beslutning',
  'shape.terminator': 'Start / slut',
  'shape.io': 'Input / output',
  'shape.predefined-process': 'Foruddefineret proces',
  'shape.document': 'Dokument',
  'shape.multi-document': 'Flere dokumenter',
  'shape.manual-input': 'Manuel indtastning',
  'shape.manual-operation': 'Manuel handling',
  'shape.preparation': 'Forberedelse',
  'shape.data-store': 'Datalager',
  'shape.database': 'Database',
  'shape.connector': 'Forbindelsespunkt (samme side)',
  'shape.off-page-connector': 'Forbindelsespunkt (anden side)',
  'shape.delay': 'Forsinkelse',
  'shape.annotation': 'Kommentar',
  'shape.rectangle': 'Rektangel',
  'shape.rounded-rectangle': 'Afrundet rektangel',
  'shape.ellipse': 'Ellipse',
  'shape.triangle': 'Trekant',
  'shape.star': 'Stjerne',
  'shape.arrow': 'Pil',
  'shape.text': 'Tekstboks',
  'shape.line': 'Linje',
};
