// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeFilter, CodeFocus, CodeOutline, CodeRole } from '@schemawerk/core';
import { UserError } from './types';

/** Fokus og filtre som kommandolinjen og MCP-serveren får dem. */

export const FOCUSES: readonly CodeFocus[] = ['domain', 'ef', 'projects', 'all'];

export const ROLES: readonly CodeRole[] = [
  'test',
  'migration',
  'dbcontext',
  'entry',
  'extension',
  'controller',
  'handler',
  'message',
  'validator',
  'dto',
  'mapping',
  'infrastructure',
  'repository',
  'domain-service',
  'domain-event',
  'config',
  'generated',
  'other',
];

export interface FilterInput {
  readonly focus?: string | undefined;
  readonly projects?: readonly string[] | undefined;
  readonly roles?: readonly string[] | undefined;
  readonly include?: readonly string[] | undefined;
  readonly exclude?: readonly string[] | undefined;
  readonly around?: readonly string[] | undefined;
  readonly depth?: number | undefined;
}

const list = (values: readonly string[] | undefined) =>
  (values ?? [])
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean);

/** Det angivne fokus, eller undefined når importen selv skal vælge. */
function focusOf(input: FilterInput, projects: readonly string[]): CodeFocus | undefined {
  const focus = input.focus ?? (projects.length > 0 ? 'projects' : undefined);
  if (focus !== undefined && !FOCUSES.includes(focus as CodeFocus))
    throw new UserError(`The focus must be one of ${FOCUSES.join(', ')}.`);
  if (projects.length > 0 && focus !== 'projects')
    throw new UserError('Projects can only be chosen with the focus "projects".');
  return focus as CodeFocus | undefined;
}

/** Kontrollerer værdierne og laver filteret; uden et fokus vælger importen (og sync beholder diagrammets). */
export function codeFilter(input: FilterInput): CodeFilter {
  const projects = list(input.projects);
  const focus = focusOf(input, projects);
  const roles = list(input.roles);
  const unknown = roles.find((r) => !ROLES.includes(r as CodeRole));
  if (unknown) throw new UserError(`Unknown role "${unknown}". Roles: ${ROLES.join(', ')}.`);
  const around = list(input.around);
  const depth = input.depth ?? 1;
  if (!Number.isInteger(depth) || depth < 0)
    throw new UserError('The depth must be a whole number from 0.');
  if (input.depth !== undefined && around.length === 0)
    throw new UserError('A depth needs the types to start from (around).');
  return {
    ...(focus === undefined ? {} : { focus }),
    ...(projects.length > 0 ? { projects } : {}),
    roles: roles as CodeRole[],
    include: list(input.include),
    exclude: list(input.exclude),
    ...(around.length > 0 ? { around: { types: around, depth } } : {}),
  };
}

/** Projekterne findes ikke af sig selv: et stavefejl skal ikke give et tomt diagram uden forklaring. */
export function checkProjects(filter: CodeFilter, outline: CodeOutline): void {
  const missing = filter.projects?.find((p) => !outline.projects.includes(p));
  if (missing)
    throw new UserError(`Unknown project "${missing}". Projects: ${outline.projects.join(', ')}.`);
}

/** Fx `18 test, 14 handler`: hvad der blev udeladt, så det kan tilvælges. */
export function leftOut(outline: CodeOutline): string {
  const counts = new Map<string, number>();
  for (const type of outline.types)
    if (!type.selected) {
      const role = type.role ?? 'other';
      counts.set(role, (counts.get(role) ?? 0) + 1);
    }
  return [...counts]
    .sort(([, a], [, b]) => b - a)
    .map(([role, count]) => `${count} ${role}`)
    .join(', ');
}
