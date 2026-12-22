// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@schemawerk/editor';
import {
  EXTERNAL_NODE,
  FLOW_EDGE,
  FRAME_NODE,
  PORT_NODE,
  PROCESS_NODE,
  STORE_NODE,
} from '../constants';
import { createDfdType } from '../type';
import { FlowEdge } from './FlowEdge';
import { ElementNode, FrameNode, PortNode } from './nodes';
import './dfd.css';

/** Dataflowdiagrammet klar til editoren. */
export const dfdDiagramType: EditorDiagramType = createDfdType(
  {
    [PROCESS_NODE]: ElementNode,
    [STORE_NODE]: ElementNode,
    [EXTERNAL_NODE]: ElementNode,
    [FRAME_NODE]: FrameNode,
    [PORT_NODE]: PortNode,
  },
  { [FLOW_EDGE]: FlowEdge },
);
