// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useId, useRef, useState } from 'react';
import type { TextImport } from '@schemawerk/core';
import { t } from './messages';

interface ImportDialogProps {
  readonly importer: TextImport;
  onImport(text: string): void;
  onPickFile(): Promise<string | null>;
  onClose(): void;
}

export function ImportDialog({ importer, onImport, onPickFile, onClose }: ImportDialogProps) {
  const [text, setText] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();

  useEffect(() => {
    area.current?.focus();
  }, []);

  return (
    <div className="dmx-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="dmx-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && text.trim()) {
            onImport(text);
          }
        }}
      >
        <h2 id={titleId}>{t('import.title', { format: importer.label })}</h2>
        <p className="dmx-dialog-text">
          {importer.id === 'markdown'
            ? t('import.markdownIntro')
            : t('import.intro', { format: importer.label })}
        </p>
        <textarea
          ref={area}
          className="dmx-textarea"
          aria-label={t('import.textLabel')}
          placeholder={importer.placeholder}
          value={text}
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="dmx-dialog-actions">
          <button
            type="button"
            className="dmx-button"
            onClick={async () => {
              const picked = await onPickFile();
              if (picked !== null) setText(picked);
            }}
          >
            {t('import.fromFile')}
          </button>
          <span className="dmx-spacer" />
          <button type="button" className="dmx-button" onClick={onClose}>
            {t('import.cancel')}
          </button>
          <button
            type="button"
            className="dmx-button dmx-primary"
            disabled={!text.trim()}
            onClick={() => onImport(text)}
          >
            {t('import.import')}
          </button>
        </div>
      </div>
    </div>
  );
}
