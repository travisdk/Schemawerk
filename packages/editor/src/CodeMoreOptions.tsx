// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState } from 'react';
import type { CodeFilter, CodeOutline } from '@schemawerk/core';
import { CodeAroundFields } from './CodeAroundFields';
import { CodeFocusRadio, CodeProjectList } from './CodeFocusChoice';
import { CodeRoleList } from './CodeRoleList';
import { CodeTree } from './CodeTree';
import { buildTree, toggleBranch } from './code-tree';
import { t } from './messages';

/** Er noget valgt ud over standarden? Så skal det kunne ses uden at lede efter det. */
function customized(outline: CodeOutline, filter: CodeFilter): boolean {
  const usual = outline.hasEfModel ? 'ef' : 'domain';
  const lists = [filter.roles, filter.include, filter.exclude, filter.around?.types];
  return outline.focus !== usual || lists.some((list) => (list?.length ?? 0) > 0);
}

/** De øvrige fokusvalg og filtrene. Foldet sammen, medmindre noget af det allerede er i brug. */
export function CodeMoreOptions({
  outline,
  filter,
  onChange,
}: {
  readonly outline: CodeOutline;
  readonly filter: CodeFilter;
  onChange(filter: CodeFilter): void;
}) {
  const [open, setOpen] = useState(() => customized(outline, filter));
  const radio = { filter, focus: outline.focus, onChange };
  return (
    <details className="dmx-code-more" data-testid="code-more" open={open}>
      {/* React ejer tilstanden, så en ny udregning ikke folder sektionen sammen igen. */}
      <summary
        onClick={(event) => {
          event.preventDefault();
          setOpen(!open);
        }}
      >
        {t('code.moreOptions')}
      </summary>
      <div className="dmx-code-options">
        <fieldset className="dmx-code-fieldset">
          <legend>{t('code.otherFocus')}</legend>
          <CodeFocusRadio value="domain" {...radio} />
          <CodeFocusRadio value="projects" {...radio} />
          <CodeFocusRadio value="all" {...radio} />
        </fieldset>
        {outline.focus === 'projects' && (
          <CodeProjectList filter={filter} projects={outline.projects} onChange={onChange} />
        )}
        <CodeTree
          nodes={buildTree(outline.types)}
          onToggle={(id, on) => onChange(toggleBranch(filter, id, on))}
        />
        {outline.focus !== 'all' && (
          <CodeRoleList types={outline.types} filter={filter} onChange={onChange} />
        )}
        <CodeAroundFields
          filter={filter}
          types={outline.types.map((type) => type.name)}
          onChange={onChange}
        />
      </div>
    </details>
  );
}
