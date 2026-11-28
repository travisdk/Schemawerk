import type { Command } from './commands';
import type { DiagramDocument } from './model';
import type { TextMeasurer } from './text';
import type { ValidationIssue } from './validation';

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Position og størrelse (øverste venstre hjørne) for en synlig node. */
export interface NodeLayout extends Rect {
  readonly id: string;
  /** Diagramtype-specifik præsentationsdata til nodekomponenten og eksport. */
  readonly data: Readonly<Record<string, unknown>>;
}

export interface EdgeLayout {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly sourcePoint: Point;
  readonly targetPoint: Point;
  readonly data: Readonly<Record<string, unknown>>;
}

/** Resultatet af en layout-beregning. Skjulte elementer er udeladt. */
export interface LayoutResult {
  readonly nodes: ReadonlyMap<string, NodeLayout>;
  readonly edges: ReadonlyMap<string, EdgeLayout>;
  readonly bounds: Rect;
}

export interface LayoutOptions {
  readonly measureText?: TextMeasurer;
}

/** Den tilstand en diagramtype får at arbejde med, når brugeren gør noget. */
export interface EditorContext {
  readonly doc: DiagramDocument;
  readonly layout: LayoutResult;
  readonly selection: string | null;
}

/**
 * Hvad editoren skal gøre som svar på en handling. Kommandoen udføres først;
 * select og edit henviser til noder i det resulterende dokument.
 */
export interface EditorEffect {
  readonly command?: Command;
  readonly select?: string | null;
  readonly edit?: {
    readonly nodeId: string;
    readonly initialText?: string;
    /** Noden er netop oprettet: afbrydes redigeringen, fjernes den igen. */
    readonly fresh?: boolean;
  };
}

export interface KeyInput {
  readonly key: string;
  readonly shift: boolean;
  /** Ctrl på Windows/Linux, Cmd på macOS. */
  readonly mod: boolean;
  readonly alt: boolean;
}

export interface KeyBinding {
  readonly key: string;
  readonly shift?: boolean;
  readonly mod?: boolean;
  readonly alt?: boolean;
  readonly description: string;
  run(ctx: EditorContext): EditorEffect | null;
}

export interface TextExport {
  readonly id: string;
  readonly label: string;
  readonly extension: string;
  readonly mimeType: string;
  export(doc: DiagramDocument): string;
}

export interface TextImport {
  readonly id: string;
  readonly label: string;
  readonly extensions: readonly string[];
  readonly placeholder?: string;
  import(text: string): DiagramDocument;
}

export interface ColorChoice {
  readonly id: string;
  readonly label: string;
  readonly light: string;
  readonly dark: string;
}

export type ThemeName = 'light' | 'dark';

export interface SvgRenderOptions {
  readonly theme: ThemeName;
  readonly padding?: number;
}

/** En handling diagramtypen tilbyder i værktøjslinjen. */
export interface DiagramAction {
  readonly id: string;
  readonly label: string;
  readonly shortcut?: string;
  isEnabled(ctx: EditorContext): boolean;
  run(ctx: EditorContext): EditorEffect | null;
}

/**
 * Kontrakten mellem editoren og en diagramtype. Editoren taler kun med
 * diagramtyper gennem dette interface, så nye typer kan tilføjes uden at
 * ændre kernen eller editoren.
 *
 * TNodeComponent og TEdgeComponent er platformens komponenttyper (React i
 * editoren); kernen kender ikke til React.
 */
export interface DiagramType<TNodeComponent = unknown, TEdgeComponent = unknown> {
  readonly id: string;
  readonly displayName: string;
  createEmptyDocument(options?: { id?: string; title?: string; now?: string }): DiagramDocument;
  layout(doc: DiagramDocument, options?: LayoutOptions): LayoutResult;
  /** Typespecifik validering ud over kernens strukturelle kontrol. */
  validate(doc: DiagramDocument): ValidationIssue[];
  /** Komponent pr. nodetype (node.type). */
  readonly nodeComponents: Readonly<Record<string, TNodeComponent>>;
  /** Valgfri komponent pr. kanttype (edge.type); ellers tegner editoren en standardkurve. */
  readonly edgeComponents?: Readonly<Record<string, TEdgeComponent>>;
  readonly keyboard: readonly KeyBinding[];
  /** Laver kommandoen der sætter en nodes tekst (eller null hvis intet ændres). */
  editText(ctx: EditorContext, nodeId: string, text: string): Command | null;
  canEditText?(doc: DiagramDocument, nodeId: string): boolean;
  /** Markering efter undo/redo eller indlæsning, hvis den nuværende ikke findes. */
  defaultSelection(doc: DiagramDocument): string | null;
  canDrag?(doc: DiagramDocument, nodeId: string): boolean;
  /** En node er sluppet oven på en anden. */
  dropNode?(ctx: EditorContext, draggedId: string, targetId: string): EditorEffect | null;
  /** Tekst indsat fra udklipsholderen, mens der ikke redigeres. */
  pasteText?(ctx: EditorContext, text: string): EditorEffect | null;
  readonly actions?: readonly DiagramAction[];
  readonly colorChoices?: readonly ColorChoice[];
  currentColor?(ctx: EditorContext): string | null;
  setColor?(ctx: EditorContext, colorId: string | null): EditorEffect | null;
  readonly textExports?: readonly TextExport[];
  readonly textImports?: readonly TextImport[];
  renderSvg?(doc: DiagramDocument, layout: LayoutResult, options: SvgRenderOptions): string;
}

export function matchesKey(binding: KeyBinding, input: KeyInput): boolean {
  return (
    binding.key.toLowerCase() === input.key.toLowerCase() &&
    (binding.shift ?? false) === input.shift &&
    (binding.mod ?? false) === input.mod &&
    (binding.alt ?? false) === input.alt
  );
}

export function handleKey(
  type: DiagramType<unknown, unknown>,
  ctx: EditorContext,
  input: KeyInput,
): EditorEffect | null {
  for (const binding of type.keyboard) {
    if (matchesKey(binding, input)) return binding.run(ctx);
  }
  return null;
}

/** Applicerer en effekt rent på dokumentet (uden historik). Nyttigt i tests. */
export function applyEffect(
  ctx: EditorContext,
  effect: EditorEffect | null,
): { doc: DiagramDocument; selection: string | null } {
  if (!effect) return { doc: ctx.doc, selection: ctx.selection };
  const doc = effect.command ? effect.command.apply(ctx.doc).doc : ctx.doc;
  const selection = effect.select !== undefined ? effect.select : ctx.selection;
  return { doc, selection: effect.edit ? effect.edit.nodeId : selection };
}
