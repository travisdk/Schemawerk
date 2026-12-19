// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { examplePreview } from './example-preview';
import type {
  ColorChoice,
  DiagramAction,
  EditorContext,
  ExampleRegistry,
  TextImport,
} from '@schemawerk/core';
import type { ExportKind } from './export-actions';
import type { PrintIntent } from './PrintDialog';
import { MOD } from './platform-keys';
import type { MenuItem } from './Menu';
import { t } from './messages';
import type { EditorDiagramType, EditorRegistry } from './types';

/** Typens faste handlinger og dem, der afhænger af markeringen (`actionsFor`). */
export function actionsOf(type: EditorDiagramType, ctx: EditorContext): readonly DiagramAction[] {
  return [...(type.actions ?? []), ...(type.actionsFor?.(ctx) ?? [])];
}

/** Samler handlinger med samme gruppe (i den rækkefølge gruppen først optræder). */
export function groupActions(
  actions: readonly DiagramAction[],
): ({ action: DiagramAction } | { group: string; actions: DiagramAction[] })[] {
  const result: ({ action: DiagramAction } | { group: string; actions: DiagramAction[] })[] = [];
  for (const action of actions) {
    if (!action.group) {
      result.push({ action });
      continue;
    }
    const existing = result.find((e) => 'group' in e && e.group === action.group);
    if (existing && 'group' in existing) existing.actions.push(action);
    else result.push({ group: action.group, actions: [action] });
  }
  return result;
}

/** En gruppe er slået fra, når ingen af dens handlinger kan bruges nu. */
export function groupDisabled(actions: readonly DiagramAction[], ctx: EditorContext): boolean {
  return !actions.some((action) => action.isEnabled(ctx));
}

/** Handlingens navn lige nu: typens tilstandsafhængige navn, ellers det faste. */
export function actionLabel(action: DiagramAction, ctx: EditorContext): string {
  return action.labelFor?.(ctx) ?? action.label;
}

/** Hvorfor en handling er grå: typens egen forklaring, ellers en fælles ud fra markeringen. */
export function disabledReason(action: DiagramAction, ctx: EditorContext): string {
  return action.disabledReason?.(ctx) ?? (ctx.selection ? t('menu.notNow') : t('menu.selectFirst'));
}

export function colorValue(choices: readonly ColorChoice[], id: string | null): string {
  const choice = choices.find((c) => c.id === id);
  return choice ? `light-dark(${choice.light}, ${choice.dark})` : 'var(--dmx-muted)';
}

/** Menuen «Ny»: én post pr. diagramtype. */
export function newMenuItems(
  registry: EditorRegistry,
  onSelect: (typeId: string) => void,
): MenuItem[] {
  return registry.types.map((type) => ({
    id: type.id,
    label: type.displayName,
    ...(type.icon ? { icon: type.icon } : {}),
    ...(type.description ? { description: type.description } : {}),
    onSelect: () => onSelect(type.id),
  }));
}

/** Menuen «Eksempler», grupperet efter diagramtype i registerets rækkefølge. */
export function exampleMenuItems(
  registry: EditorRegistry,
  examples: ExampleRegistry | undefined,
  onSelect: (exampleId: string) => void,
): MenuItem[] {
  return registry.types.flatMap((type) =>
    (examples?.forType(type.id) ?? []).map((example, i) => ({
      id: example.id,
      label: example.title(),
      description: example.description(),
      image: () => examplePreview(type, example),
      ...(i === 0 ? { section: type.displayName } : {}),
      onSelect: () => onSelect(example.id),
    })),
  );
}

export interface ExportMenuOptions {
  readonly type: EditorDiagramType;
  readonly codeExport: boolean;
  readonly onCode: () => void;
  readonly onExport: (kind: ExportKind) => void;
  /** Åbner dialogen for PDF og udskrift (kun når værten kan lave PDF). */
  readonly onPrint?: ((intent: PrintIntent) => void) | undefined;
}

/** PDF og udskrift: kræver at typen tegner SVG og at værten leverer PDF-tjenesten. */
function printMenuItems({ type, onPrint }: ExportMenuOptions): MenuItem[] {
  if (!onPrint || !type.renderSvg) return [];
  return [
    {
      id: 'pdf',
      label: t('export.pdf'),
      icon: 'download',
      section: t('export.printSection'),
      hint: '.pdf',
      onSelect: () => onPrint('pdf'),
    },
    {
      id: 'print',
      label: t('export.print'),
      icon: 'printer',
      hint: `${MOD}P`,
      onSelect: () => onPrint('print'),
    },
  ];
}

/** Menuen «Eksportér»: kode, billeder (når typen tegner SVG) og tekstformater. */
export function exportMenuItems(opts: ExportMenuOptions): MenuItem[] {
  const { type, onExport } = opts;
  return [
    ...(opts.codeExport
      ? [
          {
            id: 'code',
            label: t('code.exportMenu'),
            icon: 'code',
            section: t('export.codeSection'),
            onSelect: opts.onCode,
          },
        ]
      : []),
    ...(type.renderSvg
      ? [
          {
            id: 'svg',
            label: t('export.svg'),
            icon: 'download',
            section: t('export.imageSection'),
            hint: '.svg',
            onSelect: () => void onExport('svg'),
          },
          {
            id: 'png',
            label: t('export.png'),
            icon: 'download',
            hint: '.png',
            onSelect: () => void onExport('png'),
          },
        ]
      : []),
    ...printMenuItems(opts),
    ...(type.textExports ?? []).map((x, i) => ({
      id: `text:${x.id}`,
      label: x.label,
      icon: 'list-tree',
      ...(i === 0 ? { section: t('export.textSection') } : {}),
      hint: `.${x.extension}`,
      onSelect: () => void onExport(`text:${x.id}`),
    })),
  ];
}

export interface ImportMenuOptions {
  readonly importers: readonly TextImport[];
  /** Kodeimport vises når værten har den og kan vælge kildefiler. */
  readonly codeImport: boolean;
  readonly onImport: (importerId: string) => void;
  readonly onFile: () => void;
  readonly onCode: () => void;
  /** Sat når det åbne diagram kan opdateres fra kode. */
  readonly onCodeUpdate?: (() => void) | undefined;
}

/** Menuen «Importér» med én post pr. importør (og kodeimport, når den findes). */
export function importMenuItems(opts: ImportMenuOptions): MenuItem[] {
  return [
    { id: 'file', label: t('import.fromFileMenu'), icon: 'upload', onSelect: opts.onFile },
    ...opts.importers.map((imp) => ({
      id: imp.id,
      label: imp.label,
      icon: 'list-tree',
      hint: `.${imp.extensions[0] ?? 'txt'}`,
      onSelect: () => opts.onImport(imp.id),
    })),
    ...(opts.codeImport
      ? [{ id: 'code', label: t('code.menu'), icon: 'code', onSelect: opts.onCode }]
      : []),
    ...(opts.codeImport && opts.onCodeUpdate
      ? [
          {
            id: 'code-update',
            label: t('code.updateMenu'),
            icon: 'code',
            onSelect: opts.onCodeUpdate,
          },
        ]
      : []),
  ];
}
