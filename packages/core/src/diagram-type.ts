// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Command } from './commands';
import type { DiagramDocument, DiagramEdge, DiagramNode, ElementStyle } from './model';
import type { TextMeasurer } from './text';
import type { ValidationIssue } from './validation';
import type { DiagramOverview } from './overview';
import type { DragAssist, EdgeEnds } from './drag-types';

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
  /** Stablingsorden; lavere tegnes bagved (fx en systemgrænse bag sine use cases). */
  readonly zIndex?: number;
  /**
   * Klik og træk går igennem noden, undtagen på elementer komponenten selv
   * gør klikbare (fx en rammes titel). Bruges til rammer der omslutter andet.
   */
  readonly passThrough?: boolean;
  /** Om der kan trækkes forbindelser til og fra noden (standard: ja, hvis typen kan forbinde). */
  readonly connectable?: boolean;
}

export interface EdgeLayout {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly sourcePoint: Point;
  readonly targetPoint: Point;
  /** Lag i forhold til noderne (fx en ramme der skal dække livslinjer). */
  readonly zIndex?: number;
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
  /** Id på den valgte node eller kant. */
  readonly selection: string | null;
  /** Den synlige del af lærredet i diagramkoordinater, hvis kendt. */
  readonly viewport?: Rect;
  /** Den relationstype brugeren har valgt til nye forbindelser. */
  readonly connectionKind?: string | null;
}

/**
 * Hvad editoren skal gøre som svar på en handling. Kommandoen udføres først;
 * select og edit henviser til noder i det resulterende dokument.
 */
export interface EditorEffect {
  readonly command?: Command;
  readonly select?: string | null;
  /** Yderligere elementer der markeres sammen med `select` (fx alt der lige er indsat). */
  readonly selectAlso?: readonly string[];
  readonly edit?: {
    readonly nodeId: string;
    readonly initialText?: string;
    /** Noden er netop oprettet: afbrydes redigeringen, fjernes den igen. */
    readonly fresh?: boolean;
    /**
     * Hvilket felt der får fokus i en formular, fx `list:activities:1:end` (liste, række, markøren
     * sidst i feltet). Udeladt: diagramtypens standard.
     */
    readonly focus?: string;
  };
}

/** Et kopieret udsnit af et diagram (udklipsholderens indhold mellem diagrammer). */
export interface DiagramFragment {
  readonly diagramType: string;
  readonly nodes: readonly DiagramNode[];
  readonly edges: readonly DiagramEdge[];
  readonly styles?: Readonly<Record<string, ElementStyle>>;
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
  /** Formater med filer ved siden af teksten (fx billeder i en Images-mappe); skrives sammen med teksten. */
  exportFiles?(doc: DiagramDocument): {
    readonly text: string;
    readonly files: readonly { readonly path: string; readonly bytes: Uint8Array }[];
  };
  /** Det formatet ikke kan vise af dokumentet (fx billeder i OPML); vises før eksporten. */
  exportWarnings?(doc: DiagramDocument): readonly string[];
}

/** Et importeret dokument med advarsler om det, der ikke kunne læses (fx ignorerede sætninger). */
export interface ImportResult {
  readonly document: DiagramDocument;
  readonly warnings: readonly string[];
}

export interface TextImport {
  readonly id: string;
  readonly label: string;
  readonly extensions: readonly string[];
  readonly placeholder?: string;
  /**
   * Binær fil (fx en zip): værten læser bytes og kalder `importBytes` i stedet for `import`.
   * Så kan `import` (tekst) bare kaste en fejl.
   */
  readonly binary?: boolean;
  /** Om teksten er i dette format; bruges til automatisk valg af format når der indsættes tekst. */
  detect?(text: string): boolean;
  /** Ark i en binær fil med flere ark; importdialogen lader brugeren vælge (indeks = `sheet`). */
  sheets?(bytes: Uint8Array): readonly string[];
  /** Relative filer teksten refererer til (fx billeder i en FreeMind-fil); værten henter dem før importen. */
  references?(text: string): readonly string[];
  /** Kaster ved tekst der slet ikke kan læses; kan returnere advarsler for det, der blev sprunget over. */
  import(text: string, options?: TextImportOptions): DiagramDocument | ImportResult;
  /** Binære formater: læser filens bytes (og det valgte ark, hvis der er flere). */
  importBytes?(
    bytes: Uint8Array,
    options: { readonly sheet?: number },
  ): DiagramDocument | ImportResult;
}

/** Filer der er hentet til en import, adresseret med den relative sti teksten bruger. */
export interface ImportResources {
  /** Indholdet af filen, eller null hvis den ikke er hentet. */
  resolve(path: string): Uint8Array | null;
}

export interface TextImportOptions {
  readonly resources?: ImportResources;
}

