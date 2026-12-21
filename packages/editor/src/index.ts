// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Offentligt API: kun det, apps og diagramtyper bruger (plus typerne i dets signaturer).
export { SchemawerkEditor } from './SchemawerkEditor';
export type { SchemawerkEditorProps, EditorApi, EditorStatus } from './SchemawerkEditor';
export { NodeTextEditor } from './NodeTextEditor';
export type { NodeTextEditorProps } from './NodeTextEditor';
export { COPYRIGHT } from './AboutDialog';
export type { AboutInfo } from './AboutDialog';
export { loadEditorFonts } from './fonts';
export { Icon } from './icons';
export { isMac } from './platform-keys';
export type { EditorStore, EditorState, EditorActions, EditingState, Notice } from './store';
export { displayName, newDocument } from './file-actions';
export type { ExportKind } from './export-actions';
export type * from './platform';
export type * from './source-memory';
export { mountPrint, printInBrowser } from './print-dom';
export type { PrintIntent } from './PrintDialog';
export type * from './types';
export { activeLanguage, applyTheme, getPreferences, usePreferences } from './preferences';
export type { Preferences, ThemePreference } from './preferences';
export { useAssetUrl, assetUrlCount } from './assets-view';
export { AssetImage } from './AssetImage';
export { useCanvasZoom } from './canvas-zoom';
// Til tests i værterne: menuens opbygning og storen uden React (ingen ny adfærd).
export { createEditorStore } from './store';
export { canvasMenuItems, elementMenuItems } from './context-menu-items';
// Til diagramtypernes ikoner og markører på skærmen: de samme komponenter og opslag som ikonvælgeren bruger.
export { useEditor, useEditorStore } from './context';
export { LucideIcon, PlaceholderIcon } from './LucideIcon';
export { IconGlyph } from './IconGlyph';
export { TablerIcon } from './TablerIcon';
export { MarkerGlyph } from './MarkerGlyph';
export { iconMarkupFor, preloadIcons } from './icon-library';
