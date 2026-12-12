// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from './messages';

/** Det importen ikke kunne læse eller sprang over. */
export function CodeImportWarnings({ warnings }: { readonly warnings: readonly string[] }) {
  return (
    <>
      <p className="dmx-dialog-text">{t('code.warningsIntro', { count: warnings.length })}</p>
      <ul className="dmx-code-list" data-testid="code-warnings">
        {warnings.map((w, i) => (
          <li key={i}>{w}</li>
        ))}
      </ul>
    </>
  );
}
