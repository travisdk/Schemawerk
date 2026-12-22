// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeType } from '../model';
import type { Project } from './layout';

/** Stien i træet: projektet, derefter navnerum (C#) eller mapper (TypeScript). */
export function pathOf(type: CodeType, project: Project): string[] {
  if (type.language === 'typescript') {
    const inside = project.dir ? type.file.slice(project.dir.length + 1) : type.file;
    return [project.name, ...inside.split('/').slice(0, -1)];
  }
  const own =
    type.namespace === project.name || type.namespace.startsWith(`${project.name}.`)
      ? type.namespace.slice(project.name.length + 1)
      : type.namespace;
  return [project.name, ...own.split('.').filter(Boolean)];
}

const DOMAIN = new Set(['domain', 'core', 'entities']);

/** Har projektnavnet, navnerummet eller mapperne et led der hedder Domain, Core eller Entities? */
export function inDomainFolder(type: CodeType, path: readonly string[]): boolean {
  return [...path.slice(1), ...type.namespace.split('.')].some((s) => DOMAIN.has(s.toLowerCase()));
}

export const isDomainProject = (name: string) =>
  name.split(/[./-]/).some((s) => s.toLowerCase() === 'domain' || s.toLowerCase() === 'core');
