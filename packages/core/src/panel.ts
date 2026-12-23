// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Beskrivelsen af sidepanelet: en diagramtype siger, hvad paletten indeholder, og hvilke egenskaber det
// markerede har. Editoren tegner panelet ud fra den. Alt er uden React og DOM.
import { composite, insertEdge, removeEdge, type Command } from './commands';
import type { ColorChoice, EditorContext, EditorEffect, Point } from './diagram-type';
import type { DiagramDocument } from './model';

/** Det lille billede på et palet-punkt: figurens dele, et tegn eller et ikon. */
export type PalettePreview =
  | {
      readonly kind: 'shape';
      readonly width: number;
      readonly height: number;
      readonly parts: readonly { readonly d: string; readonly fill: boolean }[];
    }
  | { readonly kind: 'glyph'; readonly text: string }
  | { readonly kind: 'icon'; readonly icon: string };

export interface PaletteItem {
  readonly id: string;
  readonly label: string;
  readonly preview: PalettePreview;
  /** Opretter elementet med midten i `at`; uden punkt (klik og tastatur) midt i udsnittet. */
  add(ctx: EditorContext, at?: Point): EditorEffect | null;
  /** Hvorfor elementet ikke må tilføjes nu; udeladt, når det må. */
  disabledReason?(ctx: EditorContext): string | undefined;
}

interface ValueField<K extends string, V> {
  readonly kind: K;
  /** Felter med samme id og slags på flere elementer er fælles for dem. */
  readonly id: string;
  readonly label: string;
  /** Undefined når de markerede elementer har forskellige værdier. */
  readonly value: V | undefined;
  /** Kommandoen der skriver værdien; null når intet ændrer sig. */
  write(doc: DiagramDocument, value: V): Command | null;
}

export interface FieldOption {
  readonly value: string;
  readonly label: string;
}

/** En fri farve ved siden af farvesættet: kontrol af indtastningen og de senest brugte. */
export interface CustomColor {
  clean(text: string): string | null;
  readonly recent: readonly string[];
}

export interface ToggleItem {
  readonly id: string;
  readonly label: string;
  readonly glyph: string;
  /** Udeladt for en knap, der udfører noget, i stedet for at slå til og fra. */
  readonly pressed?: boolean;
  write(doc: DiagramDocument): Command | null;
}

export interface LinkItem {
  readonly id: string;
  readonly text: string;
  readonly link: string;
  readonly effect: EditorEffect;
}

export type PanelField =
  | ValueField<'text' | 'multiline', string>
  | (ValueField<'select', string> & { readonly options: readonly FieldOption[] })
  | ValueField<'checkbox', boolean>
  | (ValueField<'number' | 'range', number> & {
      readonly min: number;
      readonly max: number;
      readonly step?: number;
    })
  /** Null er «automatisk» (ingen egen farve). */
  | (ValueField<'color', string | null> & {
      readonly choices: readonly ColorChoice[];
      readonly custom?: CustomColor;
    })
  | ValueField<'icon', string | null>
  | {
      readonly kind: 'toggles';
      readonly id: string;
      readonly label: string;
      readonly items: readonly ToggleItem[];
    }
  | { readonly kind: 'heading' | 'hint'; readonly id: string; readonly text: string }
  | {
      readonly kind: 'links';
      readonly id: string;
      readonly text: string;
      readonly items: readonly LinkItem[];
    };

export interface SidePanelSpec {
  /** Overskrift over paletten; ellers editorens «Tilføj». */
  readonly paletteTitle?: string;
  /** Overskrift over egenskaberne; ellers editorens «Egenskaber». */
  readonly propertiesTitle?: string;
  /** Vis navnet under hvert lille billede på paletten (ellers kun som tooltip). */
  readonly showLabels?: boolean;
  /** Ekstra klasse på paletten. */
  readonly paletteClassName?: string;
  /** Tip under paletten, når diagrammet er tomt. */
  readonly emptyCanvasHint?: string;
  /** Teksten når intet er markeret; ellers editorens. Med en egen tekst vises der ingen overskrift. */
  readonly nothingSelected?: string;
  readonly palette: readonly PaletteItem[];
  /** Felterne for de markerede elementer og relationer (mindst ét). */
  properties(ctx: EditorContext, ids: readonly string[]): readonly PanelField[];
}

/** En diagramtype med sidepanel. */
export interface WithSidePanel {
  readonly sidePanel?: SidePanelSpec;
}

type Editable = Extract<PanelField, { value: unknown }>;

const isEditable = (field: PanelField): field is Editable => 'value' in field;

/** Skriver samme værdi på alle, hver kommando ud fra dokumentet efter den forrige; ét fortryd-trin. */
function writeAll(fields: readonly Editable[]) {
  return (doc: DiagramDocument, value: never): Command | null => {
    const commands: Command[] = [];
    let current = doc;
    for (const field of fields) {
      const command = field.write(current, value);
      if (!command) continue;
      commands.push(command);
      current = command.apply(current).doc;
    }
    const [first] = commands;
    if (!first) return null;
    return commands.length === 1 ? first : composite(first.label, commands);
  };
}

/** Kun de felter alle har (samme id og slags). Ens værdier vises; forskellige giver et tomt felt. */
export function commonFields(perElement: readonly (readonly PanelField[])[]): PanelField[] {
  const [first = [], ...rest] = perElement;
  if (rest.length === 0) return [...first];
  return first.filter(isEditable).flatMap((field) => {
    const others = rest.map((fields) =>
      fields.filter(isEditable).find((f) => f.id === field.id && f.kind === field.kind),
    );
    const all = [field, ...others.filter((f): f is Editable => f !== undefined)];
    if (all.length !== perElement.length) return [];
    const value = all.every((f) => f.value === field.value) ? field.value : undefined;
    return [{ ...field, value, write: writeAll(all) } as Editable];
  });
}

/** `properties` for typer, der beskriver felterne element for element. */
export const commonProperties =
  (fieldsOf: (ctx: EditorContext, id: string) => readonly PanelField[]) =>
  (ctx: EditorContext, ids: readonly string[]): PanelField[] =>
    commonFields(ids.map((id) => fieldsOf(ctx, id)));

/** Bytter en forbindelses ender; id og plads i dokumentet bevares. */
export function reverseEdge(doc: DiagramDocument, id: string, label: string): Command | null {
  const index = doc.edges.findIndex((e) => e.id === id);
  const edge = doc.edges[index];
  if (!edge) return null;
  const turned = { ...edge, source: edge.target, target: edge.source };
  return composite(label, [removeEdge(id), insertEdge(turned, index)]);
}
