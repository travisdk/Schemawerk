// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useId, useState } from 'react';
import type { TextImport } from '@schemawerk/core';
import type { BinaryFile, PlatformServices } from './platform';
import { errorText } from './errors';
import { t } from './messages';

interface Props {
  readonly importer: TextImport;
  readonly platform: PlatformServices;
  onImport(file: BinaryFile, sheet: number): void;
  onClose(): void;
}

// Over 60 linjer bevidst: dialogen samler fil, ark og import om samme tilstand (som CodeImportDialog).
/** Import af en binær fil (XMind): vælg filen, og vælg ark når den har flere. */
export function BinaryImportDialog({ importer, platform, onImport, onClose }: Props) {
  const titleId = useId();
  const [file, setFile] = useState<BinaryFile | null>(null);
  const [sheets, setSheets] = useState<readonly string[]>([]);
  const [sheet, setSheet] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const choose = async () => {
    setError(null);
    try {
      const picked = await platform.openBinaryFile?.([
        { name: importer.label, extensions: importer.extensions },
      ]);
      if (!picked) return;
      const list = importer.sheets?.(picked.bytes) ?? [];
      setFile(picked);
      setSheets(list);
      setSheet(0);
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <div className="dmx-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dmx-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{t('import.title', { format: importer.label })}</h2>
        <p className="dmx-dialog-text">{t('import.binaryIntro')}</p>
        <div className="dmx-dialog-actions">
          <button type="button" className="dmx-button" onClick={() => void choose()}>
            {t('import.chooseFile')}
          </button>
          {file && <span className="dmx-dialog-text">{file.name}</span>}
        </div>
        {sheets.length > 1 && (
          <label>
            {t('import.sheetLabel')}
            <select value={sheet} onChange={(e) => setSheet(Number(e.target.value))}>
              {sheets.map((title, i) => (
                <option key={i} value={i}>
                  {title}
                </option>
              ))}
            </select>
          </label>
        )}
        {error && (
          <p className="dmx-dialog-text" role="alert">
            {error}
          </p>
        )}
        <div className="dmx-dialog-actions">
          <span className="dmx-spacer" />
          <button type="button" className="dmx-button" onClick={onClose}>
            {t('import.cancel')}
          </button>
          <button
            type="button"
            className="dmx-button dmx-primary"
            disabled={!file}
            onClick={() => file && onImport(file, sheet)}
          >
            {t('import.import')}
          </button>
        </div>
      </div>
    </div>
  );
}
