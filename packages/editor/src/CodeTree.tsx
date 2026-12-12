// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useRef } from 'react';
import type { TreeNode } from './code-tree';
import { t } from './messages';

interface Props {
  readonly nodes: readonly TreeNode[];
  onToggle(id: string, on: boolean): void;
}

function Branch({ node, onToggle }: { readonly node: TreeNode; onToggle: Props['onToggle'] }) {
  const box = useRef<HTMLInputElement>(null);
  const some = node.selected > 0 && node.selected < node.total;
  useEffect(() => {
    if (box.current) box.current.indeterminate = some;
  }, [some]);
  return (
    <li>
      <label>
        <input
          ref={box}
          type="checkbox"
          aria-label={node.id}
          checked={node.total > 0 && node.selected === node.total}
          onChange={() => onToggle(node.id, node.selected < node.total)}
        />
        {node.label} ({node.selected}/{node.total})
      </label>
      {node.children.length > 0 && <CodeTreeList nodes={node.children} onToggle={onToggle} />}
    </li>
  );
}

function CodeTreeList({ nodes, onToggle }: Props) {
  return (
    <ul>
      {nodes.map((node) => (
        <Branch key={node.id} node={node} onToggle={onToggle} />
      ))}
    </ul>
  );
}

/** Træet med afkrydsning og antal valgte typer pr. gren. */
export function CodeTree(props: Props) {
  return (
    <fieldset className="dmx-code-fieldset dmx-code-tree" data-testid="code-tree">
      <legend>{t('code.tree')}</legend>
      <CodeTreeList {...props} />
    </fieldset>
  );
}
