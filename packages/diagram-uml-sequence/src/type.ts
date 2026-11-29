// Copyright (c) 2026 Henrik Juhl. All rights reserved.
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
import { editSelection } from '@diagrammix/uml-common';
import {
  addMessage,
  addParticipant,
  addRef,
  changeMessageKind,
  setActivationsShown,
  setMessageActivation,
  setRefText,
  moveParticipantTo,
  renameParticipant,
  setMessageLabel,
  shiftMessage,
  shiftParticipant,
} from './commands';
import {
  addElse,
  deleteSequenceElement,
  insertionPoint,
  setFragmentOperator,
  setGuard,
  wrapInFragment,
} from './fragments';
import {
  ELSE_NODE,
  FRAGMENT_NODE,
  FRAGMENT_OPERATORS,
  MESSAGES,
  PARTICIPANT_NODE,
  REF_EDGE,
  SEQ_ACTOR_NODE,
  SEQUENCE_CONNECTION_KINDS,
  SYNC_MESSAGE,
  UML_SEQUENCE_TYPE_ID,
} from './constants';
import { activationsOff, isFrame, layoutSequenceDiagram } from './layout';
import { activates, canActivate, isParticipant, sequenceStructure } from './structure';
import { fromMermaidSequence, toMermaidSequence } from './mermaid';
import { fromPlantUmlSequence, toPlantUmlSequence } from './plantuml';
import { renderSequenceSvg } from './svg';
import { validateSequenceDiagram } from './validate';

const selectedParticipant = (ctx: EditorContext) =>
  ctx.selection ? ctx.doc.nodes.find((n) => n.id === ctx.selection && isParticipant(n)) : undefined;
const selectedMessage = (ctx: EditorContext) =>
  ctx.selection ? ctx.doc.edges.find((e) => e.id === ctx.selection && MESSAGES[e.type]) : undefined;
/** En række i tiden: en besked eller en ref-ramme. */
const selectedRow = (ctx: EditorContext) =>
  ctx.selection
    ? ctx.doc.edges.find(
        (e) => e.id === ctx.selection && (MESSAGES[e.type] !== undefined || e.type === REF_EDGE),
      )
    : undefined;
const selectedFrame = (ctx: EditorContext) =>
  ctx.selection ? ctx.doc.nodes.find((n) => n.id === ctx.selection && isFrame(n)) : undefined;
const selectedFragment = (ctx: EditorContext) =>
  ctx.selection
    ? ctx.doc.nodes.find((n) => n.id === ctx.selection && n.type === FRAGMENT_NODE)
    : undefined;

function deleteSelected(ctx: EditorContext): EditorEffect | null {
  if (!ctx.selection) return null;
  const command = deleteSequenceElement(ctx.doc, ctx.selection);
  return command ? { command, select: null } : null;
}

/** Rammer den valgte besked ind, eller skifter typen på den valgte ramme. */
function frameAction(operator: string): DiagramAction {
  const info = FRAGMENT_OPERATORS[operator];
  return {
    id: `frame-${operator}`,
    label: info?.label ?? operator,
    icon: 'frame',
    group: 'Ramme',
    isEnabled: (ctx) => {
      const fragment = selectedFragment(ctx);
      if (fragment) return setFragmentOperator(ctx.doc, fragment.id, operator) !== null;
      return Boolean(selectedRow(ctx));
    },
    run(ctx) {
      const fragment = selectedFragment(ctx);
      if (fragment) {
        const command = setFragmentOperator(ctx.doc, fragment.id, operator);
        return command ? { command } : null;
      }
      const message = selectedRow(ctx);
      const result = message ? wrapInFragment(ctx.doc, message.id, operator) : null;
      if (!result) return null;
      return {
        command: result.command,
        select: result.fragmentId,
        ...(info?.guard ? { edit: { nodeId: result.fragmentId } } : {}),
      };
    },
  };
}

