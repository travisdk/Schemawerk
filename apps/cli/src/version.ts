// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import pkg from '../package.json' with { type: 'json' };

/** Kommandolinjens og MCP-serverens version; står kun i package.json. */
export const VERSION: string = pkg.version;
