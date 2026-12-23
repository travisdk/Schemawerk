# Schemawerk

Diagramværktøj (web og desktop) i et pnpm-monorepo. `pnpm verify` skal være grøn før en opgave er
færdig. Seneste gennemgang: `docs/review-2026-11.md`.

## Test undervejs (regel for alle opgaver)

1. `pnpm check` løbende under arbejdet: typecheck og unit-tests for de ændrede pakker og dem der
   bygger på dem, lint og formatering af ændrede filer.
2. `pnpm check:commit` før hver commit: desuden størrelse, licenser, copyright og de web-e2e-tests der
   dækker det ændrede, kun i Chromium.
3. `pnpm verify` **kun én gang, før merge til main**: alt, også WebKit, desktop-build og desktop-tests.
   Commit først; kun en grøn kørsel på et rent arbejdstræ noteres. Merge med `pnpm merge <gren>`.
   Fejler den, rettes fejlen, og `pnpm verify` køres igen.
4. `pnpm bench` kun ved ændringer der kan påvirke ydelsen (layout, linjeføring, rendering, store,
   lærred), før og efter. `pnpm check` siger til, når en ændret fil ser sådan ud.

**WebKit kører serielt:** WebKit (WPE MiniBrowser) segfaulter ved parallelle workers på Linux (nedbrud i `libgobject`
og `libWPEWebKit`, også på `main`). `test:e2e` kører derfor Chromium parallelt og derefter WebKit med `--workers=1`;
`pnpm check:commit` kører kun Chromium.

**Ustabile tests må aldrig løses med genforsøg eller længere ventetider.** Find årsagen. Vent på en
tilstand (fx `expectViewportSettled`), aldrig på et tidsrum.

Hvordan det vælges: `scripts/affected.mjs` finder pakkerne ud fra `package.json`-afhængighederne.
E2e-områderne står i `scripts/e2e-areas.mjs`: en ny testfil skal have en linje dér, og
`affected.test.mjs` fejler, hvis linjen mangler eller ikke nævner de diagramtyper filen bruger.
Kun ændringer i en diagrampakkes `src/`, `code-sync` eller `export/pdf` (og enkelte testfiler) indsnævrer; alt
andet, herunder `core`, `editor`, `diagram-common`, `apps` og rodfiler, kører alle e2e-tests.
`--base <ref>` sammenligner med en anden gren end `main`; `--dry-run` viser kun valget.

Merge-sikringen: `pnpm verify` noterer commit-hashen i `.git/schemawerk-verified`. `pnpm merge` og
git-hooks i `scripts/git-hooks` (slås til af `pnpm install`) afviser merge til main, hvis resultatet
ikke er præcis det verificerede indhold. Commits og merge på andre grene berøres ikke.

## Ikon og logo

Kilderne ligger i `assets/brand` (se `README.md` dér). `node scripts/brand-icons.mjs` laver alle ikonfiler til web og
desktop og `packages/editor/src/brand-paths.ts`; ret dem ikke i hånden. Under 48 pixel bruges den forenklede udgave.
Navnet skrives med fed «Schema» og almindelig «werk»: i appen med `BrandLogo`/`BrandName` (`Brand.tsx`).

## Udgivelse

Repoet er offentligt, men ikke open source (gratis at bruge, må ikke ændres og deles videre; se `LICENSE`); README er på engelsk og må kun påstå det, der er kontrolleret.
Skriv aldrig private stier eller personlige oplysninger i kode, test eller dokumentation. `pnpm build:demo` bygger
webdemoen til `/app/` i `dist/demo`, `pnpm release` bygger pakkerne i `dist/release`, og `scripts/readme-media.mjs`
laver README's billeder. Ingen builds må indeholde source maps (`scripts/sourcemaps.mjs`). Versionen står i alle
`package.json`, `tauri.conf.json` og `Cargo.toml`/`.lock`; `apps/cli/src/version.test.ts` holder dem ens og kræver et
afsnit i `CHANGELOG.md`. Tjeklisten før offentliggørelse er `docs/publishing.md`.

## Arkitektur

Opdelingen af `packages/`, hvilke pakker der må afhænge af hvilke, og hvor en ny diagramtype skal ligge,
står i `docs/arkitektur.md`; `scripts/architecture.mjs` (i `pnpm check`) håndhæver reglerne.