/** Ensretter en importørs svar til dokument + advarsler. */
export function importResult(value: DiagramDocument | ImportResult): ImportResult {
  return 'document' in value ? value : { document: value, warnings: [] };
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
  /**
   * Geometrien for de ikoner der bruges (navn → SVG-indhold i et 24×24-felt). Værten henter den før
   * eksport, så eksporten kan tegne ikonerne som vektorer; ukendte ikoner udelades.
   */
  readonly icons?: ReadonlyMap<string, string>;
}

/** En type forbindelse brugeren kan trække mellem noder (fx en UML-relation). */
export interface ConnectionKind {
  readonly id: string;
  readonly label: string;
  /** Kort forklaring af retningen, fx "fra underklasse til overklasse". */
  readonly hint?: string;
}

/** En handling diagramtypen tilbyder i værktøjslinjen. */
export interface DiagramAction {
  readonly id: string;
  readonly label: string;
  readonly shortcut?: string;
  /** Ikonnavn (fx "plus", "trash"); editoren oversætter det til et ikon. */
  readonly icon?: string;
  /** Handlinger med samme gruppe vises samlet i en menu med gruppens navn. */
  readonly group?: string;
  /** Gruppens navn ud fra den aktuelle markering (fx «Ved Customer»); ellers `group`. */
  readonly groupLabel?: (ctx: EditorContext) => string;
  /**
   * Hvor handlingen også vises i højreklikmenuen: på et element, på den tomme
   * flade eller begge. Udeladt: kun i værktøjslinjen.
   */
  readonly menu?: 'element' | 'canvas' | 'both';
  /** `false`: handlingen vises ikke i værktøjslinjen, kun i højrekliksmenuen. */
  readonly toolbar?: false;
  /** Opretter én node, som fra lærredets menu placeres der, hvor der blev klikket. */
  readonly placeable?: boolean;
  /** En til/fra-handling: om den er slået til (vises med flueben i menuer). */
  checked?(ctx: EditorContext): boolean;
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
  /** Kort beskrivelse til menuen «Ny», fx "Klasser, interfaces og relationer". */
  readonly description?: string;
  /** Ikonnavn til menuer og dokumenttitlen; editoren oversætter det til et ikon. */
  readonly icon?: string;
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
  /**
   * Noder der flytter med, når noden flyttes (fx indholdet af en ramme). Når
   * flere markerede noder flyttes samlet, springes de medførte over, så de
   * ikke flyttes to gange.
   */
  movesAlong?(doc: DiagramDocument, nodeId: string): readonly string[];
  /**
   * Den ramme (node) en node vil lande i, hvis den slippes med øverste venstre
   * hjørne i `position` (bruges til at fremhæve rammen under træk); null = ingen.
   */
  dropContainer?(ctx: EditorContext, nodeId: string, position: Point): string | null;
  /**
   * Brugeren har trukket i en nodes kant for at ændre størrelsen (fx en
   * svømmebane der skal være bredere end indholdet). `bounds` er det ønskede
   * rektangel; typen bestemmer, hvad der faktisk ændres.
   */
  resizeNode?(ctx: EditorContext, nodeId: string, bounds: Rect): EditorEffect | null;
  /** En node er sluppet oven på en anden. */
  dropNode?(ctx: EditorContext, draggedId: string, targetId: string): EditorEffect | null;
  /** En node er sluppet på tomt lærred (ikke på et andet element); går forud for `moveNode`. */
  dropOnCanvas?(ctx: EditorContext, nodeId: string, position: Point): EditorEffect | null;
  /** Tekst indsat fra udklipsholderen, mens der ikke redigeres. */
  pasteText?(ctx: EditorContext, text: string): EditorEffect | null;
  readonly actions?: readonly DiagramAction[];
  /** Handlinger der afhænger af markeringen (fx de kolonner en relation kan pege på); vises sammen med `actions`. */
  actionsFor?(ctx: EditorContext): readonly DiagramAction[];
  /** Korte tips der vises nederst på lærredet, fx "Træk: flyt gren". */
  readonly hints?: readonly string[];
  readonly colorChoices?: readonly ColorChoice[];
  currentColor?(ctx: EditorContext): string | null;
  /** Kan markeringen få en farve? (Billigere end at prøve `setColor` med hver farve.) */
  canSetColor?(ctx: EditorContext): boolean;
  setColor?(ctx: EditorContext, colorId: string | null): EditorEffect | null;
  readonly textExports?: readonly TextExport[];
  readonly textImports?: readonly TextImport[];
  /** Diagrammet kan opdateres efter kildekoden (`CodeImportService.update`). */
  readonly updatableFromCode?: boolean;
  renderSvg?(doc: DiagramDocument, layout: LayoutResult, options: SvgRenderOptions): string;
  /** Forenklet tegning til minikortet; udeladt tegnes kasser og lige linjer. */
  readonly overview?: DiagramOverview;
  /** Navne der kan bruges som typer i diagrammet (fx klasser og enums); formularer hjælper og advarer ud fra dem. */
  typeNamesOf?(doc: DiagramDocument): readonly string[];

