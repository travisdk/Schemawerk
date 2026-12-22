// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  patchNodes,
  setEdgeData,
  setStyle,
  type Command,
  type DataPatch,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type JsonObject,
} from '@schemawerk/core';
import { DOCUMENT_KEY, RECENT_COLORS } from './constants';
import { t } from './messages';
import { isPoint, paintOf } from './model';

/** Det et element kan se ud som; samme nøgler gemmes i `data` på figurer, ikoner og linjer. */
export const APPEARANCE_KEYS = [
  'fill',
  'stroke',
  'strokeWidth',
  'dash',
  'fontSize',
  'bold',
  'italic',
  'align',
  'valign',
  'opacity',
] as const;

export type AppearanceKey = (typeof APPEARANCE_KEYS)[number];
export type Appearance = Readonly<Partial<Record<AppearanceKey, string | number | boolean>>>;

/** Hvilke egenskaber der giver mening for en nodes slags: et ikon har ingen tekst og ingen fyldfarve. */
const NODE_KEYS: Readonly<Record<string, readonly AppearanceKey[]>> = {
  'freeform.shape': APPEARANCE_KEYS,
  'freeform.icon': ['stroke', 'strokeWidth', 'opacity'],
};
const LINE_KEYS: readonly AppearanceKey[] = [
  'stroke',
  'strokeWidth',
  'dash',
  'fontSize',
  'bold',
  'italic',
  'opacity',
];

const keysFor = (item: DiagramNode | DiagramEdge): readonly AppearanceKey[] =>
  'source' in item ? LINE_KEYS : (NODE_KEYS[item.type] ?? []);

/** Elementets egne egenskaber (kun dem, det har sat). */
export function appearanceOf(item: DiagramNode | DiagramEdge): Appearance {
  const out: Record<string, string | number | boolean> = {};
  for (const key of keysFor(item)) {
    const value = (item.data as JsonObject)[key];
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
      out[key] = value;
  }
  return out;
}

const COLOR_KEYS: readonly AppearanceKey[] = ['fill', 'stroke'];

/** Kun gyldige værdier: farver som palet-id eller hex, resten som de er. */
function cleaned(patch: Appearance): Appearance {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (COLOR_KEYS.includes(key as AppearanceKey)) {
      const paint = paintOf(value);
      if (paint) out[key] = paint;
    } else out[key] = value;
  }
  return out;
}

/** De frie farver i et udseende (palet-id'er tæller ikke med). */
const freeColors = (patch: Appearance): string[] =>
  COLOR_KEYS.flatMap((k) => {
    const value = patch[k];
    return typeof value === 'string' && value.startsWith('#') ? [value] : [];
  });

/** De senest brugte frie farver, nyeste først. */
export function recentColors(doc: DiagramDocument): readonly string[] {
  const list = doc.styles[DOCUMENT_KEY]?.recent;
  return Array.isArray(list) ? list.filter((c): c is string => typeof c === 'string') : [];
}

function rememberColors(doc: DiagramDocument, colors: readonly string[]): Command | null {
  if (colors.length === 0) return null;
  const next = [...new Set([...colors, ...recentColors(doc)])].slice(0, RECENT_COLORS);
  const current = doc.styles[DOCUMENT_KEY] ?? {};
  return setStyle(DOCUMENT_KEY, { ...current, recent: next }, t('command.appearance'));
}

/** Sætter egenskaber på alle de givne elementer, så langt de giver mening for hver slags; ét undo-trin. */
export function setAppearance(
  doc: DiagramDocument,
  ids: readonly string[],
  patch: Appearance,
  label = t('command.appearance'),
): Command | null {
  const wanted = cleaned(patch);
  const nodePatches = new Map<string, DataPatch>();
  const edgeCommands: Command[] = [];
  for (const id of ids) {
    const node = doc.nodes.find((n) => n.id === id);
    const edge = node ? undefined : doc.edges.find((e) => e.id === id);
    const item = node ?? edge;
    if (!item || (node && isPoint(node))) continue;
    const allowed = keysFor(item);
    const changes = Object.entries(wanted).filter(
      ([key, value]) => allowed.includes(key as AppearanceKey) && item.data[key] !== value,
    );
    if (changes.length === 0) continue;
    if (node) nodePatches.set(id, Object.fromEntries(changes));
    else for (const [key, value] of changes) edgeCommands.push(setEdgeData(id, key, value, label));
  }
  const commands: Command[] = [];
  if (nodePatches.size > 0) commands.push(patchNodes(nodePatches, label));
  commands.push(...edgeCommands);
  if (commands.length === 0) return null;
  const remembered = rememberColors(doc, freeColors(wanted));
  return composite(label, remembered ? [...commands, remembered] : commands);
}

/** Fjerner alle egne egenskaber, så elementerne ser standard ud igen. */
export function clearAppearance(doc: DiagramDocument, ids: readonly string[]): Command | null {
  const reset = Object.fromEntries(APPEARANCE_KEYS.map((k) => [k, undefined]));
  return appearanceReset(doc, ids, reset);
}

/** Fjerner én egenskab (fx fyldfarven) fra de givne elementer, så de følger standarden igen. */
export function clearAppearanceKey(
  doc: DiagramDocument,
  ids: readonly string[],
  key: AppearanceKey,
): Command | null {
  const nodes = new Map<string, DataPatch>();
  const edges: Command[] = [];
  for (const id of ids) {
    const node = doc.nodes.find((n) => n.id === id);
    const edge = node ? undefined : doc.edges.find((e) => e.id === id);
    if (node && key in node.data) nodes.set(id, { [key]: undefined });
    else if (edge && key in edge.data)
      edges.push(setEdgeData(id, key, undefined, t('command.appearance')));
  }
  const commands = [...(nodes.size ? [patchNodes(nodes, t('command.appearance'))] : []), ...edges];
  return commands.length ? composite(t('command.appearance'), commands) : null;
}

function appearanceReset(
  doc: DiagramDocument,
  ids: readonly string[],
  reset: Readonly<Record<string, undefined>>,
): Command | null {
  const nodes = new Map<string, DataPatch>();
  const edges: Command[] = [];
  for (const id of ids) {
    const item = doc.nodes.find((n) => n.id === id) ?? doc.edges.find((e) => e.id === id);
    if (!item || Object.keys(appearanceOf(item)).length === 0) continue;
    if ('source' in item)
      for (const key of keysFor(item)) edges.push(setEdgeData(id, key, undefined));
    else nodes.set(id, reset);
  }
  const commands = [...(nodes.size ? [patchNodes(nodes, t('command.appearance'))] : []), ...edges];
  return commands.length ? composite(t('command.appearance'), commands) : null;
}

/** «Kopiér udseende»: det udseende, der er gemt til «Indsæt udseende» (på tværs af diagrammer). */
let copied: Appearance | null = null;

export const copyAppearance = (item: DiagramNode | DiagramEdge): void => {
  copied = appearanceOf(item);
};
export const copiedAppearance = (): Appearance | null => copied;
export const forgetCopiedAppearance = (): void => {
  copied = null;
};

export function pasteAppearance(doc: DiagramDocument, ids: readonly string[]): Command | null {
  return copied ? setAppearance(doc, ids, copied, t('command.pasteAppearance')) : null;
}
