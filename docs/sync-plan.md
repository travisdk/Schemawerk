# Plan: hold diagrammet ajour med koden

Status: trin 1 er lavet for ER-diagrammer og klassediagrammer. Trin 2 og 3 er ikke påbegyndt.

Et diagram, der er importeret fra kode, skal kunne opdateres, når koden ændres, uden at miste det der er lavet
i diagrammet. Koden er sandheden. Den modsatte vej (diagram → kode) er ikke med i planen.

## Udgangspunkt

- Importen giver hver gang nye id'er og ny placering (`modelToDocument`, `buildClassDiagram`), og intet i
  dokumentet fortæller, hvilke elementer der kom fra koden.
- `applyExternal` og `replaceDocument` kan allerede udskifte indholdet som ét undo-trin.
- Desktop-appen følger den åbne `.swerk`-fil. Opdaterer kommandolinjen filen, indlæses den af sig selv.

## Regler for opdateringen

| Ejes af koden                                              | Ejes af diagrammet (bevares)            |
| ---------------------------------------------------------- | --------------------------------------- |
| Tabeller og klasser, kolonner og medlemmer                 | Placering, størrelse og farver          |
| Typer, nøgler, nullable, standardværdier, indekser         | Kommentarer på kolonner, billeder       |
| Relationer: ender, kardinalitet, identificerende, sletning | Egne relationstekster                   |
|                                                            | Elementer og relationer tegnet i hånden |

- **Mærkning:** elementer fra koden får `data.code` med en stabil nøgle (tabelnavn; namespace og klassenavn) og
  navnene på de kolonner eller medlemmer, koden leverede. Så kan «slettet i koden» skelnes fra «tilføjet i
  diagrammet». `data` er fri JSON, så filformatet skal ikke ændres for dette.
- **Slettet i koden:** mærkede elementer fjernes. Umærkede røres aldrig.
- **Ændret begge steder:** koden vinder, og forhåndsvisningen viser det.
- **Omdøbt tabel eller klasse:** ville ellers være en sletning og en tilføjelse. Er de fleste kolonner ens,
  og er der kun én kandidat, regnes den som omdøbt og beholder placering og farve.
- **Nye elementer:** placeres ved det, de har relation til, uden overlap. Resten flyttes ikke.
- **Ældre diagrammer** uden mærkning: første opdatering matcher på navn og mærker det der passer. Det der ikke
  passer, regnes som tegnet i hånden og bliver stående.

## Trin 1: «Opdater fra kode» (lavet)

- `packages/code-sync/src/sync/`: `match.ts` (nøgle, derefter omdøbning), `merge-er.ts` og `merge-class.ts` (med
  `er-columns.ts`, `class-members.ts` og relationsreglerne oven på `relations.ts`), `place.ts` (nye elementer ved
  en nabo, uden om elementer og linjer), `mark.ts` og `mark-class.ts` (`data.code`) og `update.ts`.
- `CodeImportService.update(dokument, filer, valg)` giver nyt dokument, ændringsliste og advarsler. Diagramtyper,
  der kan opdateres, sætter `updatableFromCode`.
- Editoren: **Import → Opdater fra kode…** (`CodeUpdateDialog.tsx`), anvendt med `replaceDocument` via `dispatch`.
- Kommandolinjen: `schemawerk sync <fil.swerk> <mappe> [--check]`, for klassediagrammer også med importens valg.
- Webdemoen har eksemplet «Webshop fra C#-kode» (`apps/web/src/code-shop/`) med en version 2 af koden.
- Klassediagrammer husker desuden valgene i `data.code`: `settings` (dem diagrammet bruger nu) og `imported`
  (dem fra den første import, som «Nulstil» går tilbage til). En opdatering uden nye valg bruger `settings`.
- **Ændrede valg** (`update-class.ts`): dialogen og `sync` kan give nye valg. Koden læses én gang, og diagrammet
  flettes med de nye valg; med de gamle beregnes, hvad koden alene ville have ændret. Forskellen mærkes
  `cause: 'choices'` og vises for sig. Reglerne ovenfor gælder uændret: kun mærkede elementer fjernes, og en
  klasse, der stadig findes i koden under samme navn, regnes aldrig som omdøbt, fordi den fravælges. `choicesChanged`
  gør, at valgene kan gemmes, selv om intet element ændres. En klasse, der vælges fra og siden til igen, placeres
  som et nyt element; fortryd giver den gamle placering.

