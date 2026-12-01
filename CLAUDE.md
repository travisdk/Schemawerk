# Schemawerk

Diagramværktøj (web og desktop) i et pnpm-monorepo. `pnpm verify` skal være grøn før en opgave er
færdig. Seneste gennemgang: `docs/review-2026-11.md`.

## Arkitektur

| Pakke                      | Ansvar                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| `packages/core`            | Ren TypeScript: dokumentmodel, kommandoer, undo/redo, serialisering, `DiagramType`, i18n.         |
| `packages/uml-common`      | Fælles UML-grundlag: geometri, relationer, routing, fri placering, arrangering, Mermaid.          |
| `packages/diagram-*`       | Én diagramtype pr. pakke; `src/` er ren logik, `src/react/` er komponenterne.                     |
| `packages/code`            | Kode ↔ diagram: C#/TypeScript (web-tree-sitter, wasm) til klasse- og ER-diagrammer inkl. EF Core. |
| `packages/editor`          | React-editoren: lærred, værktøjslinje, tastatur, store og `PlatformServices`-interfacet.          |
| `apps/web`, `apps/desktop` | Værter: registrerer diagramtyperne og leverer `PlatformServices` (browser / Tauri v2).            |
| `apps/cli`                 | Kommandolinjen `schemawerk` og MCP-serveren; bruger diagramtyperne uden React og DOM.             |

Diagramtyperne er `diagram-mindmap` og de frit placerede `diagram-uml-class`, `-usecase`,
`-state`, `-activity`, `-sequence` og `diagram-er` (databaser i crow's foot med Mermaid,
PlantUML og SQL). Den nyeste, `diagram-er`, følger den faste pakkeskabelon fra fase 4 i
reviewet (`selection.ts`, `actions.ts`, `keyboard.ts`, `type.ts`, `arrange.ts`, én fil pr.
React-komponent, én test pr. modul, eksplicitte exports) og er forbilledet for nye typer.

Mind map-formaterne (`diagram-mindmap/src/formats/`) er rene funktioner: hvert format har en importør og
en eksportør, og alt går gennem `spec.ts` (træ med tekst, side, folding og farve), så frem-og-tilbage-tests
kan sammenligne dem. Importørerne registreres som `textImports` og eksportørerne som `textExports` på typen;
`TextImport` har valgfrit `detect` (automatisk valg ved indsæt), `binary`/`importBytes` (zip-filer såsom XMind)
og `sheets` (ark der vælges i dialogen). XML læses kun med `xml-safe.ts` (ingen DTD eller entiteter) og zip
kun med `zip-safe.ts` (grænser for antal filer, størrelse og forhold, så zip-bomber afvises). Udeladte ting
samles i én advarsel via `skipped.ts`. Afhængigheder: `fast-xml-parser` (XML) og `fflate` (zip), begge MIT.

`packages/code` er en forbruger af diagramtyperne (`diagram-uml-class`, `diagram-er`), ikke en
diagramtype. Editoren kender kun kontrakterne i `core/src/code.ts` (`CodeImportService` m.fl.); værterne
giver den implementeringen og wasm-filerne (`?url` i apps, `dist/wasm` i CLI'en) som separate
registreringer, ikke som felter på `DiagramType`. Kodeeksport (`CodeExportService`) følger samme mønster.

Afhængighedsretning:

- `core` kender ikke til React, DOM, editor eller apps.
- Diagramtyper afhænger kun af `core` og `uml-common` (React-delene af deres egne og
  `uml-common/react`).
- Editoren taler kun med diagramtyper gennem `DiagramType`; den importerer aldrig en diagrampakke.
- Platformsforskelle ligger kun bag `PlatformServices` (og i apps).
- Alle dokumentændringer går gennem kommandoer (`Command`) via storens `dispatch`, så undo/redo
  virker. Skriv aldrig direkte i dokumentet.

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