  // --- Frit placerede diagrammer (UML m.fl.) ---

  /**
   * Flere elementer kan markeres (Shift/Ctrl-klik, markeringsfirkant, Ctrl+A) og
   * slettes/flyttes samlet. Standard: ja for typer med moveNode.
   */
  readonly multiSelect?: boolean;
  /**
   * Elementerne kan have ikoner og markører (prioritet, fremdrift, flag m.m.). Editoren viser
   * ikonvælgeren, menupunkter og Alt-genveje for dem.
   */
  readonly decor?: boolean;
  /** Kopiér elementerne (og forbindelserne mellem dem) til udklipsholderen. */
  copy?(doc: DiagramDocument, ids: readonly string[]): DiagramFragment | null;
  /** Indsæt et kopieret udsnit, forskudt med `offset`; nye elementer markeres. */
  paste?(ctx: EditorContext, fragment: DiagramFragment, offset: Point): EditorEffect | null;

  /** Om man kan begynde at redigere en node ved bare at skrive (standard: ja). */
  readonly editOnType?: boolean;
  /**
   * Hjælp under træk: gør en trukket position til den endelige (gitter, kanter og midter i
   * andre elementer, rækker der skal ligge på linje) og returnerer de hjælpelinjer, der vises.
   * `alt` slår hjælpen fra, så kun gitteret er tilbage.
   */
  dragAssist?(
    ctx: EditorContext,
    nodeId: string,
    position: Point,
    options: { readonly alt: boolean },
  ): DragAssist;
  /**
   * Enderne af en markeret relation kan trækkes til en anden side af kassen (gemmes i filen).
   * `sideAt` giver den side, et punkt hører til (null hvis typen ikke tillader det), `setSide`
   * gemmer valget (`null` nulstiller til automatisk placering).
   */
  readonly edgeEnds?: EdgeEnds;
  /** En node er trukket til en ny position (øverste venstre hjørne). */
  moveNode?(ctx: EditorContext, nodeId: string, position: Point): EditorEffect | null;
  /**
   * Flytter mange noder på én gang (øverste venstre hjørne pr. id) som én
   * kommando og med så få layoutberegninger som muligt. Uden den bruger
   * editoren `moveNode` for hvert element (se `moveElements` i bulk.ts).
   */
  moveElements?(ctx: EditorContext, moves: ReadonlyMap<string, Point>): EditorEffect | null;
  /**
   * Sletter mange elementer (noder og kanter) som én kommando. Uden den
   * bruger editoren typens Delete-tast for hvert element.
   */
  deleteElements?(ctx: EditorContext, ids: readonly string[]): EditorEffect | null;
  /** Valg af linjeføring for forbindelser, fx lige eller med rette vinkler. */
  readonly lineStyles?: readonly { readonly id: string; readonly label: string }[];
  /**
   * Vises diagrammet med lige linjer alene på grund af grænsen (AUTO_ORTHOGONAL_LIMIT), dvs. uden
   * at brugeren har valgt det? Editoren tilbyder så at skifte.
   */
  usesLineFallback?(doc: DiagramDocument): boolean;
  /** Den valgte forbindelses linjeføring; uden valgt forbindelse diagrammets standard. */
  currentLineStyle?(ctx: EditorContext): string | null;
  /**
   * Sætter linjeføringen: for den valgte forbindelse, eller (uden valgt
   * forbindelse) som diagrammets standard.
   */
  setLineStyle?(ctx: EditorContext, styleId: string): EditorEffect | null;
  /** Typer af forbindelser brugeren kan trække mellem noder. */
  readonly connectionKinds?: readonly ConnectionKind[];
  /** Brugeren har trukket en forbindelse fra en node til en anden. */
  connect?(
    ctx: EditorContext,
    sourceId: string,
    targetId: string,
    kindId: string,
  ): EditorEffect | null;
  /**
   * Nodetyper der kan oprettes, når en ny forbindelse fra `sourceId` slippes på tom plads. Editoren
   * opretter den valgte ved slippunktet og kalder `connect`; valg der ikke kan forbindes vises ikke.
   */
  dropChoices?(ctx: EditorContext, sourceId: string): readonly DiagramAction[];
  /** Forbindelsen til en node der netop er oprettet fra et `dropChoices`-valg; udeladt bruges `connect`. */
  connectNew?(
    ctx: EditorContext,
    sourceId: string,
    targetId: string,
    kindId: string,
  ): EditorEffect | null;
  /** Den valgte kants relationstype, hvis en kant er valgt. */
  selectedConnectionKind?(ctx: EditorContext): string | null;
  /** Skift relationstype for den valgte kant. */
  setConnectionKind?(ctx: EditorContext, kindId: string): EditorEffect | null;
  /** Dobbeltklik på et tomt sted i lærredet. */
  createAt?(ctx: EditorContext, point: Point): EditorEffect | null;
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
