// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  DiagramDocument,
  EditorContext,
  EditorEffect,
  History,
  LayoutResult,
  Point,
  Rect,
  TextMeasurer,
  DragGuide,
} from '@schemawerk/core';
import type { FileRef } from './platform';
import type { EditorDiagramType, EditorRegistry } from './types';
import type { StoreApi } from 'zustand/vanilla';

/**
 * Typerne for editorens store. Den består af to dele: dokumentdelen (dokument, historik,
 * fil; ændringer går gennem kommandoer) og UI-delen (markering, redigering, beskeder,
 * lærredets udsnit og den valgte relationstype). Én zustand-store, så komponenter
 * abonnerer med en selector.
 */

export interface EditingState {
  readonly nodeId: string;
  readonly initialText?: string;
  readonly fresh: boolean;
  readonly focus?: string;
}

export interface Notice {
  readonly id: number;
  readonly kind: 'info' | 'error';
  readonly message: string;
}

/** Et igangværende træk i et skaleringshåndtag: kun til forhåndsvisning, ikke i dokumentet. */
export interface Resizing {
  readonly nodeId: string;
  readonly bounds: Rect;
  readonly guides: readonly DragGuide[];
}

export interface EditorState {
  readonly resizing: Resizing | null;
  readonly registry: EditorRegistry;
  readonly measure: TextMeasurer;
  readonly doc: DiagramDocument;
  readonly type: EditorDiagramType;
  readonly layout: LayoutResult;
  readonly history: History;
  readonly selection: string | null;
  /**
   * Alle markerede elementer når der er markeret mere end ét (ellers tom);
   * `selection` er det primære (senest valgte) af dem.
   */
  readonly multi: readonly string[];
  readonly editing: EditingState | null;
  /** Det senest gemte/indlæste dokument; bruges til at afgøre om der er ugemte ændringer. */
  readonly savedDoc: DiagramDocument | null;
  readonly fileName: string | null;
  readonly fileRef: FileRef | null;
  /** Tæller der øges hver gang et helt nyt dokument indlæses (bruges til "tilpas til skærm"). */
  readonly loadCount: number;
  readonly notices: readonly Notice[];
  /** Den synlige del af lærredet i diagramkoordinater. */
  readonly viewport: Rect | null;
  /** Det åbne underdiagram (diagrammer i flere niveauer); null er det øverste niveau. */
  readonly scope: string | null;
  /** Den relationstype nye forbindelser får (frit placerede diagrammer). */
  readonly connectionKind: string | null;
  /** Elementet ikonvælgeren er åben for (typer med `iconSlot`); ellers null. */
  readonly iconTarget: string | null;
  /** Markøren hvis emner fremhæves (de andre dæmpes); null når fremhævningen er slået fra. */
  readonly highlightMarker: string | null;
  /** Om minikortet vises nu (følger indstillingen og udsnittet; sættes af lærredet). */
  readonly minimapShown: boolean;
  /** Velkomstskærmen vises (intet dokument valgt endnu); forsvinder når et dokument indlæses. */
  readonly welcome: boolean;
}

export interface EditorActions {
  context(): EditorContext;
  /** Udfører en effekt fra en diagramtype. Returnerer true hvis noget skete. */
  dispatch(effect: EditorEffect | null): boolean;
  undo(): void;
  redo(): void;
  select(id: string | null): void;
  setResizing(resizing: Resizing | null): void;
  /** Shift/Ctrl-klik: tilføj eller fjern et element fra markeringen. */
  toggleSelect(id: string): void;
  /** Markér flere elementer på én gang (markeringsfirkant, Ctrl+A). */
  selectMany(ids: readonly string[]): void;
  /**
   * Flytter flere noder (øverste venstre hjørne pr. id) som ét undo-trin, via
   * diagramtypens moveElements eller standardimplementeringen. Markeringen bevares.
   */
  moveElements(moves: ReadonlyMap<string, Point>, label: string): boolean;
  /** Sletter flere elementer som ét undo-trin; markeringen ryddes. */
  deleteElements(ids: readonly string[], label: string): boolean;
  startEdit(nodeId: string, initialText?: string): void;
  commitEdit(text: string): void;
  cancelEdit(): void;
  loadDocument(
    doc: DiagramDocument,
    file?: { name: string | null; ref: FileRef | null; dirty?: boolean },
  ): void;
  markSaved(doc: DiagramDocument, name: string, ref: FileRef | null): void;
  /**
   * Indlæser en ændring af den åbne fil udefra som ét undo-trin, bevarer visning og markering,
   * og regner dokumentet for gemt (det er det samme som filen). Skifter diagramtypen,
   * indlæses filen som et nyt dokument.
   */
  applyExternal(doc: DiagramDocument, label: string): void;
  /** Lukker dokumentet og viser velkomstskærmen (bekræftelse sker i file-actions). */
  showWelcome(): void;
  notify(kind: Notice['kind'], message: string): void;
  dismissNotice(id: number): void;
  setViewport(viewport: Rect): void;
  setConnectionKind(kind: string): void;
  setHighlightMarker(id: string | null): void;
  setMinimapShown(shown: boolean): void;
}

export type EditorStore = StoreApi<EditorState & EditorActions>;

export interface EditorStoreOptions {
  readonly registry: EditorRegistry;
  readonly initialDocument?: DiagramDocument;
  readonly initialFileName?: string | null;
  readonly initialDirty?: boolean;
  /** Start på velkomstskærmen i stedet for direkte i et tomt dokument. */
  readonly welcome?: boolean;
  readonly measure?: TextMeasurer;
}
