// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * Hvor et diagrams kildekode blev hentet fra. Den fulde sti hører kun til i appens lokale
 * indstillinger; i .swerk-filen gemmes højst en relativ sti, og kun når kilden ligger i samme
 * mappetræ som filen, så en delt fil ikke afslører private stier. Ren tekstbehandling uden
 * filadgang: værten leverer hjemmemappen og svaret på, om en mappe er et repository.
 */

export interface SourceTreeProbe {
  /** Brugerens hjemmemappe; den og mapperne over den tæller aldrig som et fælles træ. */
  readonly home: string;
  /** Har mappen en `.git`? */
  isRepository(dir: string): Promise<boolean>;
}

const forward = (path: string) => path.replace(/\\/g, '/');
const isAbsolute = (path: string) => /^(\/|[A-Za-z]:\/)/.test(forward(path));

/** En sti med / som skilletegn, uden `.`, `..` og afsluttende skråstreg. */
function normalize(path: string): string {
  const out: string[] = [];
  for (const part of forward(path).split('/')) {
    if (part === '.' || (part === '' && out.length > 0)) continue;
    if (part === '..' && out.length > 1) out.pop();
    else out.push(part);
  }
  return out.join('/') || '/';
}

const parentOf = (path: string) => path.slice(0, path.lastIndexOf('/')) || '/';
const within = (path: string, dir: string) =>
  path === dir || path.startsWith(dir.endsWith('/') ? dir : `${dir}/`);

/** En mappe der må regnes som «træet»: ikke roden, hjemmemappen eller noget over den. */
const isTree = (dir: string, home: string) =>
  dir !== '/' && !/^[A-Za-z]:\/?$/.test(dir) && !within(normalize(home), dir);

/** Kan stien stå i en fil: relativ, uden drev, `~` eller protokol. */
export function isRelativeSource(value: unknown): value is string {
  if (typeof value !== 'string' || value === '' || value.includes('\0')) return false;
  const path = forward(value);
  return !path.startsWith('/') && !path.startsWith('~') && !/^[A-Za-z][\w+.-]*:/.test(path);
}

/** Feltet fra en fil: kun en liste af relative stier bruges. */
export function relativeSourceList(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  return value.every(isRelativeSource) ? value.map(forward) : undefined;
}

function relativeFrom(dir: string, target: string): string {
  const from = dir.split('/');
  const to = target.split('/');
  let shared = 0;
  while (shared < from.length && shared < to.length && from[shared] === to[shared]) shared++;
  return [...from.slice(shared).map(() => '..'), ...to.slice(shared)].join('/') || '.';
}

/** Ligger de to i samme mappetræ: den ene i den anden, eller begge i samme repository. */
async function sameTree(dir: string, target: string, probe: SourceTreeProbe): Promise<boolean> {
  if (within(target, dir)) return isTree(dir, probe.home);
  if (within(dir, target)) return isTree(target, probe.home);
  let common = dir;
  while (!within(target, common)) {
    const up = parentOf(common);
    // To drev på Windows har ingen fælles mappe.
    if (up === common) return false;
    common = up;
  }
  while (isTree(common, probe.home)) {
    if (await probe.isRepository(common)) return true;
    common = parentOf(common);
  }
  return false;
}

/**
 * Kildestierne set fra .swerk-filen, eller undefined når bare én af dem ligger uden for filens
 * mappetræ (så gemmes ingen sti i filen).
 */
export async function relativeSources(
  file: string,
  targets: readonly string[],
  probe: SourceTreeProbe,
): Promise<readonly string[] | undefined> {
  if (!isAbsolute(file) || targets.length === 0) return undefined;
  const dir = parentOf(normalize(file));
  const out: string[] = [];
  for (const target of targets.map(normalize)) {
    if (!isAbsolute(target) || !(await sameTree(dir, target, probe))) return undefined;
    out.push(relativeFrom(dir, target));
  }
  return out;
}

/**
 * De fulde stier for en fils relative kildestier. Samme regel som ved skrivning, så en fremmed fil
 * ikke kan pege opdateringen på mapper uden for sit eget træ.
 */
export async function resolveSources(
  file: string,
  sources: readonly string[] | undefined,
  probe: SourceTreeProbe,
): Promise<readonly string[] | undefined> {
  const list = relativeSourceList(sources);
  if (!list || !isAbsolute(file)) return undefined;
  const dir = parentOf(normalize(file));
  const out = list.map((source) => normalize(`${dir}/${source}`));
  for (const target of out) if (!(await sameTree(dir, target, probe))) return undefined;
  return out;
}

/** Den lokalt huskede placering: de fulde stier og den .swerk-fil, de hørte til. */
export interface RememberedSource {
  readonly paths: readonly string[];
  readonly file: string | null;
}

/**
 * Placeringerne i den rækkefølge, de skal prøves. Den huskede gælder for den fil, den blev husket
 * for; er filen flyttet eller kopieret, går filens egen relative sti forud.
 */
export function sourceCandidates(
  remembered: RememberedSource | undefined,
  file: string | null,
  fromFile: readonly string[] | undefined,
): readonly (readonly string[])[] {
  const local = remembered?.paths.length ? remembered.paths : undefined;
  const movedOrCopied = Boolean(fromFile && local && remembered?.file && remembered.file !== file);
  const ordered = movedOrCopied ? [fromFile, local] : [local, fromFile];
  const seen = new Set<string>();
  return ordered.filter((paths): paths is readonly string[] => {
    if (!paths || seen.has(paths.join('\n'))) return false;
    seen.add(paths.join('\n'));
    return true;
  });
}
