// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from './messages';

/** Niveauerne under de samme navne, som de kan vælges med. */
const LEVELS = [
  ['code.focus.domain', 'code.help.domain'],
  ['code.focus.ef', 'code.help.data'],
  ['code.erDiagram', 'code.help.database'],
] as const;

/** «Hvilken skal jeg vælge?»: de tre niveauer og forskellen på de to diagrammer. Foldet sammen. */
export function CodeHelp() {
  return (
    <details className="dmx-code-help" data-testid="code-help">
      <summary>{t('code.help')}</summary>
      {LEVELS.map(([name, text]) => (
        <p key={name}>
          <strong>{t(name)}.</strong> {t(text)}
        </p>
      ))}
      <p>{t('code.help.differences')}</p>
      <ul>
        <li>{t('code.help.inheritance')}</li>
        <li>{t('code.help.owned')}</li>
        <li>{t('code.help.manyToMany')}</li>
      </ul>
      <p>{t('code.help.extras')}</p>
    </details>
  );
}
