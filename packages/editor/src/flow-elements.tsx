// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { ResizeHandles } from './ResizeHandles';
import { memo, useCallback, useMemo } from 'react';
import {
  Handle,
  Position,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  handleKey,
  type DiagramNode,
  type EdgeLayout,
  type NodeLayout,
  type Rect,
  setEdgeData,
} from '@schemawerk/core';
import { useEditor, useEditorStore } from './context';
import { NodeTextEditor } from './NodeTextEditor';
import type { DiagramNodeProps } from './types';
import { t } from './messages';

export interface FlowNodeData extends Record<string, unknown> {
  readonly node: DiagramNode;
  readonly layout: NodeLayout;
  readonly editing: { readonly initialText?: string; readonly focus?: string } | null;
  readonly dropTarget: boolean;
  /** Noden er den ene ende af den markerede relation. */
  readonly related: boolean;
  /** Diagramtypen tillader at trække forbindelser fra noden. */
  readonly connectable: boolean;
  /** Noden er mål for forbindelsen der trækkes; siden hvis forbindelsespunkt lyser op. */
  readonly connectTarget: string | null;
}

export type FlowNode = Node<FlowNodeData, 'diagram'>;

export interface FlowEdgeData extends Record<string, unknown> {
  readonly edge: EdgeLayout;
  readonly edgeType: string;
  readonly editing: { readonly initialText?: string; readonly focus?: string } | null;
}

export type FlowEdge = Edge<FlowEdgeData, 'diagram'>;

