// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useReactFlow, type ConnectionLineComponentProps } from '@xyflow/react';
import { findConnectTarget, type ConnectTarget } from './connect-target';
import { useEditorStore } from './context';
import type { FlowEdge, FlowNode } from './flow-elements';
import { clientPoint } from './canvas-nodes';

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

/** Træk af en forbindelse fra en node til en anden: målet snapper og oprettes ved slip. */
export function useConnectDrag() {
  const store = useEditorStore();
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const [connecting, setConnecting] = useState(false);
  // Målet for en forbindelse der trækkes lige nu (nærmeste node og forbindelsespunkt).
  const [connectTarget, setConnectTarget] = useState<ConnectTarget | null>(null);
  const connectSource = useRef<string | null>(null);
  const connectTargetRef = useRef<ConnectTarget | null>(null);
  const [ConnectionLine] = useState(() => makeConnectionLine(connectTargetRef));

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

  const onConnectStart = useCallback((_e: unknown, params: { nodeId: string | null }) => {
    connectSource.current = params.nodeId;
    setConnecting(true);
  }, []);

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

  return { connecting, connectTarget, ConnectionLine, onConnectStart, onConnectEnd };
}
