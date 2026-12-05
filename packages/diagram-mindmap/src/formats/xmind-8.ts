// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from '../messages';
import type { SkipCounter } from './skipped';
import { pickImage, type ImportCtx, type ImageRef } from './images-import';
import {
  attr,
  childrenNamed,
  findNamed,
  htmlParagraphs,
  plainTextOf,
  textOf,
  type XmlNode,
} from './xml-safe';
import type { RawTopic } from './topics';
import { markersFrom, type Sheet } from './xmind-shared';

/** XMind 8: arkene og emnerne i `content.xml`. */
/** Billedreferencer i et XMind 8-emne: xhtml:img (med præfiks) eller img, uden for børnene. */
function xmlImageRefs(el: XmlNode): ImageRef[] {
  const own = { ...el, children: undefined };
  return [...findNamed(own, 'xhtml:img'), ...findNamed(own, 'img')]
    .map((img) => ({ src: attr(img, 'src') ?? '' }))
    .filter((r) => r.src !== '');
}

/** Noten i XMind 8: `<plain>` (ren tekst) foretrækkes; `<html>` bruges når der ikke er ren tekst. */
function xmlNote(el: XmlNode, skipped: SkipCounter): string | null {
  const [notes] = childrenNamed(el, 'notes');
  const [plain] = childrenNamed(notes, 'plain');
  const text = textOf(plain);
  if (text.trim() !== '') return text;
  const [html] = childrenNamed(notes, 'html');
  const htmlText = html ? htmlParagraphs(html) : '';
  if (htmlText.trim() !== '') return htmlText;
  if (html) skipped.add('note');
  return null;
}

/** Flydende emner i XMind 8 hænges under rodnoden (se zenFloating); dybere ned springes de over. */
function xmlFloating(topics: XmlNode[], depth: number, ctx: ImportCtx): RawTopic[] {
  const floating = topics
    .filter((x) => attr(x, 'type') === 'detached')
    .flatMap((x) => childrenNamed(x, 'topic'));
  if (floating.length === 0) return [];
  if (depth > 0) {
    for (const _ of floating) ctx.skipped.add('floating');
    return [];
  }
  ctx.problems.push(t('import.floatingAttached', { count: floating.length }));
  return floating.map((c) => xmlTopic(c, 1, ctx));
}

function xmlTopic(el: XmlNode, depth: number, ctx: ImportCtx): RawTopic {
  const { skipped } = ctx;
  const note = xmlNote(el, skipped);
  for (const _ of childrenNamed(el, 'labels')) skipped.add('other');
  if (attr(el, 'href')) skipped.add('link');
  const image = pickImage(xmlImageRefs(el), ctx);
  const markerIds = childrenNamed(el, 'marker-refs')
    .flatMap((refs) => childrenNamed(refs, 'marker-ref'))
    .map((ref) => attr(ref, 'marker-id') ?? '');
  const markers = markersFrom(markerIds, skipped);
  const children = childrenNamed(el, 'children');
  const topics = children.flatMap((c) => childrenNamed(c, 'topics'));
  const attached = topics.filter(
    (x) => attr(x, 'type') !== 'detached' && attr(x, 'type') !== 'summary',
  );
  for (const x of topics.filter((x) => attr(x, 'type') === 'summary'))
    for (const _ of childrenNamed(x, 'topic')) skipped.add('summary');
  return {
    text:
      childrenNamed(el, 'title')
        .map((x) => plainTextOf(x))
        .join(' ') || (typeof el['#text'] === 'string' ? el['#text'] : ''),
    collapsed: attr(el, 'branch') === 'folded',
    color: null,
    image,
    note,
    markers,
    children: [
      ...attached.flatMap((x) => childrenNamed(x, 'topic')).map((c) => xmlTopic(c, depth + 1, ctx)),
      ...xmlFloating(topics, depth, ctx),
    ],
  };
}

export function xmlSheets(xml: Record<string, unknown>): Sheet[] {
  const content = xml['xmap-content'] as XmlNode | undefined;
  const sheets = childrenNamed(content, 'sheet');
  if (sheets.length === 0)
    throw new Error(t('error.unreadable', { format: 'XMind', message: t('error.notMap') }));
  return sheets.map((sheet, i) => {
    const titleEl = childrenNamed(sheet, 'title')[0];
    const root = childrenNamed(sheet, 'topic')[0] ?? {};
    return {
      title: (titleEl ? plainTextOf(titleEl) : '') || t('import.sheet', { n: i + 1 }),
      build: (ctx) => xmlTopic(root, 0, ctx),
      skipSheetLevel: (skipped) => {
        for (const rel of childrenNamed(sheet, 'relationships'))
          skipped.add('relation', childrenNamed(rel, 'relationship').length);
        for (const bnd of childrenNamed(sheet, 'boundaries'))
          skipped.add('boundary', childrenNamed(bnd, 'boundary').length);
      },
    };
  });
}
