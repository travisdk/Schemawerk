# Schemawerk command line

`schemawerk` creates, inspects, converts and exports `.swerk` diagram files, and `schemawerk mcp` starts an MCP server.

Requires Node.js 20 or newer. There is nothing to install: keep `schemawerk.mjs` together with the `wasm` and `fonts`
folders (code import and PDF export read them) and run

```bash
node schemawerk.mjs --help
```

The same command works on Windows. On Linux, to have a `schemawerk` command, link to the file from a folder on your `PATH`:

```bash
ln -s "$PWD/schemawerk.mjs" ~/.local/bin/schemawerk
```

Copyright (c) 2026 Henrik Juhl. All rights reserved. Schemawerk is free to use, but it is not open source; see
`LICENSE`. Third-party components are listed in `THIRD_PARTY_LICENSES.txt`.
