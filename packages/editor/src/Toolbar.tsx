// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from './messages';
import type { EditorApi } from './editor-types';
import type { MenuItem } from './Menu';
import type { EditorRegistry } from './types';
import type { TextImport } from '@schemawerk/core';
import { ToolbarFileGroup } from './ToolbarFileGroup';
import { ToolbarHistory } from './ToolbarHistory';
import { ToolbarTitle } from './ToolbarTitle';
import { ToolbarTools } from './ToolbarTools';

export interface ToolbarProps {
  readonly api: EditorApi;
  readonly registry: EditorRegistry;
  readonly importers: readonly TextImport[];
  readonly codeExport: boolean;
  readonly codeImport: boolean;
  readonly supportsImages: boolean;
  readonly title: string;
  readonly dirty: boolean;
  readonly exampleItems: readonly MenuItem[];
  readonly refocus: () => void;
  readonly chooseImage: () => void;
  readonly openIconPicker: () => void;
}

/** Værktøjslinjen: første række med filer, historik og titel; anden række med diagramtypens værktøjer. */
export function Toolbar(props: ToolbarProps) {
  const { api, refocus, openIconPicker } = props;
  return (
    <header className="dmx-toolbar" role="toolbar" aria-label={t('toolbar.label')}>
      <div className="dmx-toolbar-row">
        <div className="dmx-brand" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" className="dmx-logo">
            <rect x="1" y="1" width="22" height="22" rx="6.5" />
            <circle cx="9" cy="12" r="2.6" />
            <path d="M11.4 10.9 C13.6 9 14.6 7.8 17.4 7.8 M11.4 13.1 C13.6 15 14.6 16.2 17.4 16.2" />
          </svg>
          <span>Schemawerk</span>
        </div>
        <ToolbarFileGroup
          api={api}
          registry={props.registry}
          importers={props.importers}
          codeExport={props.codeExport}
          codeImport={props.codeImport}
          supportsImages={props.supportsImages}
          refocus={refocus}
          chooseImage={props.chooseImage}
        />
        <ToolbarHistory api={api} refocus={refocus} />
        <ToolbarTitle
          api={api}
          title={props.title}
          dirty={props.dirty}
          exampleItems={props.exampleItems}
        />
      </div>
      <ToolbarTools refocus={refocus} openIconPicker={openIconPicker} />
    </header>
  );
}