| Pakke                            | Ansvar                                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------- |
| `packages/core`                  | Ren TypeScript: dokumentmodel, kommandoer, undo/redo, serialisering, `DiagramType`, i18n.         |
| `packages/shared/diagram-common` | Fælles UML-grundlag: geometri, relationer, routing, fri placering, arrangering, Mermaid.          |
| `packages/diagrams/*`            | Én diagramtype pr. pakke; `src/` er ren logik, `src/react/` er komponenterne.                     |
| `packages/code-sync`             | Kode ↔ diagram: C#/TypeScript (web-tree-sitter, wasm) til klasse- og ER-diagrammer inkl. EF Core. |
| `packages/export/pdf`            | PDF og udskriftssider ud fra SVG-eksporten; bruges af apps og CLI, aldrig af editor eller typer.  |
| `packages/editor`                | React-editoren: lærred, værktøjslinje, tastatur, store og `PlatformServices`-interfacet.          |
| `apps/web`, `apps/desktop`       | Værter: registrerer diagramtyperne og leverer `PlatformServices` (browser / Tauri v2).            |
| `apps/cli`                       | Kommandolinjen `schemawerk` og MCP-serveren; bruger diagramtyperne uden React og DOM.             |

`diagram-dfd` (dataflowdiagrammer) har underdiagrammer i samme dokument: typen giver `DiagramType.levels`,
editoren husker det åbne niveau (`scope`, aldrig i dokumentet), og layout og handlinger får det med.

Diagramtyperne er `diagram-mindmap`, `diagram-dfd` og de frit placerede `diagram-uml-class`, `-usecase`,
`-state`, `-activity`, `-sequence` og `diagram-er` (databaser i crow's foot med Mermaid,
PlantUML og SQL). Den nyeste, `diagram-er`, følger den faste pakkeskabelon fra fase 4 i
reviewet (`selection.ts`, `actions.ts`, `keyboard.ts`, `type.ts`, `arrange.ts`, én fil pr.
React-komponent, én test pr. modul, eksplicitte exports) og er forbilledet for nye typer.

Mind map-formaterne (`diagrams/mindmap/src/formats/`) er rene funktioner: hvert format har en importør og
en eksportør, og alt går gennem `spec.ts` (træ med tekst, side, folding og farve), så frem-og-tilbage-tests
kan sammenligne dem. Importørerne registreres som `textImports` og eksportørerne som `textExports` på typen;
`TextImport` har valgfrit `detect` (automatisk valg ved indsæt), `binary`/`importBytes` (zip-filer såsom XMind)
og `sheets` (ark der vælges i dialogen). XML læses kun med `xml-safe.ts` (ingen DTD eller entiteter) og zip
kun med `zip-safe.ts` (grænser for antal filer, størrelse og forhold, så zip-bomber afvises). Udeladte ting
samles i én advarsel via `skipped.ts`. Afhængigheder: `fast-xml-parser` (XML) og `fflate` (zip), begge MIT.

Arrangeringen (`diagram-common/src/arrange*.ts`, se `docs/layout-2026-12.md`) er en egen lagdelt (Sugiyama)
arrangering uden bibliotek (ELK er EPL og ikke tilladt): `arrange-ranks.ts` (lag med største bredde),
`arrange-order.ts` (rækkefølge med få krydsninger), `arrange-coords.ts` (placering), `arrange-pack.ts`
(usammenhængende dele). Lige linjer spredes på tilslutningspunkter og føres uden om elementer
(`route-straight.ts`, `route-detour.ts`). `layoutQuality` (`layout-quality.ts`) måler et layout;
regressionstestene (`packages/code-sync/src/layout-quality.test.ts`, `apps/web/src/references/layout-quality.test.ts`)
kræver ingen linjer gennem elementer og ingen overlap. `pnpm layout:report` og `pnpm layout:images` måler og
tegner prøveprojekterne, eksemplerne og syntetiske diagrammer.

