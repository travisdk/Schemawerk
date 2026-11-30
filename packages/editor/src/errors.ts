// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** Fejltekst; platforme (fx Tauri) afviser også med en ren tekst i stedet for en Error. */
export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
