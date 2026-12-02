// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { Icon } from './icons';
import { Menu, type MenuItem } from './Menu';
import { ToolButton } from './ToolButton';
import { useEditor } from './context';
import type { EditorApi } from './editor-types';
import { t } from './messages';
import { MOD } from './platform-keys';

/** Dokumentets titel (med ugemt-prik), eksempler, indstillinger og om. */
export function ToolbarTitle({
  api,
  title,
  dirty,
  exampleItems,
}: {
  api: EditorApi;
  title: string;
  dirty: boolean;
  exampleItems: readonly MenuItem[];
}) {
  const type = useEditor((s) => s.type);
  return (
    <>
      <div className="dmx-title" title={title}>
        <Icon name={type.icon} />
        <span data-testid="document-title">{title}</span>
        {dirty && (
          <span
            className="dmx-dirty"
            aria-label={t('toolbar.unsaved')}
            title={t('toolbar.unsaved')}
          />
        )}
      </div>
      {exampleItems.length > 0 && (
        <Menu
          label={t('toolbar.examples')}
          icon="book-open"
          title={t('toolbar.examplesTitle')}
          items={exampleItems}
          align="end"
          wide
        />
      )}
      <ToolButton
        label={t('toolbar.settings')}
        icon="settings"
        iconOnly
        title={t('toolbar.settingsTitle', { shortcut: `${MOD},` })}
        onClick={() => api.openPreferences()}
      />
      <ToolButton
        label={t('toolbar.about')}
        icon="info"
        iconOnly
        title={t('toolbar.aboutTitle')}
        onClick={() => api.openAbout()}
      />
    </>
  );
}
