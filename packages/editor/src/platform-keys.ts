// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Apple-platform: ⌘ er genvejstasten i stedet for Ctrl. `navigator.platform` er
 * med vilje valgt frem for `userAgent`: WebKit-browsere (fx Playwrights WebKit
 * på Linux) melder en Mac-userAgent uden at køre på en Mac.
 */
export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** Genvejstastens navn foran en tast i menuer og værktøjstip, fx `${MOD}S`. */
export const MOD = isMac ? '⌘' : 'Ctrl+';
