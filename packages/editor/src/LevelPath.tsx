// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { Fragment } from 'react';
import { useEditor, useEditorStore } from './context';
import { t } from './messages';

/** Stien øverst på lærredet i diagrammer med underdiagrammer; et trin klikkes for at gå derop. */
export function LevelPath({ refocus }: { refocus: () => void }) {
  const store = useEditorStore();
  const type = useEditor((s) => s.type);
  const doc = useEditor((s) => s.doc);
  const scope = useEditor((s) => s.scope);
  const welcome = useEditor((s) => s.welcome);
  if (!type.levels || welcome) return null;
  const path = type.levels.path(doc, scope);
  return (
    <nav className="dmx-levels" aria-label={t('levels.label')}>
      {path.map((step, i) => (
        <Fragment key={step.id ?? ''}>
          {i > 0 && <span aria-hidden="true">›</span>}
          <button
            type="button"
            aria-current={i === path.length - 1 ? 'page' : undefined}
            onClick={() => {
              const state = store.getState();
              if (step.id !== state.scope) state.dispatch({ scope: step.id });
              refocus();
            }}
          >
            {step.label}
          </button>
        </Fragment>
      ))}
    </nav>
  );
}
