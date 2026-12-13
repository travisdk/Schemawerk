// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { BrandIcon, BrandName } from './Brand';
import { useEffect, useId, useRef, useState } from 'react';
import { t } from './messages';
import { Dialog } from './Dialog';

export const COPYRIGHT = 'Copyright (c) 2026 Henrik Juhl. All rights reserved.';

/** Versionen som mennesker ser den: 1.0.0 vises som «1.0»; filnavne og værktøjer bruger alle tre tal. */
export const displayVersion = (version: string) => version.replace(/^(\d+\.\d+)\.0$/, '$1');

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

/** Navn, version, noten om at programmet er under udvikling og copyright. */
function AboutText({ titleId, version }: { readonly titleId: string; readonly version: string }) {
  return (
    <>
      <div className="dmx-about-head">
        <BrandIcon size={48} />
        <div>
          <h2 id={titleId}>
            <BrandName text={t('about.title')} />
          </h2>
          <p className="dmx-about-version">
            {t('about.version', { version: displayVersion(version) })}
          </p>
        </div>
      </div>
      <p className="dmx-dialog-text">{t('about.wip')}</p>
      <p className="dmx-about-copyright">{COPYRIGHT}</p>
      <p className="dmx-dialog-text">{t('about.proprietary')}</p>
    </>
  );
}

/** Om Schemawerk: oplysningerne og tredjepartslicenserne. */
export function AboutDialog({ info, onClose }: AboutDialogProps) {
  const titleId = useId();
  const close = useRef<HTMLButtonElement>(null);
  const [licenses, setLicenses] = useState<Licenses>({ state: 'hidden' });

  const text = useRef<HTMLPreElement>(null);

  useEffect(() => {
    close.current?.focus();
  }, []);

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
    <Dialog
      className={licenses.state === 'shown' ? 'dmx-about dmx-about-wide' : 'dmx-about'}
      labelledBy={titleId}
      onClose={onClose}
    >
      <AboutText titleId={titleId} version={info.version} />
      {licenses.state === 'shown' && (
        <pre
          ref={text}
          className="dmx-about-licenses"
          tabIndex={0}
          aria-label={t('about.licenses')}
        >
          {licenses.text}
        </pre>
      )}
      {licenses.state === 'error' && (
        <p className="dmx-about-error" role="alert">
          {t('about.licensesError')}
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
            {t('about.licenses')}
          </button>
        )}
        <button ref={close} type="button" className="dmx-button dmx-primary" onClick={onClose}>
          {t('about.close')}
        </button>
      </div>
    </Dialog>
  );
}