/** Bruges hvis en diagramtype mangler en komponent for en nodetype. */
function FallbackNode({
  node,
  layout,
  editing,
  onCommitText,
  onCancelEdit,
  onTabFromEdit,
}: DiagramNodeProps) {
  const font = { size: 14, weight: 400 };
  return (
    <div className="dmx-fallback-node">
      {editing ? (
        <NodeTextEditor
          text={node.text}
          {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
          font={font}
          minWidth={layout.width - 12}
          onCommit={onCommitText}
          onCancel={onCancelEdit}
          onTab={onTabFromEdit}
        />
      ) : (
        node.text
      )}
    </div>
  );
}

const CONNECTOR_SIDES = [
  { id: 'top', position: Position.Top },
  { id: 'right', position: Position.Right },
  { id: 'bottom', position: Position.Bottom },
  { id: 'left', position: Position.Left },
] as const;

function useEditCallbacks(editing: boolean) {
  const store = useEditorStore();
  const knownTypes = useKnownTypes(editing);
  const onCommitText = useCallback((text: string) => store.getState().commitEdit(text), [store]);
  const onCancelEdit = useCallback(() => store.getState().cancelEdit(), [store]);
  const onTabFromEdit = useCallback(
    (text: string) => {
      store.getState().commitEdit(text);
      const next = store.getState();
      next.dispatch(
        handleKey(next.type, next.context(), { key: 'Tab', shift: false, mod: false, alt: false }),
      );
    },
    [store],
  );
  return { onCommitText, onCancelEdit, onTabFromEdit, knownTypes };
}

/** Typenavnene i diagrammet; hentes kun mens noden redigeres, så de andre noder ikke tegnes om. */
function useKnownTypes(editing: boolean): readonly string[] | undefined {
  const type = useEditor((s) => s.type);
  const doc = useEditor((s) => (editing ? s.doc : null));
  return useMemo(() => (doc && type.typeNamesOf ? type.typeNamesOf(doc) : undefined), [doc, type]);
}

function useResize(id: string) {
  const store = useEditorStore();
  return useCallback(
    (bounds: Rect) => {
      const state = store.getState();
      if (!state.type.resizeNode) return;
      state.dispatch(state.type.resizeNode({ ...state.context(), selection: id }, id, bounds));
    },
    [id, store],
  );
}

/**
 * Er elementet markeret? Hvert element abonnerer selv, så et markeringsskift
 * kun tegner de elementer der skifter, ikke hele listen af noder og kanter.
 */
const useIsSelected = (id: string | undefined) =>
  useEditor((s) => id !== undefined && (s.selection === id || s.multi.includes(id)));

/** data-attributter for de tilstande, stilen reagerer på. */
const flags = (data: FlowNodeData) => ({
  'data-drop-target': data.dropTarget ? 'true' : undefined,
  'data-related': data.related ? 'true' : undefined,
});

function DiagramNodeViewImpl({ id, data }: NodeProps<FlowNode>) {
  const Component = useEditor((s) => s.type.nodeComponents[data.node.type]) ?? FallbackNode;
  const isSelected = useIsSelected(id);
  const callbacks = useEditCallbacks(data.editing !== null);

  return (
    <div
      className="dmx-node-shell"
      data-testid="diagram-node"
      data-node-id={id}
      data-node-text={data.node.text}
      data-node-type={data.node.type}
      data-selected={isSelected ? 'true' : undefined}
      data-editing={data.editing ? 'true' : undefined}
      {...flags(data)}
      data-connect-target={data.connectTarget ?? undefined}
      style={{ width: data.layout.width, height: data.layout.height }}
    >
      {data.connectable ? (
        <>
          {/* React Flow kræver et mål-håndtag for at tegne kanter; selve målet for nye
              forbindelser findes ud fra musens afstand (se Canvas). */}
          <Handle
            type="target"
            position={Position.Left}
            className="dmx-handle"
            isConnectable={false}
          />
          {CONNECTOR_SIDES.map((side) => (
            <Handle
              key={side.id}
              id={side.id}
              type="source"
              position={side.position}
              className={`dmx-connector dmx-connector-${side.id}`}
              title={t('node.dragToConnect')}
            />
          ))}
        </>
      ) : (
        <>
          <Handle
            type="target"
            position={Position.Left}
            className="dmx-handle"
            isConnectable={false}
          />
          <Handle
            type="source"
            position={Position.Right}
            className="dmx-handle"
            isConnectable={false}
          />
        </>
      )}
      <Component
        node={data.node}
        layout={data.layout}
        selected={isSelected}
        editing={data.editing}
        dropTarget={data.dropTarget}
        {...callbacks}
        onResize={useResize(id)}
      />
      {isSelected && <ResizeHandles id={id} />}
    </div>
  );
}

export const DiagramNodeView = memo(DiagramNodeViewImpl);

/** Brugerens placering af en relations navn gemmes i dokumentet (ét fortryd-trin). */
function useMoveLabel(edgeId: string | undefined) {
  const store = useEditorStore();
  return useCallback(
    (fraction: number) => {
      if (!edgeId) return;
      const at = Math.round(fraction * 1000) / 1000;
      const command = setEdgeData(edgeId, 'labelAt', at, t('command.moveLabel'));
      store.getState().dispatch({ command, select: edgeId });
    },
    [edgeId, store],
  );
}

function DiagramEdgeViewImpl({ data }: EdgeProps<FlowEdge>) {
  const doc = useEditor((s) => s.doc);
  const edgeType = data?.edgeType;
  const Component = useEditor((s) => (edgeType ? s.type.edgeComponents?.[edgeType] : undefined));
  const { onCommitText, onCancelEdit } = useEditCallbacks(false);
  const store = useEditorStore();
  const edgeId = data?.edge.id;
  const isSelected = useIsSelected(edgeId);
  const onEdit = useCallback(() => {
    if (!edgeId) return;
    const state = store.getState();
    if (state.editing) state.cancelEdit();
    store.getState().select(edgeId);
    store.getState().startEdit(edgeId);
  }, [edgeId, store]);
  const onMoveLabel = useMoveLabel(edgeId);
  const onDelete = useCallback(() => {
    if (!edgeId) return;
    const state = store.getState();
    if (state.editing) state.cancelEdit();
    store.getState().select(edgeId);
    const next = store.getState();
    next.dispatch(
      handleKey(next.type, next.context(), { key: 'Delete', shift: false, mod: false, alt: false }),
    );
  }, [edgeId, store]);
  if (!data) return null;
  if (Component) {
    return (
      <Component
        edge={data.edge}
        doc={doc}
        selected={isSelected}
        editing={data.editing}
        onCommitText={onCommitText}
        onCancelEdit={onCancelEdit}
        onEdit={onEdit}
        onMoveLabel={onMoveLabel}
        onDelete={onDelete}
      />
    );
  }
  const { sourcePoint: s, targetPoint: t } = data.edge;
  const mx = (s.x + t.x) / 2;
  return (
    <path className="dmx-edge" d={`M ${s.x} ${s.y} C ${mx} ${s.y} ${mx} ${t.y} ${t.x} ${t.y}`} />
  );
}

export const DiagramEdgeView = memo(DiagramEdgeViewImpl);

export const nodeTypes = { diagram: DiagramNodeView };
export const edgeTypes = { diagram: DiagramEdgeView };
