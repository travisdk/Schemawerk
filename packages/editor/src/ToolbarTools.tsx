// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { Menu } from './Menu';
import { ToolButton } from './ToolButton';
import { useEditor, useEditorStore } from './context';
import type { DiagramAction } from '@schemawerk/core';
import { ToolbarTypeMenus } from './ToolbarTypeMenus';
import { groupActions } from './toolbar-items';

/** Anden række: den aktuelle diagramtypes handlinger og dens menuer. */
export function ToolbarTools({ refocus }: { refocus: () => void }) {
  const store = useEditorStore();
  const type = useEditor((s) => s.type);
  const doc = useEditor((s) => s.doc);
  const layout = useEditor((s) => s.layout);
  const selection = useEditor((s) => s.selection);
  const ctx = { doc, layout, selection };
  const actionEntries = groupActions(type.actions ?? []);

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
      <div className="dmx-group dmx-actions">
        {actionEntries.map((entry) =>
          'group' in entry ? (
            <Menu
              key={entry.group}
              label={entry.group}
              {...(entry.actions[0]?.icon ? { icon: entry.actions[0].icon } : {})}
              items={entry.actions.map((action) => ({
                id: action.id,
                label: action.label,
                ...(action.icon ? { icon: action.icon } : {}),
                ...(action.shortcut ? { hint: action.shortcut } : {}),
                ...(action.checked ? { checked: action.checked(ctx) } : {}),
                disabled: !action.isEnabled(ctx),
                onSelect: () => runAction(action),
              }))}
            />
          ) : (
            <ToolButton
              key={entry.action.id}
              label={entry.action.label}
              {...(entry.action.icon ? { icon: entry.action.icon } : {})}
              title={
                entry.action.shortcut
                  ? `${entry.action.label} (${entry.action.shortcut})`
                  : entry.action.label
              }
              disabled={!entry.action.isEnabled(ctx)}
              {...(entry.action.checked ? { pressed: entry.action.checked(ctx) } : {})}
              onClick={() => runAction(entry.action)}
            />
          ),
        )}
      </div>
      <ToolbarTypeMenus refocus={refocus} />
    </div>
  );
}
