// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { PrintFont } from '@schemawerk/core';

const registered = new Map<string, Promise<unknown>>();

/** Gør PDF'ens skrifter tilgængelige for siderne på skærmen og ved udskrift (hver kun én gang). */
export async function registerPrintFonts(fonts: readonly PrintFont[]): Promise<void> {
  if (typeof FontFace === 'undefined') return;
  await Promise.all(
    fonts.map((font) => {
      const key = `${font.family}|${font.weight}|${font.style}`;
      let loading = registered.get(key);
      if (!loading) {
        const face = new FontFace(font.family, new Uint8Array(font.data).buffer, {
          weight: String(font.weight),
          style: font.style,
        });
        document.fonts.add(face);
        loading = face.load();
        registered.set(key, loading);
      }
      return loading;
    }),
  );
}
