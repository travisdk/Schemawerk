// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { TextExport, TextImport } from '@schemawerk/core';
import { t } from '../messages';
import { fromMarkdownOutline, toMarkdownOutline } from '../markdown';
import { firstContentLine } from './detect';
import { freeMindReferences, fromFreeMind, toFreeMind, toFreeMindBundle } from './freemind';
import { iconsLeftOutWarning } from './icon-loss';
import { fromMermaidMindmap, toMermaidMindmap } from './mermaid-mindmap';
import { fromOpml, toOpml } from './opml';
import { fromPlantUmlMindmap, toPlantUmlMindmap } from './plantuml-mindmap';
import { fromXmind, xmindSheets } from './xmind';
import { freeTopicsWarning, leftOutWarning } from './spec';

/**
 * Tekstformaterne i mind map'et. Listerne er funktioner, så de oversatte navne og advarsler følger sproget
 * der er aktivt når typen oprettes.
 */

export function textExportsOf(): TextExport[] {
  return [
    {
      id: 'markdown',
      label: t('format.markdownOutline'),
      extension: 'md',
      mimeType: 'text/markdown',
      export: toMarkdownOutline,
      exportWarnings: (doc) => [
        ...leftOutWarning(doc, t('format.markdownOutline')),
        ...iconsLeftOutWarning(doc, 'markdown', t('format.markdownOutline'), true),
      ],
    },
    {
      id: 'freemind',
      label: t('format.freemind'),
      extension: 'mm',
      mimeType: 'application/x-freemind',
      export: toFreeMind,
      exportFiles: toFreeMindBundle,
      exportWarnings: (doc) => [
        ...freeTopicsWarning(doc, t('format.freemind')),
        ...iconsLeftOutWarning(doc, 'freemind', t('format.freemind'), false),
      ],
    },
    {
      id: 'opml',
      label: t('format.opml'),
      extension: 'opml',
      mimeType: 'text/x-opml',
      export: toOpml,
      exportWarnings: (doc) => [
        ...leftOutWarning(doc, t('format.opml')),
        ...iconsLeftOutWarning(doc, 'markdown', t('format.opml'), true),
      ],
    },
    {
      id: 'mermaid-mindmap',
      label: t('format.mermaidMindmap'),
      extension: 'mmd',
      mimeType: 'text/plain',
      export: toMermaidMindmap,
      exportWarnings: (doc) => [
        ...leftOutWarning(doc, t('format.mermaidMindmap')),
        ...iconsLeftOutWarning(doc, 'mermaid', t('format.mermaidMindmap'), false),
      ],
    },
    {
      id: 'plantuml-mindmap',
      label: t('format.plantumlMindmap'),
      extension: 'puml',
      mimeType: 'text/plain',
      export: toPlantUmlMindmap,
      exportWarnings: (doc) => [
        ...leftOutWarning(doc, t('format.plantumlMindmap')),
        ...iconsLeftOutWarning(doc, 'plantuml', t('format.plantumlMindmap'), false),
      ],
    },
  ];
}

export function textImportsOf(): TextImport[] {
  return [
    {
      id: 'markdown',
      label: t('format.markdownOutline'),
      extensions: ['md', 'markdown', 'txt'],
      placeholder: t('import.placeholder'),
      import: (text) => fromMarkdownOutline(text),
    },
    {
      id: 'freemind',
      label: t('format.freemind'),
      extensions: ['mm'],
      placeholder: t('import.freemindPlaceholder'),
      detect: (text) => /<map[\s>]/.test(text) && /<node[\s>]/.test(text),
      references: freeMindReferences,
      import: fromFreeMind,
    },
    {
      id: 'opml',
      label: t('format.opml'),
      extensions: ['opml', 'xml'],
      placeholder: t('import.opmlPlaceholder'),
      detect: (text) => /<opml[\s>]/.test(text),
      import: fromOpml,
    },
    {
      id: 'mermaid-mindmap',
      label: t('format.mermaidMindmap'),
      extensions: ['mmd', 'mermaid'],
      placeholder: t('import.mermaidMindmapPlaceholder'),
      detect: (text) => firstContentLine(text) === 'mindmap',
      import: fromMermaidMindmap,
    },
    {
      id: 'plantuml-mindmap',
      label: t('format.plantumlMindmap'),
      extensions: ['puml', 'plantuml'],
      placeholder: t('import.plantumlMindmapPlaceholder'),
      detect: (text) => firstContentLine(text) === '@startmindmap',
      import: fromPlantUmlMindmap,
    },
    {
      id: 'xmind',
      label: t('format.xmind'),
      extensions: ['xmind'],
      binary: true,
      sheets: xmindSheets,
      import: () => {
        throw new Error(t('error.binaryFormat'));
      },
      importBytes: (bytes, options) => fromXmind(bytes, options),
    },
  ];
}

/** Både eksportørerne og importørerne, som felter på diagramtypen. */
export function textFormatsOf() {
  return { textExports: textExportsOf(), textImports: textImportsOf() };
}
