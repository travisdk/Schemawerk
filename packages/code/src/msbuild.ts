// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { SourceFile } from '@schemawerk/core';

/**
 * Læser `Nullable` fra projektfilerne, som MSBuild gør: Directory.Build.props (nærmeste opad, og de
 * den selv importerer opad), projektfilen med sine importer, Directory.Packages.props og til sidst
 * Directory.Build.targets. Sidste tildeling vinder. Betingelser forstås kun som `'$(Nullable)' == ''`
 * og `!=`; andre springes over og giver en advarsel, hvis de gælder `Nullable`.
 */

const PROPS = 'Directory.Build.props';
const PACKAGES = 'Directory.Packages.props';
const TARGETS = 'Directory.Build.targets';

/** Stien normaliseret med `/`; `..` ud over roden bevares (filer ovenfor den valgte mappe). */
export function normalizePath(path: string): string {
  const out: string[] = [];
  for (const part of path.split(/[\\/]/)) {
    if (part === '' || part === '.') continue;
    if (part === '..' && out.length > 0 && out[out.length - 1] !== '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

const dirOf = (path: string) => path.split('/').slice(0, -1).join('/');
/** Mappen ovenfor; over roden bliver den `..`, `../..` osv. */
const parentOf = (dir: string) =>
  dir === '' ? '..' : dir.split('/').every((s) => s === '..') ? `${dir}/..` : dirOf(dir);
const join = (dir: string, name: string) => normalizePath(dir ? `${dir}/${name}` : name);

export const isMsbuildFile = (path: string) => /\.(csproj|props|targets)$/i.test(path);

/** Kan en sti være en projektfil (`.csproj`, `.props`, `.targets`)? Dem læser kodeimporten også. */
export const PROJECT_EXTENSIONS: readonly string[] = ['csproj', 'props', 'targets'];

/** Løsnings- og pakkefiler; kodeimporten finder projekterne ud fra dem. */
export const isSolutionFile = (path: string) =>
  /\.slnx?$/i.test(path) || /(^|\/)package\.json$/.test(path);

export interface ProjectNullable {
  /** Er nullable reference types slået til for filen? null: ingen projektfil hører til filen. */
  of(path: string): boolean | null;
}

type Assignment = { value: string | undefined };

export function readProjectNullable(
  files: readonly SourceFile[],
  warn: (message: string) => void,
): ProjectNullable {
  const texts = new Map<string, string>();
  for (const f of files) if (isMsbuildFile(f.path)) texts.set(normalizePath(f.path), f.text);
  const lower = new Map([...texts.keys()].map((p) => [p.toLowerCase(), p]));
  const find = (dir: string, name: string) => lower.get(join(dir, name).toLowerCase());
  const maxUp = Math.max(
    0,
    ...[...texts.keys()].map((p) => p.split('/').filter((s) => s === '..').length),
  );

  /** Nærmeste fil med navnet i `dir` eller mapperne ovenfor. */
  const above = (dir: string, name: string): string | undefined => {
    for (let d = dir, up = 0; up < 64; d = parentOf(d), up++) {
      const found = find(d, name);
      if (found) return found;
      if (d.split('/').filter((s) => s === '..').length > maxUp) return undefined;
    }
    return undefined;
  };

  const warned = new Set<string>();
  const warnOnce = (message: string) => {
    if (!warned.has(message)) {
      warned.add(message);
      warn(message);
    }
  };

  function apply(file: string, state: Assignment, seen: Set<string>): void {
    if (seen.has(file)) return;
    seen.add(file);
    const text = (texts.get(file) ?? '').replace(/<!--[\s\S]*?-->/g, '');
    const withoutChoose = text.replace(/<Choose\b[\s\S]*?<\/Choose>/g, (block) => {
      if (/<Nullable\b/.test(block))
        warnOnce(`${file}: <Nullable> inside <Choose> was not evaluated.`);
      return '';
    });
    const items = /<PropertyGroup\b([^>]*)>([\s\S]*?)<\/PropertyGroup>|<Import\b([^>]*?)\/?>/g;
    for (const m of withoutChoose.matchAll(items)) {
      if (m[3] !== undefined) importFile(file, m[3], state, seen);
      else if (
        conditionHolds(
          attribute(m[1] ?? '', 'Condition'),
          state,
          file,
          /<Nullable\b/.test(m[2] ?? ''),
        )
      )
        for (const n of (m[2] ?? '').matchAll(/<Nullable\b([^>]*)>([^<]*)<\/Nullable>/g))
          if (conditionHolds(attribute(n[1] ?? '', 'Condition'), state, file, true))
            state.value = n[2]?.trim();
    }
  }

  function importFile(from: string, attrs: string, state: Assignment, seen: Set<string>) {
    const project = attribute(attrs, 'Project') ?? '';
    const above_ = /GetPathOfFileAbove\(\s*'([^']+)'/.exec(project)?.[1];
    const target = above_
      ? above(parentOf(dirOf(from)), above_)
      : project.includes('$')
        ? undefined
        : find(dirOf(from), project.replace(/\\/g, '/'));
    if (target) apply(target, state, seen);
  }

  const cache = new Map<string, boolean | null>();
  function evaluate(project: string): boolean | null {
    const state: Assignment = { value: undefined };
    const seen = new Set<string>();
    const dir = dirOf(project);
    for (const name of [PROPS]) {
      const file = above(dir, name);
      if (file) apply(file, state, seen);
    }
    apply(project, state, seen);
    for (const name of [PACKAGES, TARGETS]) {
      const file = above(dir, name);
      if (file) apply(file, state, seen);
    }
    const value = state.value?.toLowerCase();
    return value === 'enable' || value === 'annotations';
  }

  function projectOf(path: string): string | undefined {
    for (let d = dirOf(normalizePath(path)), up = 0; up < 64; d = parentOf(d), up++) {
      const csproj = [...texts.keys()].find(
        (p) => dirOf(p) === d && p.toLowerCase().endsWith('.csproj'),
      );
      if (csproj) return csproj;
      if (d.split('/').filter((s) => s === '..').length > maxUp) return undefined;
    }
    return undefined;
  }

  return {
    of(path) {
      const project = projectOf(path);
      if (!project) return null;
      if (!cache.has(project)) cache.set(project, evaluate(project));
      return cache.get(project) ?? null;
    },
  };

  function conditionHolds(
    condition: string | undefined,
    state: Assignment,
    file: string,
    element: boolean,
  ): boolean {
    if (condition === undefined) return true;
    const m = /^\s*'\$\(Nullable\)'\s*(==|!=)\s*'([^']*)'\s*$/.exec(condition);
    if (m) return ((state.value ?? '') === m[2]) === (m[1] === '==');
    if (element || /Nullable/.test(condition))
      warnOnce(
        `${file}: the condition "${condition}" on Nullable was not evaluated; the setting was skipped.`,
      );
    return false;
  }
}

function attribute(attrs: string, name: string): string | undefined {
  return new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`)
    .exec(attrs)
    ?.slice(1)
    .find((v) => v !== undefined);
}
