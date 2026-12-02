// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { Menu } from './Menu';
import { ToolButton } from './ToolButton';
import { useEditor } from './context';
import type { EditorApi } from './editor-types';
import { t } from './messages';
import { MOD } from './platform-keys';
import { exportMenuItems, importMenuItems, newMenuItems } from './toolbar-items';
import type { TextImport } from '@schemawerk/core';
import type { EditorRegistry } from './types';

export interface ToolbarFileGroupProps {
  readonly api: EditorApi;
  readonly registry: EditorRegistry;
  readonly importers: readonly TextImport[];
  readonly codeExport: boolean;
  readonly codeImport: boolean;
  readonly supportsImages: boolean;
  readonly refocus: () => void;
  readonly chooseImage: () => void;
}

/** Hjem, ny, åbn, gem, eksport, import og billede. */
export function ToolbarFileGroup(props: ToolbarFileGroupProps) {
  const { api, registry, importers, refocus } = props;
  const type = useEditor((s) => s.type);
  const selection = useEditor((s) => s.selection);
  const newItems = newMenuItems(registry, (typeId) => void api.newDocument(typeId));
  const exportItems = exportMenuItems({
    type,
    codeExport: props.codeExport,
    onCode: () => api.openCodeExport(),
    onExport: (kind) => api.exportAs(kind),
  });
  const importItems = importMenuItems({
    importers,
    codeImport: props.codeImport,
    onImport: (id) => api.openImport(id),
    onCode: () => api.openCodeImport(),
  });
  return (
    <>
      <div className="dmx-group">
        <ToolButton
          label={t('toolbar.home')}
          icon="home"
          iconOnly
          title={t('toolbar.homeTitle')}
          onClick={() => void api.goHome()}
        />
      </div>
      <div className="dmx-group">
        {newItems.length > 1 ? (
          <Menu label={t('toolbar.new')} icon="file-plus" items={newItems} wide onClose={refocus} />
        ) : (
          <ToolButton
            label={t('toolbar.new')}
            icon="file-plus"
            title={t('toolbar.newTitle', { shortcut: `${MOD}N` })}
            onClick={() => void api.newDocument()}
          />
        )}
        <ToolButton
          label={t('toolbar.open')}
          icon="folder-open"
          iconOnly
          title={t('toolbar.openTitle', { shortcut: `${MOD}O` })}
          onClick={() => void api.open()}
        />
        <ToolButton
          label={t('toolbar.save')}
          icon="save"
          iconOnly
          title={t('toolbar.saveTitle', { shortcut: `${MOD}S` })}
          onClick={() => void api.save()}
        />
        <ToolButton
          label={t('toolbar.saveAs')}
          icon="save-all"
          iconOnly
          title={t('toolbar.saveAsTitle', { shortcut: `${MOD}Shift+S` })}
          onClick={() => void api.saveAs()}
        />
        <Menu label={t('toolbar.export')} icon="download" items={exportItems} onClose={refocus} />
        {importers.length > 1 ? (
          <Menu label={t('toolbar.import')} icon="upload" items={importItems} />
        ) : importers.length === 1 ? (
          <ToolButton
            label={t('toolbar.import')}
            icon="upload"
            title={t('toolbar.importFrom', { format: importers[0]?.label ?? '' })}
            onClick={() => api.openImport()}
          />
        ) : null}
        {props.supportsImages && (
          <ToolButton
            label={t('toolbar.image')}
            icon="image"
            title={t('toolbar.imageTitle')}
            disabled={!selection}
            onClick={props.chooseImage}
          />
        )}
      </div>
    </>
  );
}
