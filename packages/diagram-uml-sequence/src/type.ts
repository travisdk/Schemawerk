import {
  composite,
  createDocument,
  createId,
  type DiagramAction,
  type DiagramType,
  type EditorContext,
  type EditorEffect,
  type KeyBinding,
} from '@diagrammix/core';
import { deleteSelection, editSelection } from '@diagrammix/uml-common';
import {
  addMessage,
  addParticipant,
  changeMessageKind,
  moveParticipantTo,
  renameParticipant,
  setMessageLabel,
  shiftMessage,
  shiftParticipant,
} from './commands';
import {
  MESSAGES,
  PARTICIPANT_NODE,
  SEQ_ACTOR_NODE,
  SEQUENCE_CONNECTION_KINDS,
  SYNC_MESSAGE,
  UML_SEQUENCE_TYPE_ID,
} from './constants';
import { isParticipant, layoutSequenceDiagram } from './layout';
import { fromPlantUmlSequence, toPlantUmlSequence } from './plantuml';
import { renderSequenceSvg } from './svg';
import { validateSequenceDiagram } from './validate';

const selectedParticipant = (ctx: EditorContext) =>
  ctx.selection ? ctx.doc.nodes.find((n) => n.id === ctx.selection && isParticipant(n)) : undefined;
const selectedMessage = (ctx: EditorContext) =>
  ctx.selection ? ctx.doc.edges.find((e) => e.id === ctx.selection && MESSAGES[e.type]) : undefined;

/** Ny deltager lige efter den valgte (ellers sidst), klar til at få et navn. */
function newParticipant(type: string) {
  return (ctx: EditorContext): EditorEffect => {
    const selected = selectedParticipant(ctx);
    const index = selected ? ctx.doc.nodes.findIndex((n) => n.id === selected.id) + 1 : undefined;
    const { command, nodeId } = addParticipant(ctx.doc, type, index !== undefined ? { index } : {});
    return { command, select: nodeId, edit: { nodeId, fresh: true } };
  };
}

/** Piletaster: vælg nabo; med Alt: flyt den valgte deltager/besked. */
function step(axis: 'x' | 'y', delta: -1 | 1, move: boolean) {
  return (ctx: EditorContext): EditorEffect | null => {
    const participant = selectedParticipant(ctx);
    const message = selectedMessage(ctx);
    if (axis === 'x' && participant) {
      if (move) {
        const command = shiftParticipant(ctx.doc, participant.id, delta);
        return command ? { command } : null;
      }
      const list = ctx.doc.nodes.filter(isParticipant);
      const next = list[list.findIndex((n) => n.id === participant.id) + delta];
      return next ? { select: next.id } : null;
    }
    if (axis === 'y' && message) {
      if (move) {
        const command = shiftMessage(ctx.doc, message.id, delta);
        return command ? { command } : null;
      }
      const list = ctx.doc.edges;
      const next = list[list.findIndex((e) => e.id === message.id) + delta];
      return next ? { select: next.id } : null;
    }
    if (axis === 'y' && participant && delta === 1 && !move) {
      // Fra en deltager ned i tiden: dens første besked.
      const first = ctx.doc.edges.find(
        (e) => e.source === participant.id || e.target === participant.id,
      );
      return first ? { select: first.id } : null;
    }
    if (!ctx.selection) {
      const first = ctx.doc.nodes[0];
      return first ? { select: first.id } : null;
    }
    return null;
  };
}

const keyboard: readonly KeyBinding[] = [
  { key: 'Delete', description: 'Slet', run: deleteSelection },
  { key: 'Backspace', description: 'Slet', run: deleteSelection },
  { key: 'F2', description: 'Redigér', run: editSelection },
  { key: 'Enter', description: 'Redigér', run: editSelection },
  { key: 'Insert', description: 'Ny deltager', run: newParticipant(PARTICIPANT_NODE) },
  { key: 'ArrowLeft', description: 'Forrige deltager', run: step('x', -1, false) },
  { key: 'ArrowRight', description: 'Næste deltager', run: step('x', 1, false) },
  { key: 'ArrowUp', description: 'Forrige besked', run: step('y', -1, false) },
  { key: 'ArrowDown', description: 'Næste besked', run: step('y', 1, false) },
  {
    key: 'ArrowLeft',
    alt: true,
    description: 'Flyt deltager til venstre',
    run: step('x', -1, true),
  },
  { key: 'ArrowRight', alt: true, description: 'Flyt deltager til højre', run: step('x', 1, true) },
  { key: 'ArrowUp', alt: true, description: 'Besked tidligere', run: step('y', -1, true) },
  { key: 'ArrowDown', alt: true, description: 'Besked senere', run: step('y', 1, true) },
];

