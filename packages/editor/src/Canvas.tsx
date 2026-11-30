// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  useReactFlow,
  type ConnectionLineComponentProps,
  type NodeChange,
  type OnNodeDrag,
  type Viewport,
} from '@xyflow/react';
import {
  moveElements,
  type DiagramDocument,
  type LayoutResult,
  type Point,
  type Rect,
} from '@schemawerk/core';
import { independentIds, shifted } from './group';
import { findConnectTarget, type ConnectTarget } from './connect-target';
import { useEditor, useEditorStore } from './context';
import { edgeTypes, nodeTypes, type FlowEdge, type FlowNode } from './flow-elements';
import type { EditingState } from './store';
import { t } from './messages';
import { isMac } from './platform-keys';
import { usePreferences } from './preferences';

/** Hvad der blev højreklikket på, og hvor. */
export interface ContextTarget {
  readonly kind: 'node' | 'edge' | 'pane';
  readonly id: string | null;
  readonly clientX: number;
  readonly clientY: number;
  /** Punktet i diagramkoordinater. */
  readonly point: Point;
}

export interface CanvasProps {
  onContextMenu?(target: ContextTarget): void;
}

export interface CanvasHandle {
  /** Et elements midte i klientkoordinater (fx til at åbne en menu med tastaturet). */
  clientPointOf(id: string): { x: number; y: number } | null;
  /** Lærredets midte i klientkoordinater og diagramkoordinater. */
  center(): { client: { x: number; y: number }; point: Point } | null;
  fit(animate?: boolean): void;
  zoomIn(): void;
  zoomOut(): void;
  focus(): void;
}

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2.5;
const FIT_MAX_ZOOM = 1.25;
/** Tilpas til skærm runder zoom ned til hele trin, så teksten ikke skaleres med skæve faktorer. */
const FIT_ZOOM_STEP = 0.05;

/**
 * Lærredets forskydning på hele pixel: tekst der ligger forskudt en brøkdel
 * af en pixel, tegnes sløret (især i WebKit, som Tauri bruger).
 */
const crisp = (viewport: Viewport): Viewport => ({
  x: Math.round(viewport.x),
  y: Math.round(viewport.y),
  zoom: viewport.zoom,
});

function editingFor(id: string, editing: EditingState | null) {
  if (editing?.nodeId !== id) return null;
  return editing.initialText !== undefined ? { initialText: editing.initialText } : {};
}

