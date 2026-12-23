# Arkitektur

Schemawerk er et pnpm-monorepo med to slags dele:

- **apps** er de programmer, brugeren kører. De sætter pakkerne sammen og leverer det, der afhænger af platformen.
- **packages** er byggestenene. De kender ikke til nogen bestemt app.

## Mapperne

| Mappe                 | Indhold                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------- |
| `apps/web`            | Webappen (Vite).                                                                            |
| `apps/desktop`        | Desktop-appen (Tauri v2).                                                                   |
| `apps/cli`            | Kommandolinjen `schemawerk` og MCP-serveren, uden React og DOM.                             |
| `bench`               | Ydelsesmålinger og layoutrapporter.                                                         |
| `packages/core`       | Dokumentmodel, kommandoer, undo/redo, serialisering, `DiagramType` og i18n. Ren TypeScript. |
| `packages/editor`     | React-editoren og `PlatformServices`-interfacet.                                            |
| `packages/diagrams/*` | Én diagramtype pr. mappe. `src/` er ren logik, `src/react/` er komponenterne.               |
| `packages/shared/*`   | Fælles for flere diagramtyper: `diagram-common` (grundlaget), `shapes` og `icons`.          |
| `packages/export/*`   | Eksportformater, der kræver deres eget bibliotek: `pdf`.                                    |
| `packages/code-sync`  | Kode til diagram og diagram til kode (C# med EF Core og TypeScript).                        |

Pakkenavnene følger ikke altid mappen: diagramtyperne hedder `@schemawerk/diagram-<mappe>`, resten
`@schemawerk/<mappe>`.

## Hvem må afhænge af hvem

| Pakke                           | Må bruge                                                     |
| ------------------------------- | ------------------------------------------------------------ |
| `core`                          | ingen andre pakker                                           |
| `editor`                        | `core`, `shared` (ikke `diagram-common`)                     |
| `diagrams/*`                    | `core`, `editor`, `shared`. Ikke hinanden.                   |
| `shared/diagram-common`         | `core`, `editor`, `shared`                                   |
| `shared/shapes`, `shared/icons` | `core`, `shared`                                             |
| `export/*`                      | `core`, `shared`. Kun tests må desuden bruge diagramtyperne. |
| `code-sync`                     | `core`, `diagrams`, `shared`                                 |
| `apps/*`                        | alle pakker og `bench`. Ikke hinanden.                       |
| `bench`                         | alle pakker                                                  |

Desuden gælder:

- Kun React-delene (`src/react/`) af diagramtyperne og `diagram-common` må bruge editoren; den rene logik må
  hverken bruge React, DOM eller editoren (håndhæves af ESLint).
- Editoren taler kun med diagramtyper gennem `DiagramType`.
- Forskelle mellem platforme ligger kun bag `PlatformServices` og i apps.

`scripts/architecture.mjs` kontrollerer tabellen mod både `package.json` og kildefilernes imports. Det kører i
`pnpm check` og som test i `pnpm verify`. Ændres tabellen, ændres `ALLOWED` i scriptet samtidig.

## Sidepanelet

Panelet til venstre for lærredet (palet og egenskaber) tegnes af editoren (`packages/editor/src/panel/`). En
diagramtype beskriver det med `DiagramType.sidePanel` (`SidePanelSpec` i `packages/core/src/panel.ts`); uden den er der
intet panel. Beskrivelsen er ren logik i typens `src/panel.ts` og testes uden React.

- **Palet:** `palette` er en liste af `PaletteItem`: `label`, `preview` (figurdele, et tegn eller et ikon),
  `add(ctx, at?)` (effekten der opretter elementet; `at` er slippunktet, uden det midt i udsnittet) og valgfrit
  `disabledReason(ctx)`, der gør punktet gråt.
- **Egenskaber:** `properties(ctx, ids)` giver felterne (`PanelField`: tekst, flerlinjet tekst, tal, skyder, valg,
  afkrydsning, farve, ikon, til/fra-knapper, overskrift, tip og links). Hvert felt har en værdi og `write(doc, value)`,
  der returnerer en kommando, så fortryd og gentag virker.
- **Flere markerede:** beskriv felterne element for element og brug `commonProperties(...)`, der viser de fælles felter
  (samme `id` og slags) og skriver på dem alle som ét trin.
- Felter, flere typer har (navn, farve, ikon, forbindelsens retning), ligger i
  `packages/shared/diagram-common/src/panel-fields.ts`.

## En ny diagramtype

Den skal ligge i `packages/diagrams/<navn>` med pakkenavnet `@schemawerk/diagram-<navn>`. Derudover:

- en linje i `AREA_PACKAGES` og for hver ny e2e-test i `SPEC_AREAS` (`scripts/e2e-areas.mjs`),
- registrering i apps og i CLI'en.

Fremgangsmåden står i [brugervejledningen](brugervejledning.md#tilføj-en-ny-diagramtype).
