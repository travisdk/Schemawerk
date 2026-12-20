// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from '@schemawerk/core';
import { t } from '../messages';
import { iconsPerNode, markerNameIn, type IconFormat } from './icon-table';
import { specOf, type TopicSpec } from './spec';

/**
 * Advarsel om ikoner der ikke kan skrives i et format: markører uden navn i formatet, og Lucide- og Tabler-ikoner
 * (eller emojis, hvis formatet ikke kan vise dem). Tom liste når intet mistes.
 */
export function iconsLeftOutWarning(
  doc: DiagramDocument,
  format: IconFormat,
  label: string,
  emojiOk: boolean,
): string[] {
  const count = countLost(specOf(doc).root, format, emojiOk);
  return count > 0
    ? [t('export.leftOut', { items: t('export.itemsIcons', { count }), format: label })]
    : [];
}

/** Det der ikke kommer med på et element: markører uden navn, over grænsen, og ikoner formatet ikke har. */
function countLost(topic: TopicSpec, format: IconFormat, emojiOk: boolean): number {
  const named = (topic.markers ?? []).filter((m) => markerNameIn(format, m) !== null).length;
  const unnamed = (topic.markers ?? []).length - named;
  const kept = Math.min(named, iconsPerNode(format));
  const icons = (topic.icons ?? []).filter((ref) => !(emojiOk && ref.startsWith('emoji:'))).length;
  const own = unnamed + (named - kept) + icons;
  return own + topic.children.reduce((n, c) => n + countLost(c, format, emojiOk), 0);
}