function buildNodes(
  layout: LayoutResult,
  doc: DiagramDocument,
  editing: EditingState | null,
  dropTarget: string | null,
  canDrag: (id: string) => boolean,
  connectable: boolean,
  connectTarget: ConnectTarget | null,
): FlowNode[] {
  const nodesById = new Map(doc.nodes.map((n) => [n.id, n]));
  const result: FlowNode[] = [];
  for (const item of layout.nodes.values()) {
    const node = nodesById.get(item.id);
    if (!node) continue;
    const isEditing = editing?.nodeId === item.id;
    const nodeConnectable = connectable && item.connectable !== false;
    result.push({
      id: item.id,
      type: 'diagram',
      position: { x: item.x, y: item.y },
      width: item.width,
      height: item.height,
      draggable: !isEditing && canDrag(item.id),
      selectable: false,
      connectable: nodeConnectable,
      zIndex: isEditing ? 10 : item.zIndex,
      ...(item.passThrough ? { className: 'dmx-pass-through' } : {}),
      data: {
        node,
        layout: item,
        editing: editingFor(item.id, editing),
        dropTarget: dropTarget === item.id,
        connectable: nodeConnectable,
        connectTarget: connectTarget?.nodeId === item.id ? connectTarget.side : null,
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

function MarqueeBox({
  marquee,
  wrapper,
}: {
  marquee: { x0: number; y0: number; x1: number; y1: number };
  wrapper: HTMLElement | null;
}) {
  const origin = wrapper?.getBoundingClientRect() ?? { left: 0, top: 0 };
  return (
    <div
      className="dmx-marquee"
      data-testid="marquee"
      style={{
        left: Math.min(marquee.x0, marquee.x1) - origin.left,
        top: Math.min(marquee.y0, marquee.y1) - origin.top,
        width: Math.abs(marquee.x1 - marquee.x0),
        height: Math.abs(marquee.y1 - marquee.y0),
      }}
    />
  );
}

/** Afstand (skærmpixel) fra en node hvor den stadig fanger en ny forbindelse. */
const CONNECT_MARGIN = 40;

/** Forbindelseslinjen under træk; snapper til det oplyste forbindelsespunkt. */
function makeConnectionLine(snap: { current: ConnectTarget | null }) {
  return function ConnectionLine({ fromX, fromY, toX, toY }: ConnectionLineComponentProps) {
    const end = snap.current?.point ?? { x: toX, y: toY };
    return (
      <path className="react-flow__connection-path" d={`M ${fromX} ${fromY} L ${end.x} ${end.y}`} />
    );
  };
}

function contains(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

export const Canvas = forwardRef<CanvasHandle, CanvasProps>(function Canvas(props, ref) {
  const { onContextMenu } = props;
  const store = useEditorStore();
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const wrapper = useRef<HTMLDivElement>(null);
  const layout = useEditor((s) => s.layout);
  const doc = useEditor((s) => s.doc);
  const preferences = usePreferences();
  const type = useEditor((s) => s.type);
  const measure = useEditor((s) => s.measure);
  const selection = useEditor((s) => s.selection);
  const editing = useEditor((s) => s.editing);
  const loadCount = useEditor((s) => s.loadCount);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  // Målet for en forbindelse der trækkes lige nu (nærmeste node og forbindelsespunkt).
  const [connectTarget, setConnectTarget] = useState<ConnectTarget | null>(null);
  const connectSource = useRef<string | null>(null);
  const connectTargetRef = useRef<ConnectTarget | null>(null);
  const [ConnectionLine] = useState(() => makeConnectionLine(connectTargetRef));
  const dragging = useRef<string | null>(null);
  const freeform = Boolean(type.moveNode);
  // Flere elementer kan markeres og flyttes samlet (frit placerede diagrammer).
  const multiEnabled = type.multiSelect ?? freeform;
  // Flere markerede noder der trækkes samlet: deres startpositioner.
  const [groupDrag, setGroupDrag] = useState<{
    readonly ids: readonly string[];
    readonly origin: ReadonlyMap<string, Point>;
  } | null>(null);
  // Markeringsfirkant (klientkoordinater) mens der trækkes på den tomme flade.
  const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(
    null,
  );
  const connectable = Boolean(type.connect);
  const edgesSelectable = Boolean(type.connectionKinds);

  // Positionen af en node der trækkes lige nu (rå, før gitter-snap).
  const [dragPosition, setDragPosition] = useState<{ id: string; x: number; y: number } | null>(
    null,
  );

  // Ved frit placerede diagrammer vises et forhåndslayout under træk, så
  // kanter følger med og noden snapper til gitteret undervejs.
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

  const canDrag = useCallback((id: string) => type.canDrag?.(doc, id) ?? false, [type, doc]);
  const built = useMemo(
    () => buildNodes(shownLayout, doc, editing, dropTarget, canDrag, connectable, connectTarget),
    [shownLayout, doc, editing, dropTarget, canDrag, connectable, connectTarget],
  );

  // React Flows noder afledes direkte af layoutet under render (ingen ekstra
  // effekt-runde, så et tekstfelt der åbnes er klar med det samme). Kun målte
  // størrelser og positionen af en node der trækkes, holdes som lokal tilstand.
  const [measured, setMeasured] = useState<ReadonlyMap<string, { width: number; height: number }>>(
    () => new Map(),
  );
  const nodes = useMemo<FlowNode[]>(
    () =>
      built.map((n) => {
        const size = measured.get(n.id);
        // Træstrukturer (mind map) viser den rå trækposition; frie diagrammer bruger forhåndslayoutet.
        const dragged = !freeform && dragPosition?.id === n.id;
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
    [built, measured, dragPosition, freeform],
  );

  const edgeTypeById = useMemo(() => new Map(doc.edges.map((e) => [e.id, e.type])), [doc.edges]);
  const edges = useMemo<FlowEdge[]>(
    () =>
      [...shownLayout.edges.values()].map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: 'diagram',
        selectable: false,
        focusable: false,
        zIndex: editing?.nodeId === edge.id ? 10 : edge.zIndex,
        data: {
          edge,
          edgeType: edgeTypeById.get(edge.id) ?? '',
          editing: editingFor(edge.id, editing),
        },
      })),
    [shownLayout, edgeTypeById, editing],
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

  const updateViewport = useCallback(
    (viewport: Viewport) => {
      const el = wrapper.current;
      if (!el || el.clientWidth === 0) return;
      const { x, y, zoom } = viewport;
      store.getState().setViewport({
        x: -x / zoom,
        y: -y / zoom,
        width: el.clientWidth / zoom,
        height: el.clientHeight / zoom,
      });
    },
    [store],
  );

  const fit = useCallback(
    (animate = true) => {
      const el = wrapper.current;
      const { bounds } = store.getState().layout;
      if (!el || el.clientWidth === 0) return;
      const padding = 48;
      const exact = Math.min(
        (el.clientWidth - padding * 2) / Math.max(bounds.width, 1),
        (el.clientHeight - padding * 2) / Math.max(bounds.height, 1),
      );
      const stepped = Math.floor(exact / FIT_ZOOM_STEP + 1e-9) * FIT_ZOOM_STEP;
      const zoom = Math.min(FIT_MAX_ZOOM, Math.max(MIN_ZOOM, stepped || exact));
      const cx = bounds.x + bounds.width / 2;
      const cy = bounds.y + bounds.height / 2;
      const viewport = crisp({
        x: el.clientWidth / 2 - cx * zoom,
        y: el.clientHeight / 2 - cy * zoom,
        zoom,
      });
      void flow.setViewport(viewport, animate ? { duration: 250 } : undefined);
      updateViewport(viewport);
    },
    [flow, store, updateViewport],
  );

  useImperativeHandle(
    ref,
    () => ({
      clientPointOf: (id: string) => {
        const state = store.getState();
        const node = state.layout.nodes.get(id);
        const edge = state.layout.edges.get(id);
        const p = node
          ? { x: node.x + node.width / 2, y: node.y + node.height / 2 }
          : edge
            ? {
                x: (edge.sourcePoint.x + edge.targetPoint.x) / 2,
                y: (edge.sourcePoint.y + edge.targetPoint.y) / 2,
              }
            : null;
        return p ? flow.flowToScreenPosition(p) : null;
      },
      center: () => {
        const el = wrapper.current?.getBoundingClientRect();
        if (!el) return null;
        const client = { x: el.left + el.width / 2, y: el.top + el.height / 2 };
        return { client, point: flow.screenToFlowPosition(client) };
      },
      fit,
      zoomIn: () => void flow.zoomIn({ duration: 150 }),
      zoomOut: () => void flow.zoomOut({ duration: 150 }),
      focus: () => wrapper.current?.focus({ preventScroll: true }),
    }),
    [fit, flow, store],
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

  /** Højreklik: elementet markeres (en flervalgsmarkering bevares), og menuen åbnes. */
  const openContextMenu = useCallback(
    (event: ReactMouseEvent, kind: ContextTarget['kind'], id: string | null) => {
      event.preventDefault();
      if (!onContextMenu) return;
      const state = store.getState();
      if (state.editing) return;
      if (id) {
        if (!state.multi.includes(id) && state.selection !== id) state.select(id);
      } else {
        state.select(null);
      }
      onContextMenu({
        kind,
        id,
        clientX: event.clientX,
        clientY: event.clientY,
        point: flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }),
      });
    },
    [flow, onContextMenu, store],
  );

  // Markeringsfirkant: træk på den tomme flade markerer de noder der ligger helt inden for.
  const onPointerDown = useCallback(
    (event: ReactPointerEvent) => {
      if (!multiEnabled || event.button !== 0) return;
      // Kun selve den tomme flade (noder og kanter ligger også inde i .react-flow__pane).
      if (
        !(event.target instanceof Element) ||
        !event.target.classList.contains('react-flow__pane')
      )
        return;
      if (store.getState().editing) return;
      const additive = event.shiftKey || event.ctrlKey || event.metaKey;
      const x0 = event.clientX;
      const y0 = event.clientY;
      let moved = false;
      const onMove = (e: PointerEvent) => {
        if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 4) return;
        moved = true;
        setMarquee({ x0, y0, x1: e.clientX, y1: e.clientY });
      };
      const onUp = (e: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setMarquee(null);
        if (!moved) {
          // Klik på den tomme flade (React Flow melder det ikke, når venstre træk ikke panorerer).
          if (!additive) store.getState().select(null);
          return;
        }
        const a = flow.screenToFlowPosition({
          x: Math.min(x0, e.clientX),
          y: Math.min(y0, e.clientY),
        });
        const b = flow.screenToFlowPosition({
          x: Math.max(x0, e.clientX),
          y: Math.max(y0, e.clientY),
        });
        const state = store.getState();
        const inside = [...state.layout.nodes.values()]
          .filter((n) => n.x >= a.x && n.y >= a.y && n.x + n.width <= b.x && n.y + n.height <= b.y)
          .map((n) => n.id);
        const base = additive
          ? state.multi.length > 0
            ? state.multi
            : state.selection
              ? [state.selection]
              : []
          : [];
        state.selectMany([...new Set([...base, ...inside])]);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [flow, multiEnabled, store],
  );

  /** Finder målet ud fra musens position (klientkoordinater) og den valgte relationstype. */
  const updateConnectTarget = useCallback(
    (clientX: number, clientY: number) => {
      const source = connectSource.current;
      const state = store.getState();
      const kind = state.connectionKind ?? state.type.connectionKinds?.[0]?.id;
      let target: ConnectTarget | null = null;
      if (source && state.type.connect && kind) {
        const pointer = flow.screenToFlowPosition({ x: clientX, y: clientY });
        const ctx = state.context();
        // Diagramtypen afgør hvad der må forbindes (fx løkker i tilstandsdiagrammer).
        target = findConnectTarget(
          state.layout.nodes.values(),
          pointer,
          CONNECT_MARGIN / flow.getZoom(),
          (id) => state.type.connect?.(ctx, source, id, kind) != null,
        );
      }
      const previous = connectTargetRef.current;
      if (previous?.nodeId === target?.nodeId && previous?.side === target?.side) return;
      connectTargetRef.current = target;
      setConnectTarget(target);
    },
    [flow, store],
  );

  // Følg musen mens en forbindelse trækkes.
  useEffect(() => {
    if (!connecting) return;
    const onMove = (e: PointerEvent) => updateConnectTarget(e.clientX, e.clientY);
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, [connecting, updateConnectTarget]);

  const onConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent) => {
      const { clientX, clientY } = clientPoint(event);
      updateConnectTarget(clientX, clientY);
      const source = connectSource.current;
      const target = connectTargetRef.current;
      connectSource.current = null;
      connectTargetRef.current = null;
      setConnectTarget(null);
      setConnecting(false);
      const state = store.getState();
      const kind = state.connectionKind ?? state.type.connectionKinds?.[0]?.id;
      if (!source || !target || !state.type.connect || !kind) return;
      state.dispatch(state.type.connect(state.context(), source, target.nodeId, kind));
    },
    [store, updateConnectTarget],
  );

  const onDoubleClick = useCallback(
    (event: ReactMouseEvent) => {
      const state = store.getState();
      if (!state.type.createAt || state.editing) return;
      if (!(event.target instanceof Element) || !event.target.closest('.react-flow__pane')) return;
      const point = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
      state.dispatch(state.type.createAt(state.context(), point));
    },
    [flow, store],
  );

  return (
    <div
      className={connecting ? 'dmx-canvas dmx-connecting' : 'dmx-canvas'}
      ref={wrapper}
      tabIndex={-1}
      data-testid="canvas"
      onDoubleClick={onDoubleClick}
      onPointerDown={onPointerDown}
      // Ingen browser-kontekstmenu på lærredet (fx på forbindelsesprikkerne).
      onContextMenu={(e) => e.preventDefault()}
    >
      <ReactFlow<FlowNode, FlowEdge>
        nodes={nodes}
        edges={edges}
        // Kun elementer i (eller nær) det synlige udsnit tegnes; vigtigt for store diagrammer.
        onlyRenderVisibleElements
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(e, node) => {
          const state = store.getState();
          if (multiEnabled && (e.shiftKey || e.ctrlKey || e.metaKey)) state.toggleSelect(node.id);
          else state.select(node.id);
        }}
        onNodeDoubleClick={(_e, node) => store.getState().startEdit(node.id)}
        onEdgeClick={
          edgesSelectable
            ? (e, edge) => {
                const state = store.getState();
                if (multiEnabled && (e.shiftKey || e.ctrlKey || e.metaKey))
                  state.toggleSelect(edge.id);
                else state.select(edge.id);
              }
            : undefined
        }
        onEdgeDoubleClick={
          edgesSelectable ? (_e, edge) => store.getState().startEdit(edge.id) : undefined
        }
        onNodeContextMenu={(e, node) => openContextMenu(e, 'node', node.id)}
        onEdgeContextMenu={
          edgesSelectable ? (e, edge) => openContextMenu(e, 'edge', edge.id) : undefined
        }
        onPaneContextMenu={(e) => openContextMenu(e as ReactMouseEvent, 'pane', null)}
        onPaneClick={multiEnabled ? undefined : () => store.getState().select(null)}
        onNodeDragStart={onNodeDragStart}
        onNodeDrag={onNodeDrag}
        onNodeDragStop={onNodeDragStop}
        onConnectStart={(_e, params) => {
          connectSource.current = params.nodeId;
          setConnecting(true);
        }}
        onConnectEnd={onConnectEnd}
        connectionLineComponent={ConnectionLine}
        onInit={(instance) => updateViewport(instance.getViewport())}
        onMoveEnd={(_e, viewport) => {
          // Efter panorering og zoom: læg lærredet på hele pixel, så teksten er skarp, men
          // kun hvis det står stille (en anden bevægelse, fx Tilpas, må ikke afbrydes).
          const now = flow.getViewport();
          const settled =
            now.x === viewport.x && now.y === viewport.y && now.zoom === viewport.zoom;
          const snapped = crisp(viewport);
          const moved = snapped.x !== viewport.x || snapped.y !== viewport.y;
          if (settled && moved) void flow.setViewport(snapped);
          updateViewport(settled ? snapped : viewport);
        }}
        nodesConnectable={connectable}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        selectNodesOnDrag={false}
        nodeDragThreshold={4}
        connectionRadius={0}
        deleteKeyCode={null}
        selectionKeyCode={null}
        multiSelectionKeyCode={null}
        zoomActivationKeyCode={multiEnabled ? (isMac ? 'Meta' : 'Control') : null}
        panActivationKeyCode={null}
        // Med flervalg: venstre træk på tom flade markerer; panorér med midterknap eller hjul
        // (højreklik åbner menuen).
        panOnDrag={multiEnabled ? [1] : true}
        panOnScroll={multiEnabled}
        zoomOnScroll={!multiEnabled}
        disableKeyboardA11y
        zoomOnDoubleClick={false}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        colorMode={preferences.theme}
        proOptions={{ hideAttribution: true }}
      >
        {/* Diskret prikgitter, der følger med ved panorering og zoom. */}
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} color="var(--dmx-grid)" />
      </ReactFlow>
      {marquee && <MarqueeBox marquee={marquee} wrapper={wrapper.current} />}
    </div>
  );
});
