// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { MenuItem } from './Menu';
import type { ElementMenuOps } from './context-menu-items';
import { t } from './messages';
import { MOD } from './platform-keys';

/** Klip-punkterne for de markerede elementer: klip, kopiér, dublér og (når der er noget at sætte ind) indsæt. */
export function clipboardMenuItems(ops: ElementMenuOps, ids: readonly string[]): MenuItem[] {
  return [
    {
      id: 'cut',
      label: t('menu.cut'),
      icon: 'scissors',
      hint: `${MOD}X`,
      onSelect: () => ops.copy(ids, true),
    },
    {
      id: 'copy',
      label: t('menu.copy'),
      icon: 'copy',
      hint: `${MOD}C`,
      onSelect: () => ops.copy(ids, false),
    },
    {
      id: 'duplicate',
      label: t('menu.duplicate'),
      icon: 'copy-plus',
      hint: `${MOD}D`,
      onSelect: () => ops.duplicate(ids),
    },
    ...(ops.canPaste
      ? [
          {
            id: 'paste',
            label: t('menu.paste'),
            icon: 'clipboard',
            hint: `${MOD}V`,
            onSelect: () => ops.paste(),
          },
        ]
      : []),
  ];
}
