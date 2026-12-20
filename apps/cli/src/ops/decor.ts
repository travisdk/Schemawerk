// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  addIconsCommand,
  clearIconsCommand,
  clearMarkerCategoryCommand,
  emojiRef,
  isMarkerId,
  lucideRef,
  parseIcon,
  MARKER_CATEGORY_IDS,
  setMarkerCommand,
  type DiagramDocument,
  type MarkerCategory,
} from '@schemawerk/core';
import { typeById, UserError } from '../types';
import { applyCommand, applyEffect, contextOf } from './context';
import { resolveNode } from './resolve';

/** Diagramtyper der kan have ikoner og markører (samme liste som i værterne). */
const DECOR_TYPES = ['mindmap'];

/** Det der sættes eller fjernes på elementerne. */
export type DecorChange =
  | { readonly kind: 'marker'; readonly markerId: string }
  | { readonly kind: 'clearCategory'; readonly category: MarkerCategory }
  | { readonly kind: 'icons'; readonly refs: readonly string[] }
  | { readonly kind: 'clearIcons' };

const LUCIDE_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const TABLER_ID = /^tabler:[a-z0-9]+(-[a-z0-9]+)*$/;

/** En emoji: et piktogram, et flag, en tast-emoji eller en sekvens af dem (ikke bare tekst). */
const EMOJI =
  /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3)(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\uFE0F|\u200D|\u20E3)*$/u;

/** Et ikon fra kommandolinjen eller MCP: et Lucide-navn (fx "rocket"), et Tabler-id ("tabler:cloud") eller en emoji. */
export function iconArg(text: string): string {
  const value = text.trim();
  if (LUCIDE_NAME.test(value)) return lucideRef(value);
  if (TABLER_ID.test(value)) return value;
  if (EMOJI.test(value) && [...value].length <= 16) return emojiRef(value);
  throw new UserError(
    `"${text}" is not a Lucide name (kebab-case, e.g. "rocket"), a tabler:name (e.g. "tabler:cloud") or an emoji.`,
  );
}

/** Et markør-id som "priority:3" eller "status:yes". Ukendte id'er får en besked med gyldige eksempler. */
export function markerArg(text: string): string {
  if (isMarkerId(text)) return text;
  throw new UserError(
    `Unknown marker "${text}". Use category:value, for example priority:1, progress:50, flag:red, face:happy or status:yes. Categories: ${MARKER_CATEGORY_IDS.join(', ')}.`,
  );
}

/** En kategori (fx "priority") til at fjerne markøren fra. */
export function categoryArg(text: string): MarkerCategory {
  const category = MARKER_CATEGORY_IDS.find((c) => c === text);
  if (category) return category;
  throw new UserError(
    `Unknown marker category "${text}". Categories: ${MARKER_CATEGORY_IDS.join(', ')}.`,
  );
}

function commandFor(doc: DiagramDocument, ids: readonly string[], change: DecorChange) {
  switch (change.kind) {
    case 'marker':
      return setMarkerCommand(doc, ids, change.markerId);
    case 'clearCategory':
      return clearMarkerCategoryCommand(doc, ids, change.category);
    case 'icons':
      return addIconsCommand(doc, ids, change.refs);
    case 'clearIcons':
      return clearIconsCommand(doc, ids);
  }
}

/** Typer med ét ikon pr. element (arkitekturoversigten): `icons` erstatter ikonet. */
function setSlotIcon(doc: DiagramDocument, ids: readonly string[], refs: readonly string[]) {
  const type = typeById(doc.diagramType);
  const [ref, ...more] = refs;
  const icon = ref === undefined ? null : parseIcon(ref);
  if (more.length > 0 || (ref !== undefined && (icon === null || icon.kind === 'emoji')))
    throw new UserError(
      `Elements in ${type.id} have one icon each, given as a Lucide or Tabler icon.`,
    );
  let next = doc;
  for (const id of ids) {
    const effect = type.iconSlot?.set(contextOf({ type, doc: next }, id), id, ref ?? null);
    if (effect?.command) next = applyEffect(next, effect, 'Icon');
  }
  return { doc: next, changed: next !== doc };
}

/** Ændrer ikoner eller markører på elementerne (én handling, som kan fortrydes i appen). Uændret når intet ændrer sig. */
export function setDecor(
  doc: DiagramDocument,
  nodeRefs: readonly string[],
  change: DecorChange,
): { readonly doc: DiagramDocument; readonly changed: boolean } {
  const slot =
    typeById(doc.diagramType).iconSlot !== undefined &&
    (change.kind === 'icons' || change.kind === 'clearIcons');
  if (!slot && !DECOR_TYPES.includes(doc.diagramType))
    throw new UserError(`Diagram type "${doc.diagramType}" cannot have icons or markers.`);
  if (nodeRefs.length === 0) throw new UserError('Give at least one element (id or exact text).');
  const ids = nodeRefs.map((ref) => resolveNode(doc, ref));
  if (slot) return setSlotIcon(doc, ids, change.kind === 'icons' ? change.refs : []);
  const command = commandFor(doc, ids, change);
  if (!command) return { doc, changed: false };
  return { doc: applyCommand(doc, command, 'Icons and markers'), changed: true };
}
