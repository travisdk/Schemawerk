// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useCallback, useMemo } from 'react';
import type { LayoutResult } from '@schemawerk/core';
import { buildNodes, relatedEnds } from './canvas-nodes';
import type { ConnectTarget } from './connect-target';
import { useEditor } from './context';

interface BuiltNodesInput {
  readonly layout: LayoutResult;
  readonly dropTarget: string | null;
  readonly connectable: boolean;
  readonly connectTarget: ConnectTarget | null;
}

/** React Flows noder for det viste layout; genopbygges kun, når noget af det de afhænger af ændres. */
export function useBuiltNodes({ layout, dropTarget, connectable, connectTarget }: BuiltNodesInput) {
  const doc = useEditor((s) => s.doc);
  const type = useEditor((s) => s.type);
  const editing = useEditor((s) => s.editing);
  const related = useEditor(relatedEnds);
  const canDrag = useCallback((id: string) => type.canDrag?.(doc, id) ?? false, [type, doc]);
  return useMemo(
    () =>
      buildNodes(
        layout,
        doc,
        editing,
        dropTarget,
        canDrag,
        connectable,
        connectTarget,
        related.split('|'),
      ),
    [layout, doc, editing, dropTarget, canDrag, connectable, connectTarget, related],
  );
}
