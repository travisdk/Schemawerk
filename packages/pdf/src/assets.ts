// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * De filer pakken skal have fra værten: skrifterne (Noto, SIL Open Font License) og webp-afkoderen.
 * `specifier` er stien i npm-pakken, så apps og CLI kan tage dem med i deres build.
 */
export const ASSETS = {
  regular: '@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf',
  semibold: '@expo-google-fonts/noto-sans/600SemiBold/NotoSans_600SemiBold.ttf',
  bold: '@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf',
  italic: '@expo-google-fonts/noto-sans/400Regular_Italic/NotoSans_400Regular_Italic.ttf',
  semibolditalic: '@expo-google-fonts/noto-sans/600SemiBold_Italic/NotoSans_600SemiBold_Italic.ttf',
  math: '@expo-google-fonts/noto-sans-math/400Regular/NotoSansMath_400Regular.ttf',
  symbols: '@expo-google-fonts/noto-sans-symbols-2/400Regular/NotoSansSymbols2_400Regular.ttf',
  emoji: '@expo-google-fonts/noto-emoji/400Regular/NotoEmoji_400Regular.ttf',
  webp: '@jsquash/webp/codec/dec/webp_dec.wasm',
} as const;

export type AssetId = keyof typeof ASSETS;

export type AssetLoader = (id: AssetId) => Promise<Uint8Array>;
