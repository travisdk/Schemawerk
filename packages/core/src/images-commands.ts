// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { composite, setNodeData, type Command } from './commands';
import type { DocumentAssets, ImageAsset } from './images';
import type { DiagramDocument } from './model';

/**
 * Kommandoer for billeder, så tilføj, udskift, skalér og fjern kan fortrydes. Et billede ligger i
 * dokumentets assets, og noden peger på det med `image` (id) og `imageWidth` (bredden i diagrammet).
 */

/** Sætter hele assets-sektionen (inverse sætter den tilbage). */
function setAssets(next: DocumentAssets | undefined, label: string): Command {
  return {
    label,
    apply(doc: DiagramDocument) {
      const previous = doc.assets;
      const { assets: _old, ...rest } = doc;
      const updated: DiagramDocument =
        next && Object.keys(next).length > 0 ? { ...rest, assets: next } : rest;
      return { doc: updated, inverse: setAssets(previous, label) };
    },
  };
}

/** Lægger et billede i dokumentet (hvis det ikke allerede ligger der). */
export function addImageCommand(
  doc: DiagramDocument,
  id: string,
  asset: ImageAsset,
  label = 'Indsæt billede',
): Command {
  if (doc.assets?.[id]) return setAssets(doc.assets, label);
  return setAssets({ ...(doc.assets ?? {}), [id]: asset }, label);
}

/** Sætter nodens billede (id) og bredde; `null` fjerner billedet. Billedet selv bliver i dokumentet til gem. */
export function setNodeImageCommand(
  nodeId: string,
  assetId: string | null,
  width?: number,
  label = 'Billede',
): Command {
  if (assetId === null) {
    return composite(label, [
      setNodeData(nodeId, 'image', undefined, label),
      setNodeData(nodeId, 'imageWidth', undefined, label),
    ]);
  }
  return composite(label, [
    setNodeData(nodeId, 'image', assetId, label),
    setNodeData(nodeId, 'imageWidth', width, label),
  ]);
}
