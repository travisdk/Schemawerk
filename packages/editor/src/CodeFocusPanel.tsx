// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeFilter, CodeOutline } from '@schemawerk/core';
import { CodeAroundFields } from './CodeAroundFields';
import { CodeFocusChoice } from './CodeFocusChoice';
import { CodeRoleList } from './CodeRoleList';
import { CodeTree } from './CodeTree';
import { buildTree, toggleBranch } from './code-tree';
import { t } from './messages';

/** Klassediagrammets udvælgelse: fokus, udeladte grupper, træet og relationsled. */
export function CodeFocusPanel({
  outline,
  filter,
  hasDbContext,
  onChange,
}: {
  readonly outline: CodeOutline;
  readonly filter: CodeFilter;
  readonly hasDbContext: boolean;
  onChange(filter: CodeFilter): void;
}) {
  const focus = filter.focus ?? 'domain';
  const count = outline.types.filter((type) => type.selected).length;
  return (
    <div className="dmx-code-options">
      <CodeFocusChoice
        filter={filter}
        projects={outline.projects}
        hasDbContext={hasDbContext}
        onChange={onChange}
      />
      <p className="dmx-dialog-text" role="status" data-testid="code-count">
        {t('code.count', { count, total: outline.types.length })}
      </p>
      <CodeTree
        nodes={buildTree(outline.types)}
        onToggle={(id, on) => onChange(toggleBranch(filter, id, on))}
      />
      {(focus === 'domain' || focus === 'projects') && (
        <CodeRoleList types={outline.types} filter={filter} onChange={onChange} />
      )}
      <CodeAroundFields
        filter={filter}
        types={outline.types.map((type) => type.name)}
        onChange={onChange}
      />
    </div>
  );
}
