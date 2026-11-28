# Diagrammix

Diagrammix er et diagramværktøj, der kører både som webapp og som desktop-app ud fra den samme
kodebase. Første trin indeholder den fælles kerne og diagramtypen **mind map**. Arkitekturen er
lavet, så nye diagramtyper (fx UML-klasse-, use case-, tilstands-, aktivitets- og
sekvensdiagrammer) kan tilføjes uden at ændre kernen eller editoren.

## Funktioner i mind map

| Handling                        | Tast / greb                                         |
| ------------------------------- | --------------------------------------------------- |
| Nyt underemne                   | `Tab` (også under redigering: gemmer og går videre) |
| Nyt emne på samme niveau        | `Enter` (på roden: nyt underemne)                   |
| Navigér                         | Piletaster – ud fra layoutet, på begge sider        |
| Redigér tekst                   | `F2`, dobbeltklik eller bare begynd at skrive       |
| Bekræft / afbryd redigering     | `Enter` / `Escape`                                  |
| Slet emne med undertræ          | `Delete` eller `Backspace` (roden kan ikke slettes) |
| Fold gren ind/ud                | `Mellemrum` – foldede grene viser antal skjulte     |
| Gå til centrum                  | `Home`                                              |
| Flyt gren                       | Træk emnet hen på et andet emne                     |
| Fortryd / gentag                | `Ctrl+Z` / `Ctrl+Y` eller `Ctrl+Shift+Z` (⌘ på Mac) |
| Ny / Åbn / Gem / Gem som        | `Ctrl+N` / `Ctrl+O` / `Ctrl+S` / `Ctrl+Shift+S`     |
| Indsæt indrykket liste          | `Ctrl+V` indsætter listen under det valgte emne     |
| Zoom, panorér, tilpas til skærm | Musehjul, træk i baggrunden, knapperne nederst      |

- Layoutet er altid automatisk: hovedgrene fordeles balanceret til venstre og højre, og dybere
  niveauer vokser væk fra roden. Placeringen beregnes med `d3-hierarchy` (Reingold–Tilford) med
  nodernes faktiske højde, så emner aldrig overlapper.
- Hver hovedgren får sin egen farve fra en palet, som efterkommerne arver. Farven kan ændres for en
  gren i værktøjslinjen («Auto» nulstiller).
- Kanter tegnes som bløde kurver, tykkest tæt på centrum.
- Filformatet er `.diagrammix` (JSON med `schemaVersion`). Eksport til SVG, PNG og
  Markdown-outline; import fra Markdown-outline (Importér-dialogen eller indsæt).
- Lyst og mørkt tema følger systemet.
- Webappen gemmer løbende det åbne dokument i `localStorage` og gendanner det ved genindlæsning.

## Struktur

```
packages/
  core/             Ren TypeScript (ingen React, ingen DOM): dokumentmodel, kommandoer
                    (command pattern), undo/redo, serialisering + validering + migrering,
                    DiagramType-interfacet og registeret.
  diagram-mindmap/  Mind map-typen. Roden (src/*.ts) er ren TypeScript: træudledning af noder
                    og kanter, kommandoer, layout, navigation, Markdown og SVG.
                    src/react/ indeholder nodekomponenter og den færdige editor-diagramtype.
  editor/           React-editoren: lærred (React Flow), værktøjslinje, tastatur, Zustand-store
                    og PlatformServices-interfacet. Kender hverken web eller Tauri.
apps/
  web/              Vite-app. PlatformServices via File System Access API med fallback til
                    download og filvælger. Autosave til localStorage. Playwright-tests i e2e/.
  desktop/          Tauri v2-app der genbruger editoren. PlatformServices via plugin-dialog og
                    plugin-fs. Native menu (Fil, Rediger, Vis) med de normale genveje.
```

Afhængighederne går kun én vej: `core` ← `diagram-mindmap` (ren del) og `core` ← `editor` ←
`diagram-mindmap/react` ← apps. ESLint håndhæver at `core` og den rene del af `diagram-mindmap`
ikke importerer React eller editoren, og `core` typechecker uden DOM-typer.

### Nøglebegreber

- **Dokument** (`DiagramDocument`): `id`, `diagramType`, `schemaVersion`, `nodes`, `edges`,
  `styles` og `metadata`. Uforanderligt; alle ændringer sker via kommandoer.
- **Kommando** (`Command`): `apply(doc)` returnerer det nye dokument _og_ den kommando der
  fortryder ændringen. Historikken gemmer kun de inverse kommandoer; undo/redo er symmetrisk.
  `composite` samler flere ændringer til ét trin.
- **DiagramType**: `id`, `displayName`, `createEmptyDocument`, `layout(document)` (positioner og
  præsentationsdata), `nodeComponents`, `keyboard` (tastebindinger som returnerer effekter),
  `validate` og en række valgfrie udvidelser (træk-og-slip, indsæt, farver, eksport/import,
  SVG-rendering, værktøjslinje-handlinger).
- **PlatformServices**: åbn, gem, eksportér og bekræft. Implementeres af hver app.

## Kom i gang

Krav: Node 20+ og pnpm 10 (`corepack enable pnpm`). Til desktop desuden Rust og Tauri's
systemkrav (se nedenfor).

```bash
pnpm install
pnpm dev:web        # webappen på http://localhost:5173
pnpm dev:desktop    # desktop-appen (Tauri) med hot reload
```

### Scripts i roden

