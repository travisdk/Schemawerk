// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useId, useMemo, useState } from 'react';
import type {
  CodeImportAnalysis,
  CodeImportService,
  ImportResult,
  SourceFile,
} from '@schemawerk/core';
import { CodeImportOptions, type CodeChoice } from './CodeImportOptions';
import type { PlatformServices } from './platform';
import { errorText } from './errors';
import { t } from './messages';

interface Props {
  readonly service: CodeImportService;
  readonly platform: PlatformServices;
  /** Indlæser resultatet; false hvis brugeren afviste at forlade det åbne dokument. */
  onImport(result: ImportResult): Promise<boolean>;
  onClose(): void;
}

/** Gruppen en fil hører til: den første mappe, ellers filen selv. */
const groupOf = (path: string) => (path.includes('/') ? path.split('/')[0] : path) ?? path;

const NO_CHOICE: CodeChoice = {
  groups: new Set(),
  languages: new Set(),
  includePrivate: false,
  target: 'class',
};

// Over 60 linjer bevidst: komponenten er mest markup (to visninger i samme dialog); tilstanden og
// handlingerne hører sammen med den.
/** Vælg mappe eller filer, vælg hvad der skal med, og læs dem som et diagram. */
export function CodeImportDialog({ service, platform, onImport, onClose }: Props) {
  const titleId = useId();
  const [files, setFiles] = useState<readonly SourceFile[]>([]);
  const [analysis, setAnalysis] = useState<CodeImportAnalysis | null>(null);
  const [choice, setChoice] = useState<CodeChoice>(NO_CHOICE);
  const [warnings, setWarnings] = useState<readonly string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const groupCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of files) counts.set(groupOf(f.path), (counts.get(groupOf(f.path)) ?? 0) + 1);
    return counts;
  }, [files]);
  const chosen = useMemo(
    () => files.filter((f) => choice.groups.has(groupOf(f.path))),
    [files, choice.groups],
  );
  const canEr = Boolean(analysis?.hasDbContext) && choice.languages.has('csharp');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pick = async (mode: 'directory' | 'files') => {
    setError(null);
    try {
      const extensions = service.languages.flatMap((l) => l.extensions);
      const set = await platform.openSourceFiles?.({ mode, extensions });
      if (!set) return;
      if (set.files.length === 0) {
        setError(t('code.noFiles'));
        return;
      }
      const found = await service.analyze(set.files);
      setFiles(set.files);
      setAnalysis(found);
      setChoice({
        ...NO_CHOICE,
        groups: new Set(set.files.map((f) => groupOf(f.path))),
        languages: new Set(service.languages.filter((l) => found.files[l.id] > 0).map((l) => l.id)),
      });
    } catch (e) {
      setError(errorText(e));
    }
  };

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await service.import(chosen, {
        languages: [...choice.languages],
        includePrivate: choice.includePrivate,
        target: canEr ? choice.target : 'class',
      });
      if (!(await onImport(result))) return;
      if (result.warnings.length > 0) setWarnings(result.warnings);
      else onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dmx-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dmx-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{t('code.title')}</h2>
        {warnings ? (
          <>
            <p className="dmx-dialog-text">{t('code.warningsIntro', { count: warnings.length })}</p>
            <ul className="dmx-code-list" data-testid="code-warnings">
              {warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <p className="dmx-dialog-text">{t('code.intro')}</p>
            <div className="dmx-dialog-actions">
              <button type="button" className="dmx-button" onClick={() => void pick('directory')}>
                {t('code.chooseFolder')}
              </button>
              <button type="button" className="dmx-button" onClick={() => void pick('files')}>
                {t('code.chooseFiles')}
              </button>
            </div>
            {analysis && (
              <CodeImportOptions
                service={service}
                analysis={analysis}
                choice={choice}
                groupCounts={groupCounts}
                canEr={canEr}
                onChange={setChoice}
              />
            )}
            {error && (
              <p className="dmx-dialog-text" role="alert">
                {error}
              </p>
            )}
          </>
        )}
        <div className="dmx-dialog-actions">
          <span className="dmx-spacer" />
          <button type="button" className="dmx-button" onClick={onClose}>
            {warnings ? t('code.close') : t('import.cancel')}
          </button>
          {!warnings && (
            <button
              type="button"
              className="dmx-button dmx-primary"
              disabled={busy || chosen.length === 0 || choice.languages.size === 0}
              onClick={() => void run()}
            >
              {t('import.import')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