const actions: readonly DiagramAction[] = [
  {
    id: 'add-participant',
    label: 'Ny deltager',
    shortcut: 'Insert',
    isEnabled: () => true,
    run: newParticipant(PARTICIPANT_NODE),
  },
  {
    id: 'add-actor',
    label: 'Ny aktør',
    isEnabled: () => true,
    run: newParticipant(SEQ_ACTOR_NODE),
  },
  {
    id: 'earlier',
    label: 'Tidligere',
    shortcut: 'Alt+↑',
    isEnabled: (ctx) => {
      const m = selectedMessage(ctx);
      return Boolean(m && ctx.doc.edges[0]?.id !== m.id);
    },
    run: step('y', -1, true),
  },
  {
    id: 'later',
    label: 'Senere',
    shortcut: 'Alt+↓',
    isEnabled: (ctx) => {
      const m = selectedMessage(ctx);
      return Boolean(m && ctx.doc.edges.at(-1)?.id !== m.id);
    },
    run: step('y', 1, true),
  },
  {
    id: 'delete',
    label: 'Slet',
    shortcut: 'Delete',
    isEnabled: (ctx) => Boolean(selectedParticipant(ctx) ?? selectedMessage(ctx)),
    run: deleteSelection,
  },
];

export function createUmlSequenceType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: UML_SEQUENCE_TYPE_ID,
    displayName: 'UML-sekvensdiagram',
    createEmptyDocument(options = {}) {
      let doc = createDocument({
        id: options.id ?? createId('doc'),
        diagramType: UML_SEQUENCE_TYPE_ID,
        title: options.title ?? 'Unavngivet sekvensdiagram',
        ...(options.now ? { now: options.now } : {}),
      });
      const user = addParticipant(doc, SEQ_ACTOR_NODE, { text: 'Bruger' });
      doc = user.command.apply(doc).doc;
      const system = addParticipant(doc, PARTICIPANT_NODE, { text: 'System' });
      doc = system.command.apply(doc).doc;
      const message = addMessage(doc, user.nodeId, system.nodeId, SYNC_MESSAGE, {
        label: 'anmod()',
      });
      return message ? message.command.apply(doc).doc : doc;
    },
    layout: layoutSequenceDiagram,
    validate: validateSequenceDiagram,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard,
    actions,
    hints: [
      'Træk fra en prik til en livslinje: ny besked (også til sig selv)',
      'Træk en deltager sidelæns: ny rækkefølge',
      'Enter/F2: redigér',
    ],
    editText(ctx, id, text) {
      if (ctx.doc.nodes.some((n) => n.id === id)) return renameParticipant(ctx.doc, id, text);
      return setMessageLabel(ctx.doc, id, text);
    },
    canEditText: (doc, id) =>
      doc.nodes.some((n) => n.id === id) || doc.edges.some((e) => e.id === id),
    defaultSelection: (doc) => doc.nodes[0]?.id ?? null,
    canDrag: (doc, id) => doc.nodes.some((n) => n.id === id),
    moveNode(ctx, id, position) {
      const rect = ctx.layout.nodes.get(id);
      const command = rect ? moveParticipantTo(ctx.doc, id, position.x + rect.width / 2) : null;
      return command ? { command, select: id } : { select: id };
    },
    connectionKinds: SEQUENCE_CONNECTION_KINDS,
    connect(ctx, sourceId, targetId, kind) {
      // Nye beskeder lægges efter den valgte besked, ellers sidst; teksten kan skrives med det samme.
      const after = selectedMessage(ctx)?.id ?? null;
      const result = addMessage(ctx.doc, sourceId, targetId, kind, { after });
      if (!result) return null;
      return {
        command: result.command,
        select: result.edgeId,
        edit: { nodeId: result.edgeId, fresh: true },
      };
    },
    selectedConnectionKind: (ctx) => selectedMessage(ctx)?.type ?? null,
    setConnectionKind(ctx, kind) {
      const message = selectedMessage(ctx);
      const command = message ? changeMessageKind(ctx.doc, message.id, kind) : null;
      return command ? { command } : null;
    },
    createAt(ctx, point) {
      const effect = newParticipant(PARTICIPANT_NODE)({ ...ctx, selection: null });
      if (!effect.command || !effect.edit) return effect;
      // Placér den nye deltager i rækken ud for klikket.
      const created = effect.command.apply(ctx.doc).doc;
      const reorder = moveParticipantTo(created, effect.edit.nodeId, point.x);
      return reorder
        ? { ...effect, command: composite('Ny deltager', [effect.command, reorder]) }
        : effect;
    },
    textExports: [
      {
        id: 'plantuml',
        label: 'PlantUML',
        extension: 'puml',
        mimeType: 'text/plain',
        export: toPlantUmlSequence,
      },
    ],
    textImports: [
      {
        id: 'plantuml-sequence',
        label: 'PlantUML (sekvens)',
        extensions: ['puml', 'plantuml', 'txt'],
        placeholder:
          '@startuml\nactor Kunde\nparticipant Webshop\nKunde -> Webshop : bestil(vare)\nWebshop --> Kunde : ordrebekræftelse\n@enduml',
        import: fromPlantUmlSequence,
      },
    ],
    renderSvg: renderSequenceSvg,
  };
}
