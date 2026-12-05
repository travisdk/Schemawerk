# Backlog

Åbne punkter fra samtalen om import og kodediagrammer. Nyeste først. Ingen prioritering endnu.

## Import

- **XMind: HTML-noter i det nye format.** `notes.html` læses ikke (kun i XMind 8). Springes over med advarsel.
  Mangler et eksempel på strukturen.
- **XMind: flydende emner dybere end roden** springes stadig over med advarsel. Kun roden har fået dem.
- **XMind: flydende emner er ikke afprøvet i appen** ud over den rigtige fil `doktormanden.dk.xmind`
  (tekstlig kontrol og skærmbillede). `test:e2e` og `test:desktop` er ikke kørt for ændringen.

## Kodediagrammer (C#/TypeScript)

- **EF Core: arv (TPH/TPT) understøttes ikke.** Fundet med en prøvemodel: `class Dog : Animal` får ikke
  `Animal`s `Id` og `Name`, så tabellen `Dogs` mangler nøgle. `Animal` og `Cat` (uden DbSet) bliver ikke
  fundet, fordi `findEntities` kun følger type-medlemmer og ikke `bases`. Kræver en valgt strategi (TPH,
  TPT eller TPC), som afgør tabeller og kolonner.
- **EF Core: `OwnsOne`/`OwnsMany` (owned types) springes over** med advarsel. Prøvemodel: `Address`
  kommer ud som egen entitet med FK `HomeId`, i stedet for at være kolonner (`Home_Street`, `Home_City`)
  i `Owners`. Kræver en valgt repræsentation.
- **Fluent-kald uden for listen** springes over med advarsel (`efcore-config.ts`). Liste over understøttede kald bør dokumenteres.

## Kvalitet

- **Build-advarsel:** `index-*.js` er over 500 kB. Kendt, ikke en fejl.
