// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeFilter } from '@schemawerk/core';
import { codeFilter } from '../code-filter';
import { UserError } from '../types';

export const FOCUS_FLAGS = {
  focus: { type: 'string' },
  project: { type: 'string', multiple: true },
  role: { type: 'string', multiple: true },
  include: { type: 'string', multiple: true },
  exclude: { type: 'string', multiple: true },
  around: { type: 'string', multiple: true },
  depth: { type: 'string' },
  'fold-inherited': { type: 'boolean' },
  'hide-bases': { type: 'boolean' },
  'id-references': { type: 'string' },
  'show-foreign-keys': { type: 'boolean' },
} as const;

export const FOCUS_USAGE =
  '  class diagrams, --focus says what to show. Default: ef when the code has an EF Core model (a\n' +
  '  DbContext with entities), otherwise domain:\n' +
  '    ef        Data model (EF Core): what gets saved?\n' +
  '    domain    Domain model: what is the system about?\n' +
  '    projects  One or more projects (--project <name>): what is in them?\n' +
  '    all       Everything\n' +
  '  --role <group> adds a left-out group (repository, domain-service, domain-event, handler,\n' +
  '  dto ...);\n' +
  '  --include/--exclude <Project/Namespace>; --around <Type> [--depth <steps>];\n' +
  '  --fold-inherited shows inherited members in the derived classes instead of base classes;\n' +
  '  --hide-bases hides base classes that at least three others inherit from (arrows included);\n' +
  '  --id-references association|by-id shows id references without a navigation as a plain\n' +
  '  association (default) or with the stereotype «by id»; --show-foreign-keys keeps the foreign key\n' +
  '  fields that belong to a navigation (they are hidden by default)\n';

export interface FocusValues {
  readonly focus?: string | undefined;
  readonly project?: string[] | undefined;
  readonly role?: string[] | undefined;
  readonly include?: string[] | undefined;
  readonly exclude?: string[] | undefined;
  readonly around?: string[] | undefined;
  readonly depth?: string | undefined;
  readonly 'id-references'?: string | undefined;
  readonly 'show-foreign-keys'?: boolean | undefined;
}

/** Valgene for id-referencer og fremmednøgler; ukendte værdier afvises. */
export function relationOptions(values: FocusValues) {
  const mode = values['id-references'];
  if (mode !== undefined && mode !== 'association' && mode !== 'by-id')
    throw new UserError('--id-references must be "association" or "by-id".');
  return {
    idReferences: mode === 'by-id' ? ('by-id' as const) : ('association' as const),
    hideForeignKeys: values['show-foreign-keys'] !== true,
  };
}

export function focusFilter(values: FocusValues): CodeFilter {
  return codeFilter({
    focus: values.focus,
    projects: values.project,
    roles: values.role,
    include: values.include,
    exclude: values.exclude,
    around: values.around,
    depth: values.depth === undefined ? undefined : Number(values.depth),
  });
}
