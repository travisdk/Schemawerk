// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** Appens version fra package.json (sættes af Vite via define). */
declare const __APP_VERSION__: string;

/** Det af Vites miljø, webappen bruger. */
interface ImportMeta {
  readonly env: { readonly BASE_URL: string; readonly MODE: string };
}