function newElse(ctx: EditorContext): EditorEffect | null {
  const message = selectedRow(ctx);
  const result = message ? addElse(ctx.doc, message.id) : null;
  return result
    ? {
        command: result.command,
        select: result.elseId,
        edit: { nodeId: result.elseId, fresh: true },
      }
    : null;
}

/**
 * Ny ref-ramme efter den valgte række (i dens ramme). Den dækker den valgte
 * beskeds afsender og modtager, en valgt deltager, ellers alle deltagere.
 */
function newRef(ctx: EditorContext): EditorEffect | null {
  const participants = ctx.doc.nodes.filter(isParticipant);
  const row = selectedRow(ctx);
  const single = selectedParticipant(ctx);
  const from = row?.source ?? single?.id ?? participants[0]?.id;
  const to = row?.target ?? single?.id ?? participants.at(-1)?.id;
  if (!from || !to) return null;
  const order = participants.map((p) => p.id);
  const [a, b] = [from, to].sort((x, y) => order.indexOf(x) - order.indexOf(y)) as [string, string];
  const { after, container } = insertionPoint(ctx.doc, ctx.selection);
  const result = addRef(ctx.doc, a, b, { after, container });
  return result
    ? {
        command: result.command,
        select: result.edgeId,
        edit: { nodeId: result.edgeId, fresh: true },
      }
    : null;
}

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
    const message = selectedRow(ctx);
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
    const frame = selectedFrame(ctx);
    if (axis === 'y' && frame && !move) {
      // Fra en ramme eller gren: ned til dens første besked, op til beskeden før den.
      const st = sequenceStructure(ctx.doc);
      const rows =
        frame.type === ELSE_NODE ? st.containerRows.get(frame.id) : st.fragmentRows.get(frame.id);
      const row = delta === 1 ? rows?.[0] : (rows?.[0] ?? 0) - 1;
      const next = row !== undefined ? st.messages[row] : undefined;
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
  { key: 'Delete', description: 'Slet', run: deleteSelected },
  { key: 'Backspace', description: 'Slet', run: deleteSelected },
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
    menu: 'canvas',
    label: 'Ny deltager',
    icon: 'square-plus',
    shortcut: 'Insert',
    isEnabled: () => true,
    run: newParticipant(PARTICIPANT_NODE),
  },
  {
    id: 'add-actor',
    menu: 'canvas',
    label: 'Ny aktør',
    icon: 'user-plus',
    isEnabled: () => true,
    run: newParticipant(SEQ_ACTOR_NODE),
  },
  {
    id: 'earlier',
    menu: 'element',
    label: 'Tidligere',
    icon: 'arrow-up',
    shortcut: 'Alt+↑',
    isEnabled: (ctx) => Boolean(step('y', -1, true)(ctx)),
    run: step('y', -1, true),
  },
  {
    id: 'later',
    menu: 'element',
    label: 'Senere',
    icon: 'arrow-down',
    shortcut: 'Alt+↓',
    isEnabled: (ctx) => Boolean(selectedRow(ctx) && step('y', 1, true)(ctx)),
    run: step('y', 1, true),
  },
  {
    id: 'delete',
    label: 'Slet',
    icon: 'trash',
    shortcut: 'Delete',
    isEnabled: (ctx) => Boolean(selectedParticipant(ctx) ?? selectedRow(ctx) ?? selectedFrame(ctx)),
    run: deleteSelected,
  },
  ...Object.keys(FRAGMENT_OPERATORS).map(frameAction),
  {
    id: 'add-ref',
    label: 'ref – reference til andet forløb',
    icon: 'frame',
    group: 'Ramme',
    isEnabled: (ctx) => ctx.doc.nodes.some(isParticipant),
    run: newRef,
  },
  {
    id: 'add-else',
    menu: 'element',
    label: 'Ny else-gren (fra valgt besked)',
    icon: 'plus',
    group: 'Ramme',
    isEnabled: (ctx) => {
      const m = selectedRow(ctx);
      return Boolean(m && addElse(ctx.doc, m.id));
    },
    run: newElse,
  },
  {
    id: 'activations-shown',
    label: 'Vis aktiveringsbjælker',
    icon: 'columns',
    group: 'Aktivering',
    checked: (ctx) => !activationsOff(ctx.doc),
    isEnabled: () => true,
    run(ctx) {
      const command = setActivationsShown(ctx.doc, activationsOff(ctx.doc));
      return command ? { command } : null;
    },
  },
  {
    id: 'message-activates',
    label: 'Den valgte besked aktiverer modtageren',
    icon: 'columns',
    group: 'Aktivering',
    checked: (ctx) => {
      const m = selectedMessage(ctx);
      return Boolean(m && activates(m));
    },
    isEnabled: (ctx) => {
      const m = selectedMessage(ctx);
      return Boolean(m && canActivate(m) && !activationsOff(ctx.doc));
    },
    run(ctx) {
      const m = selectedMessage(ctx);
      const command = m ? setMessageActivation(ctx.doc, m.id, !activates(m)) : null;
      return command ? { command } : null;
    },
  },
];

