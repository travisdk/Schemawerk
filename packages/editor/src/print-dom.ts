// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { PrintRequest } from './platform';
import { registerPrintFonts } from './print-fonts';
import { svgElement } from './print-svg';

/**
 * Udskrift gennem webview'et: siderne lægges i en beholder, der kun ses på papiret, og `@page`
 * sætter papirstørrelsen, så udskriften har præcis samme sideopsætning som PDF'en.
 */

const ROOT_ID = 'dmx-print-root';

export interface MountPrintOptions {
  /**
   * WebKitGTK (Linux-desktop) har to særheder: udskriftsdialogen giver blanke sider med liggende
   * retning, så liggende sider lægges drejet på stående papir, og en side i fuld papirhøjde
   * efterfølges af en blank side, så beholderen gøres en anelse lavere.
   */
  readonly webkitGtk?: boolean;
}

/** Så meget lavere beholderen er end papiret i WebKitGTK; tegningen beholder sin størrelse. */
const SLACK_MM = 1;

function printCss(request: PrintRequest, { webkitGtk }: MountPrintOptions): string {
  const { pageWidth, pageHeight } = request;
  const turned = Boolean(webkitGtk) && pageWidth > pageHeight;
  const width = turned ? pageHeight : pageWidth;
  const height = turned ? pageWidth : pageHeight;
  const boxHeight = webkitGtk ? height - SLACK_MM : height;
  const turn = turned
    ? `transform-origin: 0 0; transform: translateX(${width}mm) rotate(90deg);`
    : '';
  return `
@page { size: ${width}mm ${height}mm; margin: 0; }
#${ROOT_ID} { display: none; }
@media print {
  html, body { margin: 0 !important; padding: 0 !important; height: auto !important; overflow: visible !important; background: none !important; }
  body > :not(#${ROOT_ID}) { display: none !important; }
  #${ROOT_ID} { display: block; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .dmx-print-page { width: ${width}mm; height: ${boxHeight}mm; position: relative; overflow: hidden; break-after: page; break-inside: avoid; }
  .dmx-print-page:last-child { break-after: auto; }
  .dmx-print-page > svg { display: block; position: absolute; top: 0; left: 0; width: ${pageWidth}mm; height: ${pageHeight}mm; ${turn} }
}`;
}

/** Bygger udskriftsbeholderen. Returnerer funktionen der fjerner den igen. */
export async function mountPrint(
  request: PrintRequest,
  options: MountPrintOptions = {},
): Promise<() => void> {
  document.getElementById(ROOT_ID)?.remove();
  await registerPrintFonts(request.fonts);
  const root = document.createElement('div');
  root.id = ROOT_ID;
  const style = document.createElement('style');
  style.textContent = printCss(request, options);
  root.append(style);
  for (const page of request.pages) {
    const sheet = document.createElement('div');
    sheet.className = 'dmx-print-page';
    sheet.append(svgElement(page));
    root.append(sheet);
  }
  // Titlen bliver standardnavnet, hvis der "udskrives" til en fil.
  const previousTitle = document.title;
  document.title = request.title;
  document.body.append(root);
  await document.fonts?.ready;
  return () => {
    if (!root.isConnected) return;
    root.remove();
    document.title = previousTitle;
  };
}

/** Åbner browserens (eller WebView2's) udskriftsdialog med siderne. */
export async function printInBrowser(request: PrintRequest): Promise<void> {
  const unmount = await mountPrint(request);
  // Beholderen skal blive, til udskriften er færdig; på skærmen er den skjult.
  window.addEventListener('afterprint', unmount, { once: true });
  window.print();
}
