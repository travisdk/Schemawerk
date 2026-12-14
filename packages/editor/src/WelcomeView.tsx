// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ReactNode } from 'react';
import type { TextImport } from '@schemawerk/core';
import type { EditorDiagramType } from './types';
import type { EditorApi, SchemawerkEditorProps } from './editor-types';
import { MOD } from './platform-keys';
import { Notices } from './Notices';
import { Welcome } from './Welcome';

/** Velkomstskærmen (intet dokument endnu): nyt, åbn, eksempler og import. Dialogerne vises også her. */
export function WelcomeView({
  types,
  importers,
  fileShortcuts,
  examples,
  api,
  dialogs,
  version,
}: {
  readonly types: readonly EditorDiagramType[];
  readonly importers: readonly TextImport[];
  readonly fileShortcuts: boolean;
  readonly examples: SchemawerkEditorProps['examples'];
  readonly api: EditorApi;
  readonly dialogs: ReactNode;
  readonly version: string;
}) {
  return (
    <div className="dmx-app">
      <Welcome
        types={types}
        importers={importers}
        {...(fileShortcuts ? { openShortcut: `${MOD}O` } : {})}
        onNew={(typeId) => void api.newDocument(typeId)}
        onOpen={() => void api.open()}
        onImport={(id) => api.openImport(id)}
        onImportCode={api.canImportCode ? () => api.openCodeImport() : undefined}
        {...(examples
          ? {
              examples: examples.examples,
              onOpenExample: (id: string) => void api.openExample(id),
            }
          : {})}
        onAbout={() => api.openAbout()}
        onPreferences={() => api.openPreferences()}
        version={version}
      />
      <Notices />
      {dialogs}
    </div>
  );
}
