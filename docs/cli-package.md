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

## Niveauer

Diagrammer med underdiagrammer (dataflow og C4) vælges med `--level` i `export` og `convert`, og `--all-levels`
eksporterer alle. Et niveau vælges med sin **nøgle**, som `list`-kommandoen og fejlbeskeden viser:

- Dataflow: procesnummeret, fx `1.2` (underdiagrammet for proces 1.2).
- C4: navnene fra systemet ned til niveauet, med skråstreg, fx `online-shop` (systemet) og `online-shop/api`
  (containeren `api` i systemet). Danske bogstaver bliver til `ae`, `oe` og `aa`. To navne, der giver samme nøgle,
  får et løbenummer (`online-shop-2`).
- `top` er det øverste niveau (systemkonteksten).

Også den fulde titel (navnet) kan bruges, uden forskel på store og små bogstaver, fx `"Online shop"`. Er et valg
tvetydigt, eller findes ingen, fejler kommandoen og lister de mulige nøgler.

Med `--all-levels` skriver SVG én fil pr. niveau ved siden af `--out`, med nøglen i navnet
(`webshop-03-online-shop--api.svg`); PDF får et sæt sider pr. niveau.

Copyright (c) 2026 Henrik Juhl. All rights reserved. Schemawerk is free to use, but it is not open source; see
`LICENSE`. Third-party components are listed in `THIRD_PARTY_LICENSES.txt`.
