// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useState } from 'react';
import { AUTO_ORTHOGONAL_LIMIT } from '@schemawerk/core';
import { useEditor, useEditorStore } from './context';
import { markLineNoticeShown, wasLineNoticeShown } from './line-notice-store';
import { t } from './messages';

/**
 * Siger diskret til, når et diagram vises med lige linjer alene på grund af sin størrelse, og
 * tilbyder rette vinkler. Vises én gang pr. dokument og bliver stående, til den lukkes.
 */
export function LineLimitNotice() {
  const store = useEditorStore();
  const docId = useEditor((s) => s.doc.id);
  const applies = useEditor((s) => !s.welcome && Boolean(s.type.usesLineFallback?.(s.doc)));
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!applies || wasLineNoticeShown(docId)) return;
    markLineNoticeShown(docId);
    setOpen(docId);
  }, [applies, docId]);

  if (!applies || open !== docId) return null;
  const useRightAngles = () => {
    const { type, doc, layout, dispatch } = store.getState();
    const effect = type.setLineStyle?.({ doc, layout, selection: null }, 'orthogonal');
    if (effect?.command) dispatch({ command: effect.command });
  };
  return (
    <div className="dmx-line-notice" role="status">
      <span>{t('lines.fallback', { limit: AUTO_ORTHOGONAL_LIMIT })}</span>
      <button type="button" className="dmx-button" onClick={useRightAngles}>
        {t('lines.useOrthogonal')}
      </button>
      <button
        type="button"
        className="dmx-button"
        aria-label={t('lines.dismiss')}
        onClick={() => setOpen(null)}
      >
        ×
      </button>
    </div>
  );
}
