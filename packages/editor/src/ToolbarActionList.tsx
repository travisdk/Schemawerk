// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramAction, EditorContext } from '@schemawerk/core';
import { Menu } from './Menu';
import { ToolButton } from './ToolButton';
import { disabledReason, groupDisabled, type groupActions } from './toolbar-items';

type ActionEntry = ReturnType<typeof groupActions>[number];

/** Handlingerne for den aktuelle diagramtype: enkeltknapper, og grupper som menuer. */
export function ToolbarActionList({
  entries,
  ctx,
  runAction,
}: {
  readonly entries: readonly ActionEntry[];
  readonly ctx: EditorContext;
  runAction(action: DiagramAction): void;
}) {
  return (
    <div className="dmx-group dmx-actions">
      {entries.map((entry) =>
        'group' in entry ? (
          <Menu
            key={entry.group}
            label={entry.actions[0]?.groupLabel?.(ctx) ?? entry.group}
            disabled={groupDisabled(entry.actions, ctx)}
            {...(entry.actions[0]?.icon ? { icon: entry.actions[0].icon } : {})}
            items={entry.actions.map((action) => ({
              id: action.id,
              label: action.label,
              ...(action.icon ? { icon: action.icon } : {}),
              ...(action.shortcut ? { hint: action.shortcut } : {}),
              ...(action.checked ? { checked: action.checked(ctx) } : {}),
              disabled: !action.isEnabled(ctx),
              disabledReason: disabledReason(action, ctx),
              onSelect: () => runAction(action),
            }))}
          />
        ) : (
          <ToolButton
            key={entry.action.id}
            label={entry.action.label}
            {...(entry.action.icon ? { icon: entry.action.icon } : {})}
            title={
              !entry.action.isEnabled(ctx)
                ? `${entry.action.label}: ${disabledReason(entry.action, ctx)}`
                : entry.action.shortcut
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
  );
}
