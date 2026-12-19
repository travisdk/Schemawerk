// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId } from 'react';
import { useEditor, useEditorStore } from './context';
import { Dialog } from './Dialog';
import { IconBrowser } from './IconBrowser';
import { t } from './messages';

/** Ikonvælgeren for ét element (typer med `iconSlot`): søg, vælg eller fjern ikonet. */
export function NodeIconDialog({ refocus }: { readonly refocus: () => void }) {
  const titleId = useId();
  const store = useEditorStore();
  const target = useEditor((s) => s.iconTarget);
  const type = useEditor((s) => s.type);
  const current = useEditor((s) =>
    s.iconTarget ? (s.type.iconSlot?.current(s.doc, s.iconTarget) ?? null) : null,
  );
  if (!target || !type.iconSlot) return null;
  const close = () => {
    store.setState({ iconTarget: null });
    refocus();
  };
  const set = (ref: string | null) => {
    const state = store.getState();
    state.dispatch(type.iconSlot?.set(state.context(), target, ref) ?? null);
    close();
  };
  return (
    <Dialog labelledBy={titleId} className="dmx-icon-picker" onClose={close}>
      <h2 id={titleId}>{t('icons.pickTitle')}</h2>
      <div className="dmx-decor-icons">
        <IconBrowser disabled={false} onPick={set} />
        <button type="button" className="dmx-button" disabled={!current} onClick={() => set(null)}>
          {t('icons.removeIcon')}
        </button>
      </div>
    </Dialog>
  );
}