export function createUmlSequenceType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: UML_SEQUENCE_TYPE_ID,
    displayName: 'UML-sekvensdiagram',
    description: 'Deltagere, beskeder i tid, aktiveringer og rammer',
    icon: 'sequence',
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
      'Ramme-menuen: alt/opt/loop/group om den valgte besked, ref til et andet forløb',
      'Aktivering-menuen: bjælker til/fra (for diagrammet eller den valgte besked)',
      'Alt+↑/↓: flyt besked, også ind og ud af rammer',
      'Enter/F2: redigér',
    ],
    editText(ctx, id, text) {
      const node = ctx.doc.nodes.find((n) => n.id === id);
      if (node && isFrame(node)) return setGuard(ctx.doc, id, text);
      if (node) return renameParticipant(ctx.doc, id, text);
      if (ctx.doc.edges.some((e) => e.id === id && e.type === REF_EDGE))
        return setRefText(ctx.doc, id, text);
      return setMessageLabel(ctx.doc, id, text);
    },
    canEditText: (doc, id) =>
      doc.nodes.some((n) => n.id === id) || doc.edges.some((e) => e.id === id),
    defaultSelection: (doc) => doc.nodes[0]?.id ?? null,
    canDrag: (doc, id) => doc.nodes.some((n) => n.id === id && isParticipant(n)),
    // Rækkefølge-styret: ét element ad gangen.
    multiSelect: false,
    moveNode(ctx, id, position) {
      const rect = ctx.layout.nodes.get(id);
      const command = rect ? moveParticipantTo(ctx.doc, id, position.x + rect.width / 2) : null;
      return command ? { command, select: id } : { select: id };
    },
    connectionKinds: SEQUENCE_CONNECTION_KINDS,
    connect(ctx, sourceId, targetId, kind) {
      // Nye beskeder lægges efter den valgte besked (i dens ramme) eller sidst i den valgte
      // ramme, ellers sidst; teksten kan skrives med det samme.
      const { after, container } = insertionPoint(ctx.doc, ctx.selection);
      const result = addMessage(ctx.doc, sourceId, targetId, kind, { after, container });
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
      {
        id: 'mermaid',
        label: 'Mermaid',
        extension: 'mmd',
        mimeType: 'text/plain',
        export: toMermaidSequence,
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
      {
        id: 'mermaid-sequence',
        label: 'Mermaid (sekvens)',
        extensions: ['mmd', 'mermaid', 'md', 'txt'],
        placeholder:
          'sequenceDiagram\n  actor K as Kunde\n  participant W as Webshop\n  K->>W: bestil(vare)\n  activate W\n  W-->>K: ordrebekræftelse\n  deactivate W',
        import: fromMermaidSequence,
      },
    ],
    renderSvg: renderSequenceSvg,
  };
}
