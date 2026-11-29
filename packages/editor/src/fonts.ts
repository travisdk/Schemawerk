// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import '@fontsource-variable/inter';

/**
 * Venter på at editorens skrift (Inter) er indlæst, så tekstmålingen og
 * dermed layoutet passer fra første billede. Giver op efter kort tid, så en
 * manglende skrift aldrig blokerer appen.
 */
export async function loadEditorFonts(timeoutMs = 1500): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const loads = ['400', '600', '700'].map((weight) =>
    document.fonts.load(`${weight} 14px "Inter Variable"`),
  );
  await Promise.race([
    Promise.all(loads).catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}
