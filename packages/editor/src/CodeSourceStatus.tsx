// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from './messages';
import type { SourceState } from './useRememberedSource';

const TEXTS = {
  ready: 'code.sourceFrom',
  reminder: 'code.sourceLast',
  permission: 'code.sourcePermission',
  missing: 'code.sourceMissing',
} as const;

/** Hvor koden kommer fra, eller hvorfor den huskede placering ikke bruges. */
export function CodeSourceStatus({
  state,
  onGrant,
  onForget,
}: {
  readonly state: SourceState;
  onGrant(): Promise<void>;
  onForget(): Promise<void>;
}) {
  if (state.kind === 'none') return null;
  return (
    <div className="dmx-code-source">
      <p className="dmx-dialog-text" role={state.kind === 'missing' ? 'alert' : 'status'}>
        {t(TEXTS[state.kind], { source: state.label })}
      </p>
      <div className="dmx-dialog-actions">
        {state.kind === 'permission' && (
          <button type="button" className="dmx-button dmx-primary" onClick={() => void onGrant()}>
            {t('code.sourceGrant', { source: state.label })}
          </button>
        )}
        <button type="button" className="dmx-button" onClick={() => void onForget()}>
          {t('code.sourceForget')}
        </button>
      </div>
    </div>
  );
}