Linjeføringen vælges i `documentRouting` (`route-edges.ts`): diagrammets eget valg (`styles['@document'].routing`),
ellers automatisk, dvs. rette vinkler op til `AUTO_ORTHOGONAL_LIMIT` (150, står kun i `core/src/lines.ts`) elementer og
lige linjer over. Grænsen påvirker kun standarden: et valg i «Lines» gemmes altid, og en relations valg gemmes, medmindre
det følger et valg, diagrammet selv har gemt. Koder der genopbygger `styles` (som `sync/merge-*.ts`) skal beholde
`@`-nøglerne. Falder et diagram til lige linjer på grund af grænsen (`DiagramType.usesLineFallback`), viser editoren
`LineLimitNotice.tsx` én gang pr. dokument (`line-notice-store.ts`). Indstillingen `lines` i `preferences.ts` (`PrefsLinesRow.tsx`) sætter valget i nye og
importerede dokumenter gennem typens `setLineStyle` (`line-preference.ts`, `line-preference-actions.ts`).

Relationstekster (navn, multipliciteter, roller) placeres samlet i `diagram-common/src/label-placement.ts`
efter linjeføringen: layout skal slutte med `layoutWithLabels` (ikke bruge `routeEdges`-punkterne direkte),
så tekster ikke dækker elementer, linjer, ender eller hinanden. `labelProblems` kontrollerer det i testene.
Sekvensdiagrammet har sin egen placering.
Navnets faste plads står i `label-name.ts` (midt på linjen/længste stykke, over eller til højre, mindste flytning);
`data.labelAt` (andel af længden) er brugerens eget valg fra træk på lærredet og nulstilles af «Automatisk placering».
Teksterne tegnes oven på elementerne: på lærredet i `diagram-common/src/react/RelationLabels.tsx` (eget lag), i eksport med
`relationTextLayer` efter alle elementer. En flade er kun en «ramme» om en linje, når den rummer hele linjen.

Nye elementer uden et valgt punkt må aldrig lande oven på eksisterende: brug `findFreeSpot` (nærmeste ledige
plads) med `occupiedRects` eller `spotInLanes` i `diagram-common` (`free-spot.ts`, `lane-spot.ts`). Det gælder
også beholdere (zoner, grænser, baner), og kun de beholdere, det nye skal ligge i, regnes ikke som optaget.

Valgt størrelse (`data.width`/`data.height`, for systemgrænser `padLeft` m.fl.) håndteres samlet i
`diagram-common/src/resize.ts`: hver type giver kun en `Resizable` pr. node (`resize.ts` i pakken) og bruger
`resizeMethods` og `autoSizeAction`. Målefunktionerne lægger den valgte størrelse på med `grown` og `wrapWidth`
(`manual-size.ts`), så teksten sætter mindstemålet. Editoren tegner håndtagene (`ResizeHandles.tsx`).

