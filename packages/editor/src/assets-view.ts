// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo } from 'react';
import { base64ToBytes, type DiagramDocument, type ImageAsset } from '@schemawerk/core';
import { useEditor } from './context';

/**
 * Visning af billeder: hvert billede (efter hash) får én object URL, som genbruges af alle noder der viser det.
 * URL'en frigives når billedet ikke længere ligger i dokumentet, så hukommelsen ikke vokser ved redigering.
 */

const urls = new Map<string, string>();

function urlFor(asset: ImageAsset): string {
  const existing = urls.get(asset.hash);
  if (existing) return existing;
  const bytes = base64ToBytes(asset.data) ?? new Uint8Array();
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: asset.mime }));
  urls.set(asset.hash, url);
  return url;
}

/** Frigiver URL'er for billeder der ikke længere findes i dokumentet. Kaldes når dokumentet ændrer sig. */
export function releaseUnusedAssetUrls(doc: DiagramDocument): void {
  const present = new Set(Object.values(doc.assets ?? {}).map((a) => a.hash));
  for (const [hash, url] of urls) {
    if (!present.has(hash)) {
      URL.revokeObjectURL(url);
      urls.delete(hash);
    }
  }
}

/** Antal aktive object URL'er (til tests og ydelsesmålinger). */
export const assetUrlCount = () => urls.size;

/** URL'en til et billede i dokumentet, eller null hvis det ikke findes. */
export function useAssetUrl(assetId: string | undefined): string | null {
  const asset = useEditor((s) => (assetId ? s.doc.assets?.[assetId] : undefined));
  return useMemo(() => (asset ? urlFor(asset) : null), [asset]);
}
