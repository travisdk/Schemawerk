// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createTranslator } from '@schemawerk/core';

const en = {
  'autosave.quota':
    'Automatic saving is full. The document is still open; save it to a file to keep it.',
  'autosave.failed':
    'Automatic saving failed. The document is still open; save it to a file to keep it.',
  'import.chooseSource':
    'OK: choose the folder that holds the images. Cancel: choose the image files one by one.',
  'demo.notice':
    'Demo: documents are only saved in this browser. Schemawerk {version} is work in progress; more features are being added over time.',
  'demo.download': 'Get the desktop app',
};

const da = {
  'autosave.quota':
    'Den automatiske gemning er fuld. Dokumentet er stadig åbent; gem det til en fil for at beholde det.',
  'autosave.failed':
    'Den automatiske gemning mislykkedes. Dokumentet er stadig åbent; gem det til en fil for at beholde det.',
  'import.chooseSource': 'OK: vælg mappen med billederne. Annuller: vælg billedfilerne en for en.',
  'demo.notice':
    'Demo: dokumenter gemmes kun i denne browser. Schemawerk {version} er under udvikling; der kommer løbende flere funktioner.',
  'demo.download': 'Hent desktop-appen',
};

export const t = createTranslator({ en, da });
