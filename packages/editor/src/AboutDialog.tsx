import { useEffect, useId, useRef, useState } from 'react';

export const COPYRIGHT = 'Copyright (c) 2026 Henrik Juhl. All rights reserved.';

export interface AboutInfo {
  readonly version: string;
  /** Hvor tredjepartslicenserne hentes fra (standard: THIRD_PARTY_LICENSES.txt ved siden af appen). */
  readonly licensesUrl?: string;
}

interface AboutDialogProps {
  readonly info: AboutInfo;
  onClose(): void;
}

type Licenses =
  | { state: 'hidden' }
  | { state: 'loading' }
  | { state: 'error' }
  | { state: 'shown'; text: string };

/** Om Diagrammix: navn, version, copyright og tredjepartslicenserne. */
export function AboutDialog({ info, onClose }: AboutDialogProps) {
  const titleId = useId();
  const close = useRef<HTMLButtonElement>(null);
  const [licenses, setLicenses] = useState<Licenses>({ state: 'hidden' });

  const text = useRef<HTMLPreElement>(null);

  useEffect(() => {
    close.current?.focus();
  }, []);

  // Escape lukker, uanset hvor fokus er (knappen der viste licenserne forsvinder).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  useEffect(() => {
    if (licenses.state === 'shown') text.current?.focus();
  }, [licenses.state]);

  const showLicenses = async () => {
    setLicenses({ state: 'loading' });
    try {
      const response = await fetch(info.licensesUrl ?? 'THIRD_PARTY_LICENSES.txt');
      if (!response.ok) throw new Error(String(response.status));
      setLicenses({ state: 'shown', text: await response.text() });
    } catch {
      setLicenses({ state: 'error' });
    }
  };

  return (
    <div className="dmx-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className={
          licenses.state === 'shown'
            ? 'dmx-dialog dmx-about dmx-about-wide'
            : 'dmx-dialog dmx-about'
        }
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="dmx-about-head">
          <svg viewBox="0 0 24 24" width="44" height="44" className="dmx-logo" aria-hidden="true">
            <rect x="1" y="1" width="22" height="22" rx="6.5" />
            <circle cx="9" cy="12" r="2.6" />
            <path d="M11.4 10.9 C13.6 9 14.6 7.8 17.4 7.8 M11.4 13.1 C13.6 15 14.6 16.2 17.4 16.2" />
          </svg>
          <div>
            <h2 id={titleId}>Om Diagrammix</h2>
            <p className="dmx-about-version">Version {info.version}</p>
          </div>
        </div>
        <p className="dmx-about-copyright">{COPYRIGHT}</p>
        <p className="dmx-dialog-text">
          Diagrammix er proprietær software. Tredjepartskomponenter er omfattet af deres egne
          licenser.
        </p>
        {licenses.state === 'shown' && (
          <pre
            ref={text}
            className="dmx-about-licenses"
            tabIndex={0}
            aria-label="Tredjepartslicenser"
          >
            {licenses.text}
          </pre>
        )}
        {licenses.state === 'error' && (
          <p className="dmx-about-error" role="alert">
            Tredjepartslicenserne kunne ikke indlæses.
          </p>
        )}
        <div className="dmx-dialog-actions">
          {licenses.state !== 'shown' && (
            <button
              type="button"
              className="dmx-button"
              disabled={licenses.state === 'loading'}
              onClick={() => void showLicenses()}
            >
              Tredjepartslicenser
            </button>
          )}
          <button ref={close} type="button" className="dmx-button dmx-primary" onClick={onClose}>
            Luk
          </button>
        </div>
      </div>
    </div>
  );
}
