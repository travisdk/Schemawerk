import { memo, useCallback } from 'react';
import {
  Handle,
  Position,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { handleKey, type DiagramNode, type EdgeLayout, type NodeLayout } from '@diagrammix/core';
import { useEditor, useEditorStore } from './context';
import { NodeTextEditor } from './NodeTextEditor';
import type { DiagramNodeProps } from './types';

export interface FlowNodeData extends Record<string, unknown> {
  readonly node: DiagramNode;
  readonly layout: NodeLayout;
  readonly isSelected: boolean;
  readonly editing: { readonly initialText?: string } | null;
  readonly dropTarget: boolean;
}

export type FlowNode = Node<FlowNodeData, 'diagram'>;

export interface FlowEdgeData extends Record<string, unknown> {
  readonly edge: EdgeLayout;
  readonly edgeType: string;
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

function DiagramNodeViewImpl({ id, data }: NodeProps<FlowNode>) {
  const store = useEditorStore();
  const Component = useEditor((s) => s.type.nodeComponents[data.node.type]) ?? FallbackNode;

  const onCommitText = useCallback((text: string) => store.getState().commitEdit(text), [store]);
  const onCancelEdit = useCallback(() => store.getState().cancelEdit(), [store]);
  const onTabFromEdit = useCallback(
    (text: string) => {
      const state = store.getState();
      state.commitEdit(text);
      const next = store.getState();
      next.dispatch(
        handleKey(next.type, next.context(), { key: 'Tab', shift: false, mod: false, alt: false }),
      );
    },
    [store],
  );

  return (
    <div
      className="dmx-node-shell"
      data-testid="diagram-node"
      data-node-id={id}
      data-node-text={data.node.text}
      data-selected={data.isSelected ? 'true' : undefined}
      data-editing={data.editing ? 'true' : undefined}
      data-drop-target={data.dropTarget ? 'true' : undefined}
      style={{ width: data.layout.width, height: data.layout.height }}
    >
      <Handle type="target" position={Position.Left} className="dmx-handle" isConnectable={false} />
      <Handle
        type="source"
        position={Position.Right}
        className="dmx-handle"
        isConnectable={false}
      />
      <Component
        node={data.node}
        layout={data.layout}
        selected={data.isSelected}
        editing={data.editing}
        dropTarget={data.dropTarget}
        onCommitText={onCommitText}
        onCancelEdit={onCancelEdit}
        onTabFromEdit={onTabFromEdit}
      />
    </div>
  );
}

export const DiagramNodeView = memo(DiagramNodeViewImpl);

function DiagramEdgeViewImpl({ data }: EdgeProps<FlowEdge>) {
  const doc = useEditor((s) => s.doc);
  const edgeType = data?.edgeType;
  const Component = useEditor((s) => (edgeType ? s.type.edgeComponents?.[edgeType] : undefined));
  if (!data) return null;
  if (Component) return <Component edge={data.edge} doc={doc} />;
  const { sourcePoint: s, targetPoint: t } = data.edge;
  const mx = (s.x + t.x) / 2;
  return (
    <path className="dmx-edge" d={`M ${s.x} ${s.y} C ${mx} ${s.y} ${mx} ${t.y} ${t.x} ${t.y}`} />
  );
}

export const DiagramEdgeView = memo(DiagramEdgeViewImpl);

export const nodeTypes = { diagram: DiagramNodeView };
export const edgeTypes = { diagram: DiagramEdgeView };
