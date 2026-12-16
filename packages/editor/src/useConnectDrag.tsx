// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useReactFlow, type ConnectionLineComponentProps } from '@xyflow/react';
import { findConnectTarget, type ConnectTarget } from './connect-target';
import { useEditorStore } from './context';
import type { FlowEdge, FlowNode } from './flow-elements';
import { clientPoint } from './canvas-nodes';
import type { ContextTarget } from './canvas-types';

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

/** Så langt musen skal være flyttet, før et slip på tom plads tæller som et træk og ikke et klik. */
const DROP_DISTANCE = 30;

type ScreenPoint = ReturnType<typeof clientPoint>;

/** Om slippet er et træk, der ender på lærredet og ikke oven på en node. */
function droppedOnEmpty(from: ScreenPoint | null, to: ScreenPoint): boolean {
  if (!from) return false;
  if (Math.hypot(to.clientX - from.clientX, to.clientY - from.clientY) < DROP_DISTANCE)
    return false;
  const hit = document.elementFromPoint(to.clientX, to.clientY);
  return Boolean(hit?.closest('.react-flow__pane') && !hit.closest('.react-flow__node'));
}

/** Målet for den forbindelse der trækkes lige nu: nærmeste node og forbindelsespunkt, fulgt med musen. */
function useConnectTarget() {
  const store = useEditorStore();
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const [connecting, setConnecting] = useState(false);
  const [connectTarget, setConnectTarget] = useState<ConnectTarget | null>(null);
  const connectSource = useRef<string | null>(null);
  const connectTargetRef = useRef<ConnectTarget | null>(null);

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

  return {
    connecting,
    setConnecting,
    connectTarget,
    setConnectTarget,
    connectSource,
    connectTargetRef,
    updateConnectTarget,
  };
}

/** Træk af en forbindelse fra en node til en anden: målet snapper og oprettes ved slip. */
export function useConnectDrag(openMenu?: (target: ContextTarget) => void) {
  const store = useEditorStore();
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const target = useConnectTarget();
  const { connecting, setConnecting, connectTarget, setConnectTarget } = target;
  const { connectSource, connectTargetRef, updateConnectTarget } = target;
  const start = useRef<ScreenPoint | null>(null);
  const [ConnectionLine] = useState(() => makeConnectionLine(connectTargetRef));

  const onConnectStart = useCallback(
    (event: MouseEvent | TouchEvent | ReactPointerEvent, params: { nodeId: string | null }) => {
      connectSource.current = params.nodeId;
      start.current = clientPoint(event as MouseEvent);
      setConnecting(true);
    },
    [connectSource, setConnecting],
  );

  const onConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent) => {
      const { clientX, clientY } = clientPoint(event);
      updateConnectTarget(clientX, clientY);
      const source = connectSource.current;
      const hit = connectTargetRef.current;
      connectSource.current = null;
      connectTargetRef.current = null;
      setConnectTarget(null);
      setConnecting(false);
      const state = store.getState();
      const kind = state.connectionKind ?? state.type.connectionKinds?.[0]?.id;
      if (!source || !state.type.connect || !kind) return;
      if (hit) {
        state.dispatch(state.type.connect(state.context(), source, hit.nodeId, kind));
      } else if (state.type.dropChoices && droppedOnEmpty(start.current, { clientX, clientY })) {
        const point = flow.screenToFlowPosition({ x: clientX, y: clientY });
        openMenu?.({ kind: 'drop', id: source, clientX, clientY, point });
      }
    },
    [
      flow,
      openMenu,
      store,
      updateConnectTarget,
      connectSource,
      connectTargetRef,
      setConnecting,
      setConnectTarget,
    ],
  );

  return { connecting, connectTarget, ConnectionLine, onConnectStart, onConnectEnd };
}
