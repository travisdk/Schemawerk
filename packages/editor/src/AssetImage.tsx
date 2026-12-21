// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useAssetUrl } from './assets-view';

/** Et billede fra dokumentet; URL'en hentes fra dokumentets assets. */
export function AssetImage({
  id,
  ...size
}: {
  id: string;
  width: number;
  height: number;
  className?: string;
}) {
  const url = useAssetUrl(id);
  if (!url) return null;
  return <img {...size} src={url} alt="" draggable={false} />;
}
