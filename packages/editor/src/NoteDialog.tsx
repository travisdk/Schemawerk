// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useId, useRef, useState } from 'react';
import { t } from './messages';
import { Dialog } from './Dialog';

/** Redigering af en notes tekst (detaljer under et emne). Tom tekst fjerner noten. */
interface NoteDialogProps {
  readonly initial: string;
  onSave(text: string): void;
  onClose(): void;
}

export function NoteDialog({ initial, onSave, onClose }: NoteDialogProps) {
  const [text, setText] = useState(initial);
  const area = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();

  useEffect(() => {
    area.current?.focus();
  }, []);

  return (
    <Dialog
      labelledBy={titleId}
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onSave(text);
      }}
    >
      <h2 id={titleId}>{t('note.title')}</h2>
      <p className="dmx-dialog-text">{t('note.intro')}</p>
      <textarea
        ref={area}
        className="dmx-textarea"
        aria-label={t('note.title')}
        value={text}
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="dmx-dialog-actions">
        <button type="button" className="dmx-button" onClick={onClose}>
          {t('note.cancel')}
        </button>
        <button type="button" className="dmx-button dmx-primary" onClick={() => onSave(text)}>
          {t('note.save')}
        </button>
      </div>
    </Dialog>
  );
}
