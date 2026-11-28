import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ReactFlow, useReactFlow, type NodeChange, type OnNodeDrag } from '@xyflow/react';
import type { LayoutResult, Rect } from '@diagrammix/core';
import { useEditor, useEditorStore } from './context';
import { edgeTypes, nodeTypes, type FlowEdge, type FlowNode } from './flow-elements';
import type { EditingState } from './store';

export interface CanvasHandle {
  fit(animate?: boolean): void;
  zoomIn(): void;
  zoomOut(): void;
  focus(): void;
}

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2.5;
const FIT_MAX_ZOOM = 1.25;

function buildNodes(
  layout: LayoutResult,
  nodesById: ReadonlyMap<string, FlowNode['data']['node']>,
  selection: string | null,
  editing: EditingState | null,
  dropTarget: string | null,
  canDrag: (id: string) => boolean,
): FlowNode[] {
  const result: FlowNode[] = [];
  for (const item of layout.nodes.values()) {
    const node = nodesById.get(item.id);
    if (!node) continue;
    const isEditing = editing?.nodeId === item.id;
    result.push({
      id: item.id,
      type: 'diagram',
      position: { x: item.x, y: item.y },
      width: item.width,
      height: item.height,
      draggable: !isEditing && canDrag(item.id),
      selectable: false,
      connectable: false,
      zIndex: isEditing ? 10 : undefined,
      data: {
        node,
        layout: item,
        isSelected: selection === item.id,
        editing: isEditing
          ? editing.initialText !== undefined
            ? { initialText: editing.initialText }
            : {}
          : null,
        dropTarget: dropTarget === item.id,
      },
    });
  }
  return result;
}

/** Klientkoordinater fra en mus- eller touch-hændelse. */
function clientPoint(event: MouseEvent | TouchEvent): { clientX: number; clientY: number } {
  if ('changedTouches' in event) {
    const touch = event.changedTouches[0] ?? event.touches[0];
    return { clientX: touch?.clientX ?? 0, clientY: touch?.clientY ?? 0 };
  }
  return event;
}

