// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { canRedo, canUndo } from '@schemawerk/core';
import { ToolButton } from './ToolButton';
import { useEditor } from './context';
import type { EditorApi } from './editor-types';
import { t } from './messages';
import { MOD } from './platform-keys';

/** Fortryd og gentag. */
export function ToolbarHistory({ api, refocus }: { api: EditorApi; refocus: () => void }) {
  const history = useEditor((s) => s.history);
  return (
    <div className="dmx-group">
      <ToolButton
        label={t('toolbar.undo')}
        icon="undo"
        iconOnly
        title={t('toolbar.undoTitle', { shortcut: `${MOD}Z` })}
        disabled={!canUndo(history)}
        onClick={() => {
          api.undo();
          refocus();
        }}
      />
      <ToolButton
        label={t('toolbar.redo')}
        icon="redo"
        iconOnly
        title={t('toolbar.redoTitle', { shortcut: `${MOD}Y` })}
        disabled={!canRedo(history)}
        onClick={() => {
          api.redo();
          refocus();
        }}
      />
    </div>
  );
}
