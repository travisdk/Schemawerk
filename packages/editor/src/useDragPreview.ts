// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useCallback, useMemo, useRef, useState } from 'react';
import { useReactFlow, type NodeChange, type OnNodeDrag } from '@xyflow/react';
import { moveElements, type DiagramDocument, type Point } from '@schemawerk/core';
import { independentIds, shifted } from './group';
import { useEditor, useEditorStore } from './context';
import type { FlowEdge, FlowNode } from './flow-elements';
import { t } from './messages';
import { clientPoint, contains } from './canvas-nodes';

/** Hvor en flytning af flere markerede noder startede (startpositioner pr. id). */
export interface GroupDrag {
  readonly ids: readonly string[];
  readonly origin: ReadonlyMap<string, Point>;
}

/**
 * Forhåndsvisning under træk: ved frit placerede diagrammer vises et forhåndslayout, så kanter
 * følger med og noden snapper til gitteret undervejs. Træstrukturer viser den rå trækposition.
 */
export function useDragPreview() {
  const store = useEditorStore();
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const layout = useEditor((s) => s.layout);
  const doc = useEditor((s) => s.doc);
  const type = useEditor((s) => s.type);
  const measure = useEditor((s) => s.measure);
  const selection = useEditor((s) => s.selection);
  const multiEnabled = type.multiSelect ?? Boolean(type.moveNode);
  const dragging = useRef<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [groupDrag, setGroupDrag] = useState<GroupDrag | null>(null);
  // Positionen af en node der trækkes lige nu (rå, før gitter-snap).
  const [dragPosition, setDragPosition] = useState<{ id: string; x: number; y: number } | null>(
    null,
  );

  const shownLayout = useMemo(() => {
    if (!dragPosition || !type.moveNode) return layout;
    const relayout = (d: DiagramDocument) => type.layout(d, { measureText: measure });
    if (groupDrag) {
      // Hele markeringen i én operation og ét layout (typens moveElements).
      const start = groupDrag.origin.get(dragPosition.id);
      if (!start) return layout;
      const moves = shifted(groupDrag.origin, dragPosition.x - start.x, dragPosition.y - start.y);
      try {
        const effect = moveElements(type, { doc, layout, selection }, moves, relayout, '');
        return effect?.command ? relayout(effect.command.apply(doc).doc) : layout;
      } catch {
        return layout;
      }
    }
    const ctx = { doc, layout, selection };
    const effect = type.moveNode(ctx, dragPosition.id, { x: dragPosition.x, y: dragPosition.y });
    if (!effect?.command) return layout;
    try {
      return relayout(effect.command.apply(doc).doc);
    } catch {
      return layout;
    }
  }, [dragPosition, groupDrag, type, doc, layout, selection, measure]);

  const findDropTarget = useCallback(
    (event: { clientX: number; clientY: number }, draggedId: string): string | null => {
      const state = store.getState();
      if (!state.type.dropNode) return null;
      const point = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
      for (const item of state.layout.nodes.values()) {
        if (item.id === draggedId || !contains(item, point.x, point.y)) continue;
        return state.type.dropNode(state.context(), draggedId, item.id) ? item.id : null;
      }
      return null;
    },
    [flow, store],
  );

  const onNodeDragStart = useCallback<OnNodeDrag<FlowNode>>(
    (_event, node) => {
      dragging.current = node.id;
      const state = store.getState();
      if (multiEnabled && state.multi.includes(node.id)) {
        // Hele markeringen flyttes med (kun noder; kanter følger deres ender).
        const origin = new Map<string, Point>();
        for (const id of independentIds(state.type, state.doc, state.multi)) {
          const item = state.layout.nodes.get(id);
          if (item && (state.type.canDrag?.(state.doc, id) ?? false))
            origin.set(id, { x: item.x, y: item.y });
        }
        setGroupDrag({ ids: [...origin.keys()], origin });
      } else {
        setGroupDrag(null);
        state.select(node.id);
      }
    },
    [multiEnabled, store],
  );

  const onNodeDrag = useCallback<OnNodeDrag<FlowNode>>(
    (event, node) => {
      if (groupDrag) return;
      const state = store.getState();
      const target = state.type.dropContainer
        ? state.type.dropContainer(state.context(), node.id, node.position)
        : findDropTarget(clientPoint(event), node.id);
      setDropTarget((current) => (current === target ? current : target));
    },
    [findDropTarget, groupDrag, store],
  );

  const onNodeDragStop = useCallback<OnNodeDrag<FlowNode>>(
    (event, node) => {
      dragging.current = null;
      setDropTarget(null);
      const state = store.getState();
      if (groupDrag) {
        const start = groupDrag.origin.get(node.id);
        if (start) {
          const moves = shifted(
            groupDrag.origin,
            node.position.x - start.x,
            node.position.y - start.y,
          );
          state.moveElements(moves, t('command.move'));
        }
        setGroupDrag(null);
        setDragPosition(null);
        return;
      }
      const target = findDropTarget(clientPoint(event), node.id);
      if (target && state.type.dropNode) {
        state.dispatch(state.type.dropNode(state.context(), node.id, target));
      } else if (state.type.moveNode) {
        state.dispatch(state.type.moveNode(state.context(), node.id, node.position));
      }
      // Uden moveNode kan noder ikke placeres frit: de falder tilbage til layoutet.
      setDragPosition(null);
    },
    [findDropTarget, groupDrag, store],
  );

  /** Positionsændringer fra React Flow: under træk følges den trukne node. */
  const onPositionChange = useCallback((changes: NodeChange<FlowNode>[]) => {
    for (const change of changes) {
      if (change.type === 'position' && change.position && dragging.current === change.id) {
        setDragPosition({ id: change.id, x: change.position.x, y: change.position.y });
      }
    }
  }, []);

  return {
    dragging,
    dropTarget,
    dragPosition,
    shownLayout,
    onNodeDragStart,
    onNodeDrag,
    onNodeDragStop,
    onPositionChange,
  };
}