**Færdigt når** er opfyldt for begge typer og testet: uden kodeændringer er der ingen ændringer; flyttede
elementer står uændret efter ændringer i koden; fortryd tager opdateringen i ét trin; `data.code` overlever
redigering og gem (`merge-er.test.ts`, `merge-class.test.ts`, `e2e/code-update.spec.ts`).

Kendte grænser: ER- og klassediagrammer har ingen farve- eller størrelsesvælger; en farve i filen bevares.
Omdøbte kolonner og medlemmer vises som fjernet og tilføjet. Et element fra koden, der slettes eller omdøbes i
diagrammet, kommer tilbage som koden har det.

## Trin 2: migrationerne

Bygger på sammenligningen fra trin 1 (`sync/`). Begge dele sammenligner to modeller og viser forskellen; intet flettes ind i
brugerens diagram, før de vælger «Opdater».

1. **Historik:** «hvad ændrede denne migration?»
   - Hver `…_Navn.Designer.cs` har hele modellen i `BuildTargetModel`, i samme form som ModelSnapshot, så
     `efcore-snapshot.ts` kan genbruges. `csharp.ts` springer metoden over i dag og skal læse den sammen med
     `[Migration("…")]` og `[DbContext(typeof(…))]` (flere kontekster holdes adskilt).
   - Vælg en migration; den sammenlignes med den forrige (den første med en tom model). Ændringerne vises som
     liste og markeres midlertidigt i diagrammet. Markeringen gemmes ikke, og fjernede elementer står kun i listen.
2. **Manglende migration:** sammenlign DbContext med ModelSnapshot, og vis det der er ændret i koden, men ikke
   migreret. Forskellene mellem de to kilder (leverandørens kolonnetyper, eksplicit sletteadfærd, kolonnernes
   rækkefølge og SQL Servers filtre, se `efcore.md`) må ikke tælle som ændringer.
3. Kommandolinje: `schemawerk migrations <mappe>` med valg af migration og `--pending`.

Prøves på GigBooking, der har både migrationer og snapshot, og på `fixtures/efcore-real`.

**Færdigt når:** en model uden udestående ændringer giver en tom liste med `--pending`, og hver migration i
GigBooking giver netop de ændringer, dens `Up` beskriver.

## Trin 3: følg projektet (desktop)

1. Dokumentet husker kilden: sti **relativt til `.swerk`-filen** og importvalgene. Det kræver
   `schemaVersion` 5 med migrering. Diagrammet skal være gemt, før det kan følge en mappe.
2. `PlatformServices.watchSources` (kun desktop). Forslag: `watch` fra `tauri-plugin-fs` (kræver featuren og
   en rettighed) i stedet for at genlæse hele mappen jævnligt som `file-watch.ts` gør for én fil.
3. Ved ændring: en besked med antal ændringer og knapperne «Vis» og «Opdater». Automatisk opdatering er et
   tilvalg.
4. **Sikring:** har en fil syntaksfejl (halvt skrevet kode), fjernes intet, og opdateringen venter til
   næste gem.
5. Kilden er DbContext, ikke ModelSnapshot, som først ændres ved `dotnet ef migrations add`. Ved
   snapshot-kilde opdateres der først efter en ny migration.

Web får ikke overvågning; her vælges mappen igen ved «Opdater fra kode».

## Test og aflevering

- Enhedstests i `packages/code-sync` for hver regel; e2e for dialogen (ny fil får en linje i
  `scripts/e2e-areas.mjs`); desktop-test for overvågningen, som venter på tilstand, ikke på tid.
- `pnpm bench` før og efter, hvis placeringen rører fælles layoutkode.
- Hvert trin laves på sin egen gren og merges for sig.

## Ikke med

- Diagram → kode (målrettede rettelser i eksisterende filer). Vurderes, når de tre trin er brugt på et
  rigtigt projekt.
- Kodeimport og synkronisering i MCP-serveren.
- At genskabe skemaet ved at afspille `Up`-metoderne. Håndskrevne ændringer i en migration
  (`migrationBuilder.Sql(…)`, views, triggere) ses derfor ikke.
