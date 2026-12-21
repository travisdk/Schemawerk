// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { ToolButton } from './ToolButton';
import { ToolbarActionList } from './ToolbarActionList';
import { useEditor, useEditorStore } from './context';
import type { DiagramAction } from '@schemawerk/core';
import { ToolbarTypeMenus } from './ToolbarTypeMenus';
import { actionsOf, groupActions } from './toolbar-items';
import { t } from './messages';

/** Anden række: den aktuelle diagramtypes handlinger og dens menuer. */
export function ToolbarTools({
  refocus,
  openIconPicker,
}: {
  refocus: () => void;
  openIconPicker: () => void;
}) {
  const store = useEditorStore();
  const type = useEditor((s) => s.type);
  const doc = useEditor((s) => s.doc);
  const layout = useEditor((s) => s.layout);
  const selection = useEditor((s) => s.selection);
  const multi = useEditor((s) => s.multi);
  const selected = multi.length > 0 ? multi : selection ? [selection] : [];
  const ctx = { doc, layout, selection, selected };
  const actionEntries = groupActions(actionsOf(type, ctx).filter((a) => a.toolbar !== false));

  const runAction = (action: DiagramAction) => {
    const state = store.getState();
    if (state.multi.length > 1 && action.shortcut === 'Delete') {
      state.deleteElements(state.multi, action.label);
      refocus();
      return;
    }
    state.dispatch(action.run(state.context()));
    if (!store.getState().editing) refocus();
  };

  return (
    <div className="dmx-toolbar-row dmx-toolbar-tools">
      <ToolbarActionList entries={actionEntries} ctx={ctx} runAction={runAction} />
      {type.decor && (
        <div className="dmx-group">
          <ToolButton
            label={t('toolbar.icons')}
            icon="smile-plus"
            title={`${t('toolbar.icons')} (Alt+I)`}
            disabled={selection === null}
            onClick={openIconPicker}
          />
        </div>
      )}
      <ToolbarTypeMenus refocus={refocus} />
    </div>
  );
}
