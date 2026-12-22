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

## En ny diagramtype

Den skal ligge i `packages/diagrams/<navn>` med pakkenavnet `@schemawerk/diagram-<navn>`. Derudover:

- en linje i `AREA_PACKAGES` og for hver ny e2e-test i `SPEC_AREAS` (`scripts/e2e-areas.mjs`),
- registrering i apps og i CLI'en.

Fremgangsmåden står i [brugervejledningen](brugervejledning.md#tilføj-en-ny-diagramtype).
