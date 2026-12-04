# Backlog

Åbne punkter fra samtalen om import og kodediagrammer. Nyeste først. Ingen prioritering endnu.

## Import

- **XMind: HTML-noter i det nye format.** `notes.html` læses ikke (kun i XMind 8). Springes over med advarsel.
  Mangler et eksempel på strukturen.
- **XMind: flydende emner dybere end roden** springes stadig over med advarsel. Kun roden har fået dem.
- **XMind: flydende emner er ikke afprøvet i appen** ud over den rigtige fil `doktormanden.dk.xmind`
  (tekstlig kontrol og skærmbillede). `test:e2e` og `test:desktop` er ikke kørt for ændringen.

## Kodediagrammer (C#/TypeScript)

- **EF Core: arv (TPH/TPT) og owned types** er ikke fundet i koden og ikke testet.
- **EF Core: en eksempelmodel** med arv og owned types bør køres for at se, hvad der præcist kommer ud.
- **Fluent-kald uden for listen** springes over med advarsel (`efcore-config.ts`). Liste over understøttede kald bør dokumenteres.

## Kvalitet

- **Build-advarsel:** `index-*.js` er over 500 kB. Kendt, ikke en fejl.
