// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramType,
  type EditorContext,
  type EditorEffect,
  type Point,
  type TextExport,
  type TextImport,
} from '@schemawerk/core';
import {
  bulkDelete,
  freeformBulk,
  moveNodeTo,
  parseEdgeLabel,
  edgeEnds,
  resizeMethods,
} from '@schemawerk/diagram-common';
import { erActions } from './actions';
import { foreignKeyChoices } from './fk-actions';
import { erClipboard } from './clipboard';
import { erDragAssist } from './row-snap';
import { addEntity, deleteErElement, setEntityText } from './commands';
import { connectEntities, setRelationKind, setRelationLabel } from './relations';
import { ENTITY_NODE, ER_CONNECTION_KINDS, ER_TYPE_ID, isRelationship } from './constants';
import { emptyAttribute } from './entity';
import { erKeyboard } from './keyboard';
import { layoutErDiagram, measureEntity } from './layout';
import { fromMermaidEr, toMermaidEr } from './mermaid';
import { erDropChoices } from './drop';
import { t } from './messages';
import { fromPlantUmlEr, toPlantUmlEr } from './plantuml';
import { selectedRelation } from './selection';
import { DIALECT_NAMES, SQL_DIALECTS } from './sql/dialect';
import { toSql } from './sql/export';
import { fromSql } from './sql/import';
import { erDrawings } from './overview';
import { validateErDiagram } from './validate';
import { entityResizable } from './resize';

/** Eksport: Mermaid, PlantUML og SQL i hver dialekt (valget i eksportmenuen er dialekten). */
const textExports: readonly TextExport[] = [
  {
    id: 'mermaid',
    label: 'Mermaid',
    extension: 'mmd',
    mimeType: 'text/plain',
    export: toMermaidEr,
  },
  {
    id: 'plantuml',
    label: 'PlantUML',
    extension: 'puml',
    mimeType: 'text/plain',
    export: toPlantUmlEr,
  },
  ...SQL_DIALECTS.map((dialect) => ({
    id: `sql-${dialect}`,
    label: t('export.sql', { dialect: DIALECT_NAMES[dialect] }),
    extension: 'sql',
    mimeType: 'application/sql',
    export: (doc: Parameters<typeof toSql>[0]) => toSql(doc, dialect),
  })),
];

const textImports: readonly TextImport[] = [
  {
    id: 'sql',
    label: t('import.sql'),
    extensions: ['sql', 'ddl', 'txt'],
    placeholder: t('import.sqlPlaceholder'),
    import: fromSql,
  },
  {
    id: 'mermaid-er',
    label: t('import.mermaid'),
    extensions: ['mmd', 'mermaid', 'md', 'txt'],
    placeholder: t('import.mermaidPlaceholder'),
    import: fromMermaidEr,
  },
  {
    id: 'plantuml-er',
    label: t('import.plantuml'),
    extensions: ['puml', 'plantuml', 'txt'],
    placeholder: t('import.plantumlPlaceholder'),
    import: fromPlantUmlEr,
  },
];

/** Et tomt ER-diagram: én entitet med en primærnøgle midt på lærredet. */
function createEmptyErDocument(options: { id?: string; title?: string; now?: string } = {}) {
  const empty = createDocument({
    id: options.id ?? createId('doc'),
    diagramType: ER_TYPE_ID,
    title: options.title ?? t('type.untitled'),
    ...(options.now ? { now: options.now } : {}),
  });
  const spec = {
    name: t('default.entityName'),
    attributes: [{ ...emptyAttribute('id', 'int'), pk: true, nullable: false }],
  };
  const size = measureEntity({ id: '?', type: ENTITY_NODE, text: spec.name, data: {} });
  const at = { x: -size.width / 2, y: -size.height / 2 };
  return addEntity(empty, { at, exact: true, spec }).command.apply(empty).doc;
}

/** Dobbeltklik på lærredet: en ny entitet centreret om punktet, klar til redigering. */
function entityAt(ctx: EditorContext, point: Point): EditorEffect {
  const size = measureEntity({ id: '?', type: ENTITY_NODE, text: '', data: {} });
  const at = { x: point.x - size.width / 2, y: point.y - size.height / 2 };
  const { command, nodeId } = addEntity(ctx.doc, { at, exact: true });
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

/** Laver ER-diagram-typen med de givne (platformsspecifikke) komponenter. */
export function createErType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: ER_TYPE_ID,
    displayName: t('type.name'),
    description: t('type.description'),
    icon: 'database',
    createEmptyDocument: createEmptyErDocument,
    layout: layoutErDiagram,
    validate: validateErDiagram,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard: erKeyboard,
    ...resizeMethods(entityResizable),
    actions: erActions,
    hints: [t('hint.doubleClick'), t('hint.dragDot'), t('hint.edit'), t('hint.arrows')],
    editOnType: false,
    editText(ctx, id, text) {
      if (ctx.doc.nodes.some((n) => n.id === id)) return setEntityText(ctx.doc, id, text);
      return setRelationLabel(ctx.doc, id, parseEdgeLabel(text).label);
    },
    canEditText: (doc, id) =>
      doc.nodes.some((n) => n.id === id) || doc.edges.some((e) => e.id === id),
    defaultSelection: (doc) => doc.nodes[0]?.id ?? null,
    canDrag: (doc, id) => doc.nodes.some((n) => n.id === id),
    ...erClipboard,
    ...erDropChoices(erActions),
    dragAssist: erDragAssist,
    edgeEnds: edgeEnds(['left', 'right']),
    actionsFor: foreignKeyChoices,
    moveNode(ctx, id, position) {
      const command = moveNodeTo(ctx.doc, id, position);
      return command ? { command, select: id } : { select: id };
    },
    moveElements: freeformBulk.moveElements,
    deleteElements: bulkDelete((doc, _layout, id) => deleteErElement(doc, id)),
    connectionKinds: ER_CONNECTION_KINDS,
    connect(ctx, sourceId, targetId, kind) {
      const result = connectEntities(ctx.doc, sourceId, targetId, kind);
      return result ? { command: result.command, select: result.edgeId } : null;
    },
    selectedConnectionKind: (ctx) => selectedRelation(ctx)?.type ?? null,
    setConnectionKind(ctx, kind) {
      const edge = selectedRelation(ctx);
      const command = edge && isRelationship(kind) ? setRelationKind(ctx.doc, edge.id, kind) : null;
      return command ? { command } : null;
    },
    createAt: entityAt,
    textExports,
    textImports,
    updatableFromCode: true,
    ...erDrawings,
  };
}
