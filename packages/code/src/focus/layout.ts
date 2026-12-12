// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { SourceFile } from '@schemawerk/core';
import { normalizePath } from '../msbuild';

/** Projekterne i filerne, fundet ud fra `.sln`/`.slnx`, `.csproj` og `package.json`. */

export interface Project {
  readonly name: string;
  /** Mappen (med `/`), '' for roden. */
  readonly dir: string;
  readonly isTest: boolean;
}

export interface ProjectLayout {
  readonly projects: readonly Project[];
  readonly solution: string | null;
  projectOf(file: string): Project;
}

const dirOf = (path: string) => path.split('/').slice(0, -1).join('/');
const baseName = (path: string) => path.split('/').pop() ?? path;
const stem = (path: string) => baseName(path).replace(/\.[^.]+$/, '');

const TEST_NAME = /(^|\.)[\w-]*tests?$/i;
const TEST_PACKAGE = /Include="(Microsoft\.NET\.Test\.Sdk|xunit|nunit|MSTest)/i;

/** `Project(...) = "Navn", "Mappe\Navn.csproj"` (.sln) og `<Project Path="…" />` (.slnx). */
const SOLUTION_ENTRY = /(?:Path="|",\s*")([^"]+\.csproj)"/g;

function packageName(file: SourceFile): string {
  try {
    const name = (JSON.parse(file.text) as { name?: unknown }).name;
    if (typeof name === 'string' && name) return name;
  } catch {
    // En ulæselig package.json giver mappens navn.
  }
  return baseName(dirOf(file.path)) || 'package';
}

function declared(files: readonly SourceFile[]): Project[] {
  const byDir = new Map<string, Project>();
  const add = (dir: string, name: string, isTest: boolean) => {
    if (!byDir.has(dir)) byDir.set(dir, { name, dir, isTest: isTest || TEST_NAME.test(name) });
  };
  for (const file of files) {
    const path = normalizePath(file.path);
    if (path.startsWith('..')) continue;
    if (/\.csproj$/i.test(path)) add(dirOf(path), stem(path), TEST_PACKAGE.test(file.text));
    else if (baseName(path) === 'package.json') add(dirOf(path), packageName(file), false);
  }
  for (const file of files.filter((f) => /\.slnx?$/i.test(f.path)))
    for (const [, entry = ''] of file.text.matchAll(SOLUTION_ENTRY)) {
      const path = normalizePath(`${dirOf(normalizePath(file.path))}/${entry}`);
      add(dirOf(path), stem(path), false);
    }
  return [...byDir.values()];
}

export function projectLayout(files: readonly SourceFile[]): ProjectLayout {
  const known = declared(files).sort((a, b) => b.dir.length - a.dir.length);
  const loose = new Map<string, Project>();
  const projectOf = (file: string): Project => {
    const path = normalizePath(file);
    const found = known.find((p) => p.dir === '' || path.startsWith(`${p.dir}/`));
    if (found) return found;
    // Uden projektfil er den øverste mappe projektet.
    const top = path.includes('/') ? (path.split('/')[0] ?? '') : '';
    const project = loose.get(top) ?? {
      name: top || '(files)',
      dir: top,
      isTest: TEST_NAME.test(top),
    };
    loose.set(top, project);
    return project;
  };
  const solution = files.find((f) => /\.slnx?$/i.test(f.path));
  return { projects: known, solution: solution ? stem(solution.path) : null, projectOf };
}
