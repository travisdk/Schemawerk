// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * Venter på at skrifterne er klar, så tekstmålingen og dermed layoutet passer
 * fra første billede. Editoren bruger platformens egen skrift, så det går
 * normalt med det samme; giver op efter kort tid, så intet blokerer appen.
 */
export async function loadEditorFonts(timeoutMs = 1500): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  await Promise.race([
    document.fonts.ready.catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}
