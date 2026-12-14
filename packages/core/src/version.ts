// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * Versionen som mennesker ser den: «1.0.0» vises som «1.0», «1.0.0-beta.1» som «1.0 beta 1».
 * Filnavne og værktøjer bruger hele versionen; kun skærmen og teksterne bruger denne.
 */
export function displayVersion(version: string): string {
  const match = /^(\d+\.\d+)\.0(?:-([a-z]+)\.(\d+))?$/.exec(version);
  if (!match) return version;
  const [, base = version, label, number] = match;
  return label ? `${base} ${label} ${number}` : base;
}
