# Kommandolinje og MCP-server

`schemawerk` (`apps/cli`) læser og redigerer `.swerk`-filer uden React og DOM. Den bruger de samme
diagramtyper og kommandoer som appen, så alle regler gælder, og en fil kan altid åbnes i appen.
Med `schemawerk mcp` kan AI-værktøjer som Claude Code og Claude Desktop læse og redigere
diagrammer direkte.

## Installér og byg

Krav for at bygge: Node 24 (den udgave projektet udvikles med) og pnpm 10.

```bash
pnpm install
pnpm build:cli                       # skriver apps/cli/dist/schemawerk.mjs (én selvstændig fil)
node apps/cli/dist/schemawerk.mjs --help
```

For at få kommandoen `schemawerk` i terminalen:

```bash
cd apps/cli && pnpm link --global    # eller: npm link
schemawerk --help
```

Filen `dist/schemawerk.mjs` indeholder al kode (også MCP-SDK'et). Kodeimport og PDF læser desuden mapperne
`wasm` og `fonts` ved siden af den, så kopiér alle tre samlet; der kræves kun Node 20+ (`pnpm release` pakker dem). Sproget i beskeder er engelsk; `SCHEMAWERK_LANG=da` giver dansk.

## Kommandoer

| Kommando                                                     | Gør                                                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `schemawerk new <type> <fil.swerk>`                          | Nyt dokument (`--title`, `--force`). `schemawerk types` viser typerne.                            |
| `schemawerk info <fil.swerk>`                                | Resumé; `--json` giver elementer og relationer med stabile id'er.                                 |
| `schemawerk validate <fil.swerk>`                            | Kontrol; exitkode 1 ved fejl (`--strict`: også ved advarsler).                                    |
| `schemawerk arrange <fil.swerk>`                             | Arrangér automatisk (`--out` for en kopi).                                                        |
| `schemawerk import <format> <input\|-> --out f`              | Fra Mermaid, PlantUML, SQL eller Markdown-outline (`-` = stdin).                                  |
| `schemawerk export <fil.swerk> --format <id>`                | Til Mermaid, PlantUML, SQL, Markdown eller `svg` (`--out`, `--theme`, `--level`, `--all-levels`). |
| `schemawerk set-image <fil> <node> <billede>`                | Billede på et mind map-emne eller en figur i et frit diagram (`--remove` fjerner det).            |
| `schemawerk set-marker <fil> <markør> <node>…`               | Markør som `priority:3`, `flag:red`, `status:yes` og lign.                                        |
| `schemawerk clear-marker <fil> <kategori> <node>…`           | Fjerner markørerne i én kategori.                                                                 |
| `schemawerk set-icon <fil> <ikon> <node>…`                   | Føjer et Lucide-ikon (`rocket`) eller en emoji til sidst.                                         |
| `schemawerk clear-icons <fil> <node>…`                       | Fjerner alle ikoner (markører bliver stående).                                                    |
| `schemawerk set-appearance <fil> <element,…> <nøgle=værdi>…` | Udseende i et frit diagram: `fill=#ff8800`, `stroke`, `dash=dashed`, `opacity=0.5` m.fl.          |
| `schemawerk group` / `ungroup <fil> <element>…`              | Samler elementer i et frit diagram i en gruppe, eller opløser den.                                |
| `schemawerk mcp`                                             | MCP-server på stdio.                                                                              |

### PDF

`schemawerk export <fil.swerk> --format pdf --out <fil.pdf>` skriver en vektor-PDF med markérbar
tekst. `--out` er påkrævet.

| Flag            | Værdier (standard først)                                        |
| --------------- | --------------------------------------------------------------- |
| `--paper`       | `a4`, `a3`, `a5`, `letter`, `legal`                             |
| `--size`        | `<bredde>x<højde>` i millimeter i stedet for `--paper`          |
| `--orientation` | `auto` (efter diagrammets form), `portrait`, `landscape`        |
| `--margins`     | `10`, eller `top,højre,bund,venstre` i millimeter               |
| `--scale`       | `fit`, `width`, `actual` (100 %) eller en procent, fx `150`     |
| `--header`      | En eller flere af `name,date,page`                              |
| `--footer`      | Som `--header`; flere sider får altid sidenummer                |
| `--theme`       | `light`, `dark`                                                 |
| `--select`      | Id'er med komma imellem; kun de elementer og deres forbindelser |

Exitkoder: `0` ok, `1` fejl eller ugyldigt dokument (fejlen står på stderr), `2` forkert brug.
Alle skrivninger sker atomisk (midlertidig fil + omdøbning).

Kode: `schemawerk import csharp|typescript|code <fil eller mappe> --out f.swerk` (`--private`, `--diagram class|er`).
Grammatikkerne ligger i `dist/wasm`, så intet hentes fra nettet.

Mind map-formater: `freemind`, `opml`, `mermaid-mindmap`, `plantuml-mindmap` (import og eksport), og `xmind` (kun import; `--sheet n` vælger ark, første ark er standard med en advarsel).

Importformater (tekst): `markdown`, `mermaid-class`, `plantuml`, `mermaid-state`, `plantuml-state`,
`mermaid-activity`, `mermaid-sequence`, `plantuml-sequence`, `plantuml-usecase`, `sql`,
`mermaid-er`, `plantuml-er`. Eksportformater afhænger af typen (`schemawerk types`).

## MCP-serverens levetid

`schemawerk mcp` kører, til klienten lukker input, eller processen får SIGINT, SIGTERM eller SIGHUP.
Igangværende kald besvares færdigt, og processen afslutter med 0.

## MCP-værktøjer

Alle værktøjer tager `path` (sti til `.swerk`-filen). Fejl returneres som `isError` med en tekst,
der siger hvad der er galt og hvad der er gyldigt (fx listen over elementtyper eller id'er).
Ændringer sker i hukommelsen først; fejler ét element i et parti, ændres filen slet ikke.

| Værktøj              | Gør                                                                                                               |
| -------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `list_diagram_types` | Typer med elementtyper, relationstyper, farver og import-/eksportformater.                                        |
| `create_document`    | Ny fil (`type`, `title`, `overwrite`, `starter`).                                                                 |
| `read_document`      | Elementer og relationer med stabile id'er, tekst og egenskaber (`format`: `json` eller `text`).                   |
| `add_elements`       | Nye elementer: `kind`, `text`, `at`, `parent`, `color`. Returnerer id'er.                                         |
| `update_elements`    | Ny tekst, position eller farve.                                                                                   |
| `remove_elements`    | Slet elementer (deres relationer følger med).                                                                     |
| `add_relations`      | Forbind elementer: `source`, `target`, `kind`, `label`.                                                           |
| `update_relations`   | Type, tekst, multiplicitet (klasse) eller kardinalitet (ER).                                                      |
| `remove_relations`   | Slet relationer.                                                                                                  |
| `arrange`            | Automatisk arrangering.                                                                                           |
| `validate`           | Fejl og advarsler.                                                                                                |
| `import_text`        | Ny fil fra Mermaid, PlantUML, SQL eller Markdown.                                                                 |
| `import_code`        | Ny fil fra C#/TypeScript-kode, med fokus og filtre som i [code-import.md](code-import.md).                        |
| `export_text`        | Mermaid, PlantUML, SQL eller Markdown som tekst.                                                                  |
| `export_svg`         | SVG som tekst. `level` vælger et niveau (se nedenfor).                                                            |
| `export_pdf`         | Skriver en PDF til filen `out` (se nedenfor).                                                                     |
| `set_image`          | Sætter eller fjerner billedet på et mind map-emne eller en figur i et frit diagram (`path`, `node`, `imagePath`). |
| `set_marker`         | Sætter en markør på emner (`nodes`, `marker`); den erstatter markøren i samme kategori.                           |
| `clear_marker`       | Fjerner markørerne i en kategori (`nodes`, `category`).                                                           |
| `set_icons`          | Føjer ikoner til sidst (`nodes`, `icons`: Lucide-navne eller emojis).                                             |
| `clear_icons`        | Fjerner alle ikoner fra emner (markører bliver stående).                                                          |
| `set_appearance`     | Udseende i et frit diagram (`elements`, `fill`, `stroke`, `dash`, `opacity`, `fontSize` m.fl.).                   |
| `group_elements`     | Samler elementer i et frit diagram i en gruppe, eller opløser den (`group: false`).                               |

Et diagram med underdiagrammer (dataflow og C4) vælges med `level` i `export_svg`, og `export_pdf`
tager `level` eller `allLevels: true` (ét sæt sider pr. niveau, øverste først). `level` er nøglen
(`1.2` for dataflow, `online-shop/api` for C4), `top`, eller den fulde titel uden forskel på store og små
bogstaver. Et ukendt eller tvetydigt niveau giver en fejl, der lister de mulige nøgler.

`export_pdf` tager `path` og `out` (skal ende på `.pdf`; en eksisterende fil kræver
`overwrite: true`) og de samme indstillinger som dialogen: `paper` (`custom` kræver `width` og
`height`), `orientation`, `margins` (`top`, `right`, `bottom`, `left`), `scaling` og `percent`,
`header` og `footer` (`name`, `date`, `page`), `theme` og `select`. Svaret fortæller antal sider,
kolonner, rækker og sidestørrelse.

Elementer og relationer kan angives med id **eller** med et entydigt navn (fx `"Order"`).
Elementers `text` bruger diagramtypens tekstformat, som også står i værktøjsbeskrivelsen:

- Klasse: `«interface»` (valgfri), navn, `--`, attributter (`+ navn: Type`), `--`, operationer
  (`+ f(x: int): void`).
- ER-entitet: navnet på første linje, derefter én attribut pr. linje: `navn: type PK FK UQ NN = standard -- kommentar`.
- Øvrige typer: elementets tekst.

## Tilføj serveren til Claude Code

Med kommandoen (brug den absolutte sti til den byggede fil):

```bash
claude mcp add schemawerk -- node /sti/til/SchemaWerk/apps/cli/dist/schemawerk.mjs mcp
```

Tilføj `--scope user` for at have den i alle projekter, eller `--scope project` for at skrive den
i projektets `.mcp.json`. Er `schemawerk` linket globalt, er kommandoen `claude mcp add schemawerk -- schemawerk mcp`.

Eller direkte i `.mcp.json` i projektet:

```json
{
  "mcpServers": {
    "schemawerk": {
      "command": "node",
      "args": ["/sti/til/SchemaWerk/apps/cli/dist/schemawerk.mjs", "mcp"]
    }
  }
}
```

Kontrollér med `claude mcp list` eller `/mcp` i en session. Relative filstier regnes fra den
mappe, Claude Code blev startet i.

## Tilføj serveren til Claude Desktop

Redigér `claude_desktop_config.json` (macOS: `~/Library/Application Support/Claude/`, Windows:
`%APPDATA%\Claude\`, Linux: `~/.config/Claude/`) og genstart Claude Desktop:

```json
{
  "mcpServers": {
    "schemawerk": {
      "command": "node",
      "args": ["/sti/til/SchemaWerk/apps/cli/dist/schemawerk.mjs", "mcp"],
      "env": { "SCHEMAWERK_LANG": "en" }
    }
  }
}
```

Claude Desktop starter ikke i din arbejdsmappe, så brug absolutte filstier, når du beder om
diagrammer (fx «opret `/home/mig/diagrammer/shop.swerk`»).

## Se en AI arbejde i desktop-appen

Åbn filen i Schemawerks desktop-app. Appen læser den åbne fil jævnligt, og når et andet program
ændrer den (fx MCP-serveren), indlæses ændringen på lærredet uden at visning og markering
nulstilles. Ændringen er **ét trin i fortryd-historikken**, så `Ctrl+Z` gendanner det, der var før.
Har du ugemte ændringer, spørger appen, før de erstattes (og de kan stadig gendannes med fortryd).
Webappen har ikke adgang til filen og følger den ikke.

## Eksempel

```text
Opret et ER-diagram /tmp/shop.swerk med tabellerne customers (id, name) og orders (id,
customer_id), forbind dem, arrangér og vis mig SQL til PostgreSQL.
```

giver værktøjskald som `create_document`, `add_elements` (to entiteter),
`add_relations` (`orders` → `customers`), `arrange` og `export_text` (`sql-postgresql`).