function contains(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

export const Canvas = forwardRef<CanvasHandle>(function Canvas(_props, ref) {
  const store = useEditorStore();
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const wrapper = useRef<HTMLDivElement>(null);
  const layout = useEditor((s) => s.layout);
  const doc = useEditor((s) => s.doc);
  const type = useEditor((s) => s.type);
  const selection = useEditor((s) => s.selection);
  const editing = useEditor((s) => s.editing);
  const loadCount = useEditor((s) => s.loadCount);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const dragging = useRef<string | null>(null);

  const nodesById = useMemo(() => new Map(doc.nodes.map((n) => [n.id, n])), [doc.nodes]);
  const canDrag = useCallback((id: string) => type.canDrag?.(doc, id) ?? false, [type, doc]);
  const built = useMemo(
    () => buildNodes(layout, nodesById, selection, editing, dropTarget, canDrag),
    [layout, nodesById, selection, editing, dropTarget, canDrag],
  );
  // React Flows noder afledes direkte af layoutet under render (ingen ekstra
  // effekt-runde, så et tekstfelt der åbnes er klar med det samme). Kun målte
  // størrelser og positionen af en node der trækkes, holdes som lokal tilstand.
  const [measured, setMeasured] = useState<ReadonlyMap<string, { width: number; height: number }>>(
    () => new Map(),
  );
  const [dragPosition, setDragPosition] = useState<{ id: string; x: number; y: number } | null>(
    null,
  );
  const nodes = useMemo<FlowNode[]>(
    () =>
      built.map((n) => {
        const size = measured.get(n.id);
        const dragged = dragPosition?.id === n.id;
        return size || dragged
          ? {
              ...n,
              ...(size ? { measured: size } : {}),
              ...(dragged
                ? { position: { x: dragPosition.x, y: dragPosition.y }, dragging: true }
                : {}),
            }
          : n;
      }),
    [built, measured, dragPosition],
  );

  const edges = useMemo<FlowEdge[]>(
    () =>
      [...layout.edges.values()].map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: 'diagram',
        selectable: false,
        focusable: false,
        data: { edge, edgeType: doc.edges.find((e) => e.id === edge.id)?.type ?? '' },
      })),
    [layout, doc.edges],
  );

  const onNodesChange = useCallback((changes: NodeChange<FlowNode>[]) => {
    const sizes = changes.filter((c) => c.type === 'dimensions' && c.dimensions);
    if (sizes.length > 0) {
      setMeasured((previous) => {
        let next: Map<string, { width: number; height: number }> | null = null;
        for (const change of sizes) {
          if (change.type !== 'dimensions' || !change.dimensions) continue;
          const old = previous.get(change.id);
          const { width, height } = change.dimensions;
          if (old && old.width === width && old.height === height) continue;
          next ??= new Map(previous);
          next.set(change.id, { width, height });
        }
        return next ?? previous;
      });
    }
    for (const change of changes) {
      if (change.type === 'position' && change.position && dragging.current === change.id) {
        setDragPosition({ id: change.id, x: change.position.x, y: change.position.y });
      }
    }
  }, []);

  const fit = useCallback(
    (animate = true) => {
      const el = wrapper.current;
      const { bounds } = store.getState().layout;
      if (!el || el.clientWidth === 0) return;
      const padding = 48;
      const zoom = Math.min(
        FIT_MAX_ZOOM,
        Math.max(
          MIN_ZOOM,
          Math.min(
            (el.clientWidth - padding * 2) / Math.max(bounds.width, 1),
            (el.clientHeight - padding * 2) / Math.max(bounds.height, 1),
          ),
        ),
      );
      const cx = bounds.x + bounds.width / 2;
      const cy = bounds.y + bounds.height / 2;
      void flow.setViewport(
        { x: el.clientWidth / 2 - cx * zoom, y: el.clientHeight / 2 - cy * zoom, zoom },
        animate ? { duration: 250 } : undefined,
      );
    },
    [flow, store],
  );

  useImperativeHandle(
    ref,
    () => ({
      fit,
      zoomIn: () => void flow.zoomIn({ duration: 150 }),
      zoomOut: () => void flow.zoomOut({ duration: 150 }),
      focus: () => wrapper.current?.focus({ preventScroll: true }),
    }),
    [fit, flow],
  );

  // Tilpas til skærm når et nyt dokument indlæses.
  useEffect(() => {
    const id = requestAnimationFrame(() => fit(false));
    return () => cancelAnimationFrame(id);
  }, [loadCount, fit]);

  // Hold den valgte node synlig, når der navigeres med tastaturet.
  useEffect(() => {
    const el = wrapper.current;
    const item = selection ? layout.nodes.get(selection) : undefined;
    if (!el || !item || dragging.current) return;
    const { x, y, zoom } = flow.getViewport();
    const margin = 40;
    const left = item.x * zoom + x;
    const top = item.y * zoom + y;
    const right = left + item.width * zoom;
    const bottom = top + item.height * zoom;
    if (
      left >= margin &&
      top >= margin &&
      right <= el.clientWidth - margin &&
      bottom <= el.clientHeight - margin
    )
      return;
    void flow.setCenter(item.x + item.width / 2, item.y + item.height / 2, { zoom, duration: 200 });
  }, [selection, layout, flow]);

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
      store.getState().select(node.id);
    },
    [store],
  );

  const onNodeDrag = useCallback<OnNodeDrag<FlowNode>>(
    (event, node) => {
      const target = findDropTarget(clientPoint(event), node.id);
      setDropTarget((current) => (current === target ? current : target));
    },
    [findDropTarget],
  );

  const onNodeDragStop = useCallback<OnNodeDrag<FlowNode>>(
    (event, node) => {
      const target = findDropTarget(clientPoint(event), node.id);
      dragging.current = null;
      setDropTarget(null);
      const state = store.getState();
      if (target && state.type.dropNode) {
        state.dispatch(state.type.dropNode(state.context(), node.id, target));
      }
      // Noder kan ikke placeres frit: alt falder tilbage til layoutets positioner.
      setDragPosition(null);
    },
    [findDropTarget, store],
  );

  return (
    <div className="dmx-canvas" ref={wrapper} tabIndex={-1} data-testid="canvas">
      <ReactFlow<FlowNode, FlowEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(_e, node) => store.getState().select(node.id)}
        onNodeDoubleClick={(_e, node) => store.getState().startEdit(node.id)}
        onPaneClick={() => store.getState().select(null)}
        onNodeDragStart={onNodeDragStart}
        onNodeDrag={onNodeDrag}
        onNodeDragStop={onNodeDragStop}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        selectNodesOnDrag={false}
        nodeDragThreshold={4}
        deleteKeyCode={null}
        selectionKeyCode={null}
        multiSelectionKeyCode={null}
        zoomActivationKeyCode={null}
        panActivationKeyCode={null}
        disableKeyboardA11y
        zoomOnDoubleClick={false}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        colorMode="system"
        proOptions={{ hideAttribution: true }}
      />
    </div>
  );
});
