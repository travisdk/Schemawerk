// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Hvilke områder hver web-e2e-test dækker. Et område er en diagramtype eller `code`/`pdf`;
 * '*' betyder "kør ved enhver områdeændring". `affected.test.mjs` fejler, hvis en testfil mangler
 * her, eller hvis filen bruger en diagramtype, der ikke står ud for den.
 */
export const SPEC_AREAS = {
  'about.spec.ts': ['mindmap'],
  'class-type-help.spec.ts': ['class', 'code', 'mindmap'],
  'code-focus.spec.ts': ['code', 'class', 'mindmap'],
  'code-hide-bases.spec.ts': ['code', 'class', 'mindmap'],
  'code-source.spec.ts': ['code', 'class', 'mindmap'],
  'code-export.spec.ts': ['code', 'class'],
  'code-import.spec.ts': ['code', 'class', 'er', 'mindmap'],
  'code-update.spec.ts': ['code', 'class', 'er', 'mindmap'],
  'context-menu.spec.ts': ['mindmap', 'class'],
  'demo.spec.ts': ['*'],
  'editing.spec.ts': ['mindmap'],
  'er-diagram.spec.ts': ['er', 'mindmap'],
  'er-foreign-key.spec.ts': ['er', 'code'],
  'er-line-rows.spec.ts': ['er'],
  'er-row-snap.spec.ts': ['er', 'mindmap'],
  'drag-guides.spec.ts': ['class', 'mindmap'],
  'mindmap-free.spec.ts': ['mindmap'],
  'drop-new.spec.ts': ['state', 'er', 'class', 'activity', 'usecase', 'mindmap'],
  'dfd.spec.ts': ['dfd', 'mindmap', 'pdf'],
  'edge-sides.spec.ts': ['class', 'er', 'mindmap'],
  'fit-visible-area.spec.ts': ['state', 'mindmap'],
  'examples.spec.ts': ['*'],
  'edit-form-visible.spec.ts': ['*'],
  'files.spec.ts': ['mindmap'],
  'icons.spec.ts': ['mindmap'],
  'images.spec.ts': ['mindmap'],
  'line-routing.spec.ts': ['class'],
  'mermaid.spec.ts': ['mindmap', 'class', 'state', 'sequence'],
  'mindmap-formats.spec.ts': ['mindmap'],
  'minimap-visual.spec.ts': ['*'],
  'minimap.spec.ts': ['mindmap'],
  'sequence-toolbar.spec.ts': ['sequence'],
  'state-loop-visual.spec.ts': ['state'],
  'multi-select.spec.ts': ['class'],
  'notes.spec.ts': ['mindmap'],
  'pdf-visual.spec.ts': ['pdf', 'class', 'activity', 'er'],
  'pdf.spec.ts': ['pdf', 'class'],
  'preferences.spec.ts': ['mindmap'],
  'uml-activity-sequence.spec.ts': ['activity', 'sequence', 'mindmap'],
  'uml-class.spec.ts': ['class', 'mindmap'],
  'uml-usecase-state.spec.ts': ['usecase', 'state', 'mindmap'],
  'welcome.spec.ts': ['*'],
};

/** Pakker hvis ændringer kun rammer deres eget område (og dem der bygger på pakken). */
export const AREA_PACKAGES = {
  'packages/diagram-mindmap': 'mindmap',
  'packages/diagram-uml-class': 'class',
  'packages/diagram-uml-usecase': 'usecase',
  'packages/diagram-uml-state': 'state',
  'packages/diagram-uml-activity': 'activity',
  'packages/diagram-uml-sequence': 'sequence',
  'packages/diagram-er': 'er',
  'packages/diagram-dfd': 'dfd',
  'packages/code': 'code',
  'packages/pdf': 'pdf',
};
