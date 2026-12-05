// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useRef, type CSSProperties } from 'react';
import type { PreparedPrint } from '@schemawerk/core';
import { t } from './messages';
import { registerPrintFonts } from './print-fonts';
import { svgElement } from './print-svg';
import type { PreparedState } from './usePreparedPrint';

/** Flere sider end dette vises ikke i forhåndsvisningen (de kommer stadig med). */
const SHOWN = 24;

function Page({ svg, label }: { readonly svg: string; readonly label: string }) {
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    sheet.current?.replaceChildren(svgElement(svg));
  }, [svg]);
  return <div ref={sheet} className="dmx-preview-page" role="img" aria-label={label} />;
}

function Pages({ prepared }: { readonly prepared: PreparedPrint }) {
  useEffect(() => void registerPrintFonts(prepared.fonts), [prepared]);
  const { pages, columns, pageWidth, pageHeight } = prepared;
  const style = { '--columns': columns, '--ratio': pageWidth / pageHeight } as CSSProperties;
  return (
    <div className={`dmx-preview-pages${pages.length === 1 ? ' single' : ''}`} style={style}>
      {pages.slice(0, SHOWN).map((svg, i) => (
        <Page
          key={i}
          svg={svg}
          label={t('print.pageLabel', { page: i + 1, total: pages.length })}
        />
      ))}
    </div>
  );
}

function summary({ prepared, busy }: PreparedState): string {
  if (busy) return t('print.preparing');
  if (!prepared) return '';
  const text = t('print.summary', {
    count: prepared.pages.length,
    columns: prepared.columns,
    rows: prepared.rows,
    width: Math.round(prepared.pageWidth),
    height: Math.round(prepared.pageHeight),
  });
  return prepared.pages.length > SHOWN ? `${text} ${t('print.shown', { count: SHOWN })}` : text;
}

/** Forhåndsvisningen af siderne med antal og størrelse. */
export function PrintPreview({ state }: { readonly state: PreparedState }) {
  return (
    <section className="dmx-preview" aria-label={t('print.preview')} aria-busy={state.busy}>
      <p className="dmx-preview-summary" role="status">
        {summary(state)}
      </p>
      {state.error && (
        <p className="dmx-preview-error" role="alert">
          {state.error}
        </p>
      )}
      {state.prepared && <Pages prepared={state.prepared} />}
    </section>
  );
}
