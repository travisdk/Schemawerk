// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { GeneratedFile } from '@schemawerk/core';
import { t } from './messages';

interface Props {
  readonly files: readonly GeneratedFile[];
  readonly warnings: readonly string[];
  readonly selected: string | null;
  onSelect(path: string): void;
}

/** Filerne en generator har lavet (valgbare), koden i den valgte fil, og advarslerne. */
export function CodeExportPreview({ files, warnings, selected, onSelect }: Props) {
  const file = files.find((f) => f.path === selected) ?? files[0] ?? null;
  return (
    <>
      {files.length > 0 && (
        <div className="dmx-code-preview">
          <ul className="dmx-code-files" aria-label={t('code.files')}>
            {files.map((f) => (
              <li key={f.path}>
                <button
                  type="button"
                  className={`dmx-button${file?.path === f.path ? ' dmx-primary' : ''}`}
                  onClick={() => onSelect(f.path)}
                >
                  {f.path}
                </button>
              </li>
            ))}
          </ul>
          <pre className="dmx-code-text-preview" data-testid="code-preview">
            {file?.text}
          </pre>
        </div>
      )}
      {warnings.length > 0 && (
        <div className="dmx-code-warnings">
          <p className="dmx-dialog-text">{t('code.exportWarnings', { count: warnings.length })}</p>
          <ul className="dmx-code-list" data-testid="export-warnings">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
