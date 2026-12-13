// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ReactNode } from 'react';
import { usePreferences } from '@schemawerk/editor';
import { t } from './messages';
import './demo.css';

export const DOWNLOAD_URL = 'https://schemawerk.henrikjuhl.dk';

/** Webdemoen: editoren med en diskret linje nederst om, hvad demoen er. */
export function DemoFrame({ children }: { readonly children: ReactNode }) {
  // Abonnementet tegner linjen om, når sproget skiftes under Indstillinger.
  usePreferences();
  return (
    <div className="demo-frame">
      <div className="demo-frame-app">{children}</div>
      <footer className="demo-notice">
        <span>{t('demo.notice')}</span>{' '}
        <a href={DOWNLOAD_URL} target="_blank" rel="noopener noreferrer">
          {t('demo.download')}
        </a>
      </footer>
    </div>
  );
}