| Script                 | Gør                                                                  |
| ---------------------- | -------------------------------------------------------------------- |
| `pnpm dev:web`         | Udviklingsserver for webappen                                        |
| `pnpm dev:desktop`     | Desktop-appen i udviklingstilstand                                   |
| `pnpm test`            | Alle tests: unit (Vitest) og end-to-end (Playwright mod prod-build)  |
| `pnpm verify`          | Fuld verifikation: typecheck, lint, format, unit, e2e og Tauri-build |
| `pnpm test:unit`       | Kun unit tests                                                       |
| `pnpm test:e2e`        | Bygger webappen og kører Playwright-testene                          |
| `pnpm build:web`       | Produktionsbuild af webappen (`apps/web/dist`)                       |
| `pnpm build:desktop`   | Debug-build af Tauri-appen (uden installationspakker)                |
| `pnpm typecheck`       | TypeScript strict på alle pakker                                     |
| `pnpm lint` / `format` | ESLint / Prettier                                                    |

Første gang Playwright bruges: `pnpm --filter @diagrammix/web exec playwright install chromium webkit`.

### Desktop

Desktop-appen kræver Rust (stable) og Tauri v2's systemkrav. På Ubuntu/Debian:

```bash
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev \
  libssl-dev libayatana-appindicator3-dev librsvg2-dev
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

Debug-buildet ligger bagefter i `apps/desktop/src-tauri/target/debug/diagrammix-desktop`.
Installationspakker (deb, AppImage, msi, dmg) bygges med
`pnpm --filter @diagrammix/desktop tauri build`.

Tauri er låst til 2.12-serien (`tauri ~2.12.7`, `tauri-build ~2.7.6`, `@tauri-apps/api 2.12.5`),
fordi `tauri-plugin-dialog` 2.8.4 endnu bygger mod gtk 0.18, mens Tauri 2.13 er gået til gtk
0.19. Når plugin'et følger med, kan alle Tauri-pakker løftes samlet.

## Tilføj en ny diagramtype

En diagramtype er en pakke der implementerer `DiagramType` fra `@diagrammix/core`. Hverken kernen
eller editoren skal ændres.

1. **Opret pakken** `packages/diagram-<navn>` med samme opsætning som `diagram-mindmap`
   (`package.json` med `exports` for `.` og `./react`, `tsconfig.json`, `vitest.config.ts`).
2. **Model og regler (ren TypeScript)** i `src/`:
   - Vælg node- og kanttyper (fx `uml.class`, `uml.association`) og hvad der ligger i `data`.
   - Skriv `validate(doc)` med typens regler.
   - Skriv kommandoer som `composite` af kernens primitiver (`insertNode`, `insertEdge`,
     `setNodeData`, `setStyle` …), så undo/redo virker automatisk.
   - Skriv `layout(doc, { measureText })`, som returnerer `nodes` (x, y, bredde, højde + `data`
     til komponenten), `edges` (start- og slutpunkt + `data`) og `bounds`. Til typer med fri
     placering kan positionerne blot læses fra `node.data`.
   - Definér `keyboard` som en liste af bindinger, der returnerer en `EditorEffect`
     (`{ command, select, edit }`).
   - Valgfrit: `dropNode`, `pasteText`, `colorChoices`/`setColor`, `textExports`,
     `textImports`, `renderSvg` og `actions` til værktøjslinjen.
   - Lav en fabrik à la `createMindMapType(nodeComponents, edgeComponents)` og test det hele med
     Vitest uden DOM.
3. **Visning (React)** i `src/react/`: nodekomponenter der modtager `DiagramNodeProps`
   (`node`, `layout`, `selected`, `editing` …) og evt. kantkomponenter med `DiagramEdgeProps`.
   `NodeTextEditor` fra editoren giver indlejret tekstredigering. Eksportér den færdige
   `EditorDiagramType`.
4. **Registrér typen** i begge apps (`apps/web/src/main.tsx` og `apps/desktop/src/main.tsx`):

   ```ts
   const registry = createRegistry([mindMapDiagramType, umlClassDiagramType]);
   ```

   Med mere end én type bliver «Ny» automatisk en menu, og filer åbnes med den rigtige type ud
   fra `diagramType`.

5. **Filformat**: ændres strukturen inkompatibelt, hæves `CURRENT_SCHEMA_VERSION` i core, og der
   tilføjes en migrering i `migrations` (`serialization.ts`), så gamle filer stadig kan åbnes.

## Tests

- **Unit (Vitest)**: kommandoer, undo/redo, serialisering, validering og migrering (core);
  layout uden overlap og med balanceret fordeling, fold, flytning af undertræer, navigation,
  Markdown frem og tilbage (også 100 tilfældige træer) og SVG (mind map); store og
  filhandlinger mod en falsk platform og en minimal testdiagramtype (editor).
- **End-to-end (Playwright)** mod produktionsbuildet af webappen i Chromium og WebKit:
  oprettelse med Tab/Enter, piletaster, redigering, sletning, fold, undo/redo, træk-og-slip,
  farver, zoom, gem/åbn (både File System Access API og fallback), eksport til Markdown, SVG
  og PNG, autosave og indsæt fra udklipsholderen.

## Licenser

Bygget med React, React Flow (`@xyflow/react`, MIT), d3-hierarchy, Zustand, Vite og Tauri.
Logo, farvepalet og udseende er lavet til Diagrammix.
