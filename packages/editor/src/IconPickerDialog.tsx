// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId, useState, type KeyboardEvent } from 'react';
import { Dialog } from './Dialog';
import { IconsPanel } from './IconsPanel';
import { MarkersPanel } from './MarkersPanel';
import { t } from './messages';

type Tab = 'icons' | 'markers';
const TABS: readonly Tab[] = ['icons', 'markers'];

/** Ikonvælgeren: en fane med ikoner og en med markører. Åbnes fra værktøjslinjen, højreklik og Alt+I. */
export function IconPickerDialog({ onClose }: { readonly onClose: () => void }) {
  const titleId = useId();
  const [tab, setTab] = useState<Tab>('icons');
  const tabId = (value: Tab) => `${titleId}-${value}-tab`;
  const panelId = `${titleId}-panel`;

  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next =
      TABS[(TABS.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    if (next) setTab(next);
  };

  return (
    <Dialog labelledBy={titleId} className="dmx-icon-picker" onClose={onClose}>
      <h2 id={titleId}>{t('icons.title')}</h2>
      <div role="tablist" className="dmx-tabs" onKeyDown={onTabKey}>
        {TABS.map((value) => (
          <button
            key={value}
            id={tabId(value)}
            type="button"
            role="tab"
            className="dmx-tab"
            aria-selected={tab === value}
            aria-controls={panelId}
            tabIndex={tab === value ? 0 : -1}
            onClick={() => setTab(value)}
          >
            {value === 'icons' ? t('icons.tabIcons') : t('icons.tabMarkers')}
          </button>
        ))}
      </div>
      <div id={panelId} role="tabpanel" aria-labelledby={tabId(tab)} className="dmx-tabpanel">
        {tab === 'icons' ? (
          <IconsPanel onApplied={onClose} />
        ) : (
          <MarkersPanel onApplied={() => undefined} />
        )}
      </div>
    </Dialog>
  );
}
