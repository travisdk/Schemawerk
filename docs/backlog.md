# Backlog

Åbne punkter fra samtalen om import og kodediagrammer. Nyeste først. Ingen prioritering endnu.

## Import

- **Importér fil direkte (menu).** Én menupost «Importér fil…» åbner filvælgeren med alle understøttede
  endelser, uden format-dialog først. Format udledes af endelsen; `.txt` og `.md` afgøres af indholdet
  (`detect`), og kun ved tvetydighed vises en kort liste. «Importér tekst…» beholder dialogen til indsat tekst.
  Kodeimport forbliver en separat post. Berører `ImportDialogs.tsx`, `toolbar-items.ts`, `file-actions.ts`.
  Estimat: et par timer, plus `pnpm verify` (e2e og desktop-build).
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

- **`zenTopic` (`xmind.ts`)** har komplexitet 17, grænsen er 15. Stående på spærreklinkens baseline.
- **Build-advarsel:** `index-*.js` er over 500 kB. Kendt, ikke en fejl.
- **Commit og branch:** `eef51a0` ligger på `xmind-noter-og-flydende`, ikke pushet, ikke merget til `main`.
