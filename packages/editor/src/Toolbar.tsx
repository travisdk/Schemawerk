// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { BrandLogo } from './Brand';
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
          <BrandLogo height={24} />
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
