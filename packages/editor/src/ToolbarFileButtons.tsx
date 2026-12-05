// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { ToolButton } from './ToolButton';
import type { EditorApi } from './editor-types';
import { t } from './messages';
import { MOD } from './platform-keys';

/** Åbn, gem og gem som. */
export function ToolbarFileButtons({ api }: { readonly api: EditorApi }) {
  return (
    <>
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
    </>
  );
}