`packages/code-sync` er en forbruger af diagramtyperne (`diagram-uml-class`, `diagram-er`), ikke en
diagramtype. Editoren kender kun kontrakterne i `core/src/code.ts` (`CodeImportService` m.fl.); værterne
giver den implementeringen og wasm-filerne (`?url` i apps, `dist/wasm` i CLI'en) som separate
registreringer, ikke som felter på `DiagramType`. Kodeeksport (`CodeExportService`) følger samme mønster.

EF Core-importen (`packages/code-sync/src/efcore*.ts`, listen over kald og konventioner står i `docs/efcore.md`):
`efcore-config.ts`/`efcore-chain.ts` læser fluent-kæderne til en `EntityConfig` (et handler-kort pr. kald, og
`SILENT` for dem der ikke påvirker tabellerne), `efcore-entities.ts` finder entiteter og arv, `efcore-tables.ts`
og `efcore-columns.ts` lægger kolonner (owned, komplekse typer, TPH/TPT/TPC) i tabeller, `efcore-links.ts` og
`efcore-join.ts` laver relationer og koblingstabeller, `efcore-identity.ts` standardtabellerne fra Identity og
`efcore-snapshot.ts` læser en `ModelSnapshot` direkte. Nye EF-kald skal med i `efcore-chain.ts` (enten en
handler eller `SILENT`) og i `docs/efcore.md`. Integrationstestene (`efcore-samples.test.ts`) bruger GigBooking
og eShop (`pnpm fetch:samples`) og springes over, hvis mapperne mangler.
Indekser (`efcore-indexes.ts`, `IndexConfig` i `EntityConfig`, `node.data.indexes` i ER-typen, `diagrams/er/src/indexes.ts`)
og nullable (`msbuild.ts` læser `Nullable` fra `.csproj`, `Directory.Build.props` m.fl.; `#nullable`-direktiver pr. type;
gæt kun uden projektfil) står beskrevet i `docs/efcore.md`. `efcore-real.test.ts` sammenligner med rigtig EF Core ud fra en
`dotnet ef`-genereret snapshot i `fixtures/efcore-real` (kræver ikke dotnet).

Kildekodens placering huskes bag `PlatformServices.sources` (`editor/src/source-memory.ts`; `apps/web` i IndexedDB
med filhåndtag, `apps/desktop` i localStorage med fulde stier) og i CLI'en i `apps/cli/src/source-memory.ts`. De rene
regler står i `core/src/source-location.ts`: en absolut sti må aldrig skrives i `.swerk`-filen, kun en relativ
(`metadata.codeSource`) inden for filens eget mappetræ, og samme regel gælder ved læsning. Se `docs/code-import.md`.
CLI-testene bruger deres egen `SCHEMAWERK_CONFIG_DIR` (vitest-konfigurationen).

`packages/export/pdf` følger samme mønster som `code-sync`: kontrakten er `core/src/pdf.ts` (`PdfService`,
`PrintJob`, `PreparedPrint`) og `page-setup.ts` (indstillinger og grænser, `normalizePageSetup`).
Værterne giver implementeringen og skrift- og wasm-filerne (`src/pdf.ts` i apps, `pdf-assets.ts` og
`dist/fonts` i CLI'en) som `PdfProvider`, der indlæses dynamisk; importér aldrig `@schemawerk/pdf`
statisk i apps eller CLI. Alt bygger på de samme sider: `prepare` laver én SVG pr. side, som
forhåndsvisningen viser, udskriften bruger, og `write.ts`/`draw*.ts` tegner i PDF'en. `draw*.ts`
forstår kun det vores SVG-eksporter skriver, så nye SVG-elementer eller attributter i en eksport
skal også understøttes dér (testene i `pdf.test.ts` og `apps/web/e2e/pdf-visual.spec.ts`).
Layoutet måles med de indlejrede skrifter, så resultatet er ens på alle maskiner.

Afhængighedsretning:

- `core` kender ikke til React, DOM, editor eller apps.
- Diagramtyper afhænger kun af `core`, `packages/shared` og (React-delene) editoren, aldrig af
  hinanden eller apps (`docs/arkitektur.md`).
- Editoren taler kun med diagramtyper gennem `DiagramType`; den importerer aldrig en diagrampakke.
- Platformsforskelle ligger kun bag `PlatformServices` (og i apps).
- Alle dokumentændringer går gennem kommandoer (`Command`) via storens `dispatch`, så undo/redo
  virker. Skriv aldrig direkte i dokumentet.

## Filformat og billeder

`.swerk` er JSON med `format: "schemawerk"` og `schemaVersion` (nu 5). Version 5 tilføjer sektionen `hidden`: skjulte
noder og forbindelser (fx fælles basisklasser, se `docs/code-import.md`), med samme form som `nodes` og `edges`. Migreringen
fra 4 ændrer intet, og filer uden skjulte elementer skrives uden sektionen. Version 4 tilføjer ikoner og markører
på noder (`data.icons`, `data.markers`); migrering fra 3 renser dem (`cleanDecor`). Version 3 tilføjer sektionen
`assets`: billeder nøglet på id (`img-` + 24 hex af SHA-256), med `mime`, `width`, `height`, `hash` og
`data` (base64). Noder peger med `data.image` og `data.imageWidth`.
`metadata.codeSource` (valgfri, kun relative stier) er en tilføjelse til version 5; ældre udgaver ignorerer den. Ved gem fjernes ubrugte billeder
(`pruneAssets`), og `assets` skrives kun når der er billeder. Migrering fra version 2 ligger i
`migrations.ts`.

- Billedkoden ligger i `packages/core` (`images*.ts`, `svg-sanitize.ts`, `sha256.ts`); billedet læses og
  valideres i `images-parse.ts`, og SVG renses både ved indlæsning og ved indsættelse.
- Billeder ændres kun med kommandoerne `addImageCommand` og `setNodeImageCommand` (via `dispatch`), så
  fortryd og gentag virker. Indsættelse og nedskalering i editoren er `image-insert.ts`.
- Import af billedfiler går gennem `TextImport.references` og `TextImportOptions.resources`; eksport af
  filer ved siden af teksten går gennem `TextExport.exportFiles`, og `exportWarnings` nævner det formatet
  ikke kan vise. Værterne leverer filerne (`PlatformServices.readImportFiles`, `exportBundle`).
- Nye billedfelter skal med i `describeDocument` (CLI og MCP) og må aldrig vise selve dataen.

## Ikoner og markører

- Generiske begreber ligger i `core` (`icons.ts`, `markers.ts`, `marker-glyphs.ts`, `decor-commands.ts`).
  Et ikon er strengen `lucide:<navn>` eller `emoji:<tekst>` (højst 8 pr. element). En markør er `kategori:værdi`,
  højst én pr. kategori på et element. UI findes kun i mind map.
- Ændringer går via `setMarkerCommand`, `clearMarkerCategoryCommand`, `addIconsCommand`, `clearIconsCommand`
  og `clearDecorCommand` (bygget på `patchNodes`), så fortryd virker og flere markerede elementer er ét trin.
- Editoren: `decor-ops.ts` (`decorCommandFor`), `decor-actions.ts` (`runDecor`), `decor-menu-items.ts`,
  `keyboard-actions.ts` (Alt+tal, Alt+P, Alt+I), ikonvælgeren i `IconPickerDialog.tsx` oven på `Dialog`.
  Lucide-biblioteket i `lucide-library.ts` indlæses lazy.
- CLI og MCP: `ops/decor.ts` (`setDecor`) med `cli/commands-decor.ts` og `mcp/tools-decor.ts`. Lucide-geometrien
  til SVG-eksport kommer fra den React-frie pakke `lucide` i `ops/lucide-markup.ts`, fordi CLI'en ingen React har.
- Formaterne i mind map-pakken oversætter via `formats/icon-table.ts`; ukendte navne og det formatet ikke kan vise
  udelades med en advarsel (`icon-loss.ts`, `skipped.ts`).

## Kodekonventioner

- Filer bør holdes under 250 linjer kode, uden tomme linjer og kommentarer. Funktioner og
  React-komponenter bør holdes under 60 linjer.
- Når en fil eller funktion nærmer sig grænsen, skal den deles op efter ansvar, ikke efter
  linjetal. Én fil skal have ét tydeligt ansvar.
- Kunstig opdeling, hvor dele der kun giver mening sammen spredes i flere filer, er værre end at
  overskride grænsen. Overskrides grænsen bevidst, skal der stå en kort kommentar øverst i filen
  med begrundelsen.
- Tests, genererede filer og rene datatabeller (fx `locales/`) er undtaget.
- Nye diagramtyper skal følge samme mappestruktur og navngivning som de eksisterende pakker.
- ESLint advarer om `max-lines`, `max-lines-per-function` og `complexity`; `pnpm size:report`
  lister alt over grænserne.

## Editorens struktur (`packages/editor`)

Opdelt efter ansvar i fase 3 af oprydningen (`docs/review-2026-11.md`).

- `SchemawerkEditor.tsx` er kun provideren med storen. `EditorShell.tsx` samler hooks og
  komponenter og har ingen funktionalitet selv.
- Hooks: `useEditorApi` (handlingerne værten kan udløse), `useContextMenu`, `useDialogs`
  (hvilke dialoger der er åbne), `useImageActions`, `useKeyboardShortcuts` (lytter og udfører).
- Lærred: `Canvas.tsx` samler `useDragPreview`, `useMarquee`, `useConnectDrag` og `useViewport`;
  node-opbygning i `canvas-nodes.ts`, markeringsfirkanten i `Marquee.tsx`. Det der ligger oven på
  React Flow (prikgitter og minikort) samles i `CanvasOverlay.tsx`.
- Minikort: `DiagramMinimap.tsx` er en egen komponent, fordi React Flows `MiniMap` ikke kan tegne
  forbindelser. Den tegner SVG-stier fra `DiagramType.overview` (`core/src/overview.ts`; hver diagrampakke har
  `overview.ts`, UML og ER deler `relationOverview` i `diagram-common`) og bruger `XYMinimap` fra `@xyflow/system`
  til træk og zoom, ligesom React Flow selv. `minimap-drawing.ts` samler stierne, `minimap-frame.ts` regner
  viewBox, `useMinimapPanZoom` klik/træk/hjul, og `useSettledValue` venter 150 ms efter sidste layoutændring.
  De visuelle referencer er `apps/web/e2e/minimap-visual.spec.ts`. `useMinimapSync` (synligheden
  skrives til `minimapShown` i ui-slice, så knap og genvej ved om det vises), `minimap-visibility.ts`
  (rene regler: altid/aldrig/automatisk og farver), `minimap-actions.ts` (til/fra) og
  `PrefsMinimapRow.tsx` (valget i Indstillinger). Indstillingen er `minimap` i `preferences.ts`.
- Rene moduler med tests: `keyboard-actions.ts` (`resolveKey`: tastetryk → handling),
  `clipboard.ts` (udklipsholderens tilstand) og `clipboard-actions.ts` (operationer mod storen),
  `selection.ts` (markeringsregler), `toolbar-items.ts` (menuernes punkter),
  `context-menu-items.ts` (højreklikmenuen).
- Store: `store.ts` sammensætter `document-slice.ts` (dokument, historik, fil; ændringer går
  gennem kommandoer) og `ui-slice.ts` (markering, redigering, beskeder, udsnit). Typerne er i
  `store-types.ts`. Én zustand-store, så komponenter abonnerer med en selector.
- Værktøjslinje: `Toolbar.tsx` med `ToolbarFileGroup`, `ToolbarHistory`, `ToolbarTitle`,
  `ToolbarTools` og `ToolbarTypeMenus`. `Notices.tsx`, `EditorStage.tsx` (lærred, zoom, tastaturtip).
- Dialoger: `Dialog.tsx` er den fælles dialog (fokusfælde, Escape, returfokus). Hver dialog er sin
  egen fil oven på den. `EditorDialogs.tsx` viser de åbne.
- Stil: `styles.css` importerer `styles/*.css`, én fil pr. område, i den rækkefølge kaskaden kræver.

- PDF og udskrift: `PrintDialog.tsx` (felterne i `PrintPaperForm.tsx` og `PrintContentForm.tsx`,
  `PrintPreview.tsx`, `PrintActions.tsx`), `usePreparedPrint.ts`, `print-actions.ts`,
  `page-setup-store.ts` (indstillingerne i localStorage) og `print-dom.ts` (udskrift gennem
  webview'et). Menupunkter og Ctrl+P vises kun, når værten giver `pdf`-egenskaben. Værten leverer
  `PlatformServices.printPages` og `savePdf`.
- Udskrift på desktop: Linux går gennem `src-tauri/src/printing.rs` (GTK). WebKitGTK udskriver
  blanke sider, hvis udskriftsdialogen får liggende retning, og en side i fuld højde giver et blankt
  mellemark; derfor `mountPrint(…, { webkitGtk: true })`. Desktop-testen `e2e/pdf.test.ts`
  udskriver til fil og må kun køre via `run-headless.ts`, som spærrer for rigtige printere.

**Hvor ny funktionalitet placeres** (aldrig direkte i `EditorShell.tsx` eller `Canvas.tsx`):

- Knap eller menu i værktøjslinjen → den relevante `Toolbar*`-komponent; menupunktet bygges i
  `toolbar-items.ts`.
- Tastegenvej → `resolveKey` i `keyboard-actions.ts` (og test der), udførelsen i `useKeyboardShortcuts`.
  Alt+M (minikortet) matcher på tastkoden `KeyM`, fordi Option på Mac giver et andet tegn.
- Højreklikpunkt → `context-menu-items.ts`.
- Ny dialog → egen fil oven på `Dialog`, åbnes via `useDialogs`, vises fra `EditorDialogs`.
- Lærredsadfærd → den relevante hook under `Canvas.tsx`, eller en ny hook for et nyt ansvar.
- Dokumentændring → en kommando via `dispatch` i `document-slice.ts`. Aldrig direkte skrivning.
- Ny UI-tilstand (markering, besked, visning) → `ui-slice.ts`.

**Spærreklinken for størrelse** (`pnpm size:report` lister alt over grænserne):

- `scripts/size-baseline.json` lister hver fil og funktion der stadig overskrider grænserne, med
  den størrelse den har nu.
- `pnpm size:check` (i `pnpm verify`) fejler hvis en overskridelse er ny, er blevet større, eller er
  blevet mindre eller væk. Så skal baseline strammes.
- `pnpm size:baseline` skriver baseline om til de aktuelle størrelser. Kør den når en overskridelse
  er blevet mindre, og commit filen sammen med ændringen.
- Ved en ny overskridelse: del filen eller funktionen op efter ansvar. Må den ikke deles, skriv
  begrundelsen øverst i filen og lad den stå på baseline.
