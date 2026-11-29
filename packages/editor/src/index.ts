// Copyright (c) 2026 Henrik Juhl. All rights reserved.
export { SchemawerkEditor } from './SchemawerkEditor';
export type { SchemawerkEditorProps, EditorApi, EditorStatus } from './SchemawerkEditor';
export { NodeTextEditor } from './NodeTextEditor';
export { AboutDialog, COPYRIGHT } from './AboutDialog';
export type { AboutInfo } from './AboutDialog';
export { Welcome } from './Welcome';
export type { WelcomeProps } from './Welcome';
export { loadEditorFonts } from './fonts';
export { Icon } from './icons';
export type { NodeTextEditorProps } from './NodeTextEditor';
export { useEditor, useEditorStore } from './context';
export { createEditorStore, isDirty, selectedIds } from './store';
export type { EditorStore, EditorState, EditorActions, EditingState, Notice } from './store';
export {
  DOCUMENT_FILTERS,
  OPEN_DOCUMENT_FILTERS,
  baseFileName,
  currentTheme,
  displayName,
  exportDocument,
  goHome,
  importText,
  loadFromText,
  newDocument,
  openDocument,
  saveDocument,
  svgToPng,
} from './file-actions';
export type { ExportKind } from './file-actions';
export type * from './platform';
export type * from './types';
export { PreferencesDialog } from './PreferencesDialog';
export type { PreferencesDialogProps } from './PreferencesDialog';
export {
  DEFAULT_PREFERENCES,
  LANGUAGES,
  activeLanguage,
  applyTheme,
  getLanguagePreference,
  getPreferences,
  setLanguagePreference,
  setPreferences,
  usePreferences,
} from './preferences';
export type { Preferences, ThemePreference } from './preferences';
