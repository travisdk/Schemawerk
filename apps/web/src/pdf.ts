// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { PdfService } from '@schemawerk/core';
import { ASSETS, createPdfService, type AssetId } from '@schemawerk/pdf';
import emoji from '@expo-google-fonts/noto-emoji/400Regular/NotoEmoji_400Regular.ttf?url';
import math from '@expo-google-fonts/noto-sans-math/400Regular/NotoSansMath_400Regular.ttf?url';
import symbols from '@expo-google-fonts/noto-sans-symbols-2/400Regular/NotoSansSymbols2_400Regular.ttf?url';
import bold from '@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf?url';
import italic from '@expo-google-fonts/noto-sans/400Regular_Italic/NotoSans_400Regular_Italic.ttf?url';
import regular from '@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf?url';
import semibold from '@expo-google-fonts/noto-sans/600SemiBold/NotoSans_600SemiBold.ttf?url';
import semibolditalic from '@expo-google-fonts/noto-sans/600SemiBold_Italic/NotoSans_600SemiBold_Italic.ttf?url';
import webp from '@jsquash/webp/codec/dec/webp_dec.wasm?url';

/** Skrifterne og webp-afkoderen er med i buildet; der hentes intet udefra. */
const URLS: Record<AssetId, string> = {
  regular,
  semibold,
  bold,
  italic,
  semibolditalic,
  math,
  symbols,
  emoji,
  webp,
};

let service: PdfService | null = null;

export function loadPdfService(): Promise<PdfService> {
  service ??= createPdfService(async (id) => {
    const response = await fetch(URLS[id]);
    if (!response.ok) throw new Error(`Cannot load ${ASSETS[id]} (${response.status})`);
    return new Uint8Array(await response.arrayBuffer());
  });
  return Promise.resolve(service);
}
