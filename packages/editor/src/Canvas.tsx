// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  useReactFlow,
  type NodeChange,
} from '@xyflow/react';
import { useEditor, useEditorStore } from './context';
import { edgeTypes, nodeTypes, type FlowEdge, type FlowNode } from './flow-elements';
import { isMac } from './platform-keys';
import { usePreferences } from './preferences';
import { buildNodes, editingFor } from './canvas-nodes';
import { MarqueeBox } from './Marquee';
import type { CanvasHandle, CanvasProps, ContextTarget } from './canvas-types';
import { useConnectDrag } from './useConnectDrag';
import { useDragPreview } from './useDragPreview';
import { useMarquee } from './useMarquee';
import { MAX_ZOOM, MIN_ZOOM, useViewport } from './useViewport';

export type { CanvasHandle, CanvasProps, ContextTarget } from './canvas-types';

/**
 * Lærredet: samler forhåndsvisning under træk, markeringsfirkant, forbindelser og udsnit.
 * Ny funktion placeres i en hook (se CLAUDE.md), ikke her.
 */
export const Canvas = forwardRef<CanvasHandle, CanvasProps>(function Canvas(props, ref) {
  const { onContextMenu } = props;
  const store = useEditorStore();
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const doc = useEditor((s) => s.doc);
  const preferences = usePreferences();
  const type = useEditor((s) => s.type);
  const editing = useEditor((s) => s.editing);
  const drag = useDragPreview();
  const connect = useConnectDrag();
  const viewport = useViewport(drag.dragging);
  const freeform = Boolean(type.moveNode);
  const multiEnabled = type.multiSelect ?? freeform;
  const marquee = useMarquee(multiEnabled);
  const connectable = Boolean(type.connect);
  const edgesSelectable = Boolean(type.connectionKinds);
  useImperativeHandle(ref, () => viewport.handle, [viewport.handle]);

  const canDrag = useCallback((id: string) => type.canDrag?.(doc, id) ?? false, [type, doc]);
  const built = useMemo(
    () =>
      buildNodes(
        drag.shownLayout,
        doc,
        editing,
        drag.dropTarget,
        canDrag,
        connectable,
        connect.connectTarget,
      ),
    [drag.shownLayout, doc, editing, drag.dropTarget, canDrag, connectable, connect.connectTarget],
  );

  // React Flows noder afledes direkte af layoutet under render (ingen ekstra effekt-runde, så et
  // tekstfelt der åbnes er klar med det samme). Kun målte størrelser holdes som lokal tilstand.
  const [measured, setMeasured] = useState<ReadonlyMap<string, { width: number; height: number }>>(
    () => new Map(),
  );
  const { dragPosition } = drag;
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
      [...drag.shownLayout.edges.values()].map((edge) => ({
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
    [drag.shownLayout, edgeTypeById, editing],
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<FlowNode>[]) => {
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
      drag.onPositionChange(changes);
    },
    [drag],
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
      className={connect.connecting ? 'dmx-canvas dmx-connecting' : 'dmx-canvas'}
      ref={viewport.wrapper}
      tabIndex={-1}
      data-testid="canvas"
      onDoubleClick={onDoubleClick}
      onPointerDown={marquee.onPointerDown}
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
        onNodeDragStart={drag.onNodeDragStart}
        onNodeDrag={drag.onNodeDrag}
        onNodeDragStop={drag.onNodeDragStop}
        onConnectStart={connect.onConnectStart}
        onConnectEnd={connect.onConnectEnd}
        connectionLineComponent={connect.ConnectionLine}
        onInit={(instance) => viewport.updateViewport(instance.getViewport())}
        onMoveEnd={viewport.onMoveEnd}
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
      {marquee.marquee && (
        <MarqueeBox marquee={marquee.marquee} wrapper={viewport.wrapper.current} />
      )}
    </div>
  );
});
