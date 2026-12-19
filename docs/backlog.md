# Backlog

Åbne punkter fra samtalen om import og kodediagrammer. Nyeste først. Ingen prioritering endnu.

## Nye diagramtyper (1.1)

- **C4-diagrammer** (kontekst, container, komponent): faste elementtyper person, softwaresystem, container, komponent og
  database; navn, teknologi og beskrivelse på hver boks; import og eksport af C4-PlantUML og Mermaid C4. Deler bokse,
  zoner, pile og ikoner med Arkitekturoversigt.
- **C4-containerdiagram genereret fra en .NET-solution** (senere): projekter og referencer, opdateret fra koden uden at
  miste layoutet.

## Import

- **XMind: HTML-noter i det nye format.** `notes.html` læses ikke (kun i XMind 8). Springes over med advarsel.
  Mangler et eksempel på strukturen.
- **XMind: flydende emner dybere end roden** springes stadig over med advarsel. Kun roden har fået dem.
- **XMind: flydende emner er ikke afprøvet i appen** ud over den rigtige fil `doktormanden.dk.xmind`
  (tekstlig kontrol og skærmbillede). `test:e2e` og `test:desktop` er ikke kørt for ændringen.

## Kodediagrammer (C#/TypeScript)

- **EF Core: begrænsninger** (se `docs/efcore.md`): `ToJson`/`ComplexCollection` (JSON-kolonner) giver advarsel;
  `HasConversion` med en konverterklasse giver advarsel og bruger egenskabens type; kæder i løkker og `if` i
  `OnModelCreating` (fx navngivning i en `foreach`) læses ikke; hjælpemetoder med `ModelBuilder` læses altid, også
  hvis konteksten ikke kalder dem; DbContext-importen kender ikke leverandøren, så SQL Servers automatiske filter på
  unikke indekser over valgfrie kolonner ses kun i ModelSnapshot. ModelSnapshot er den præcise kilde.
- **Nullable fra projektfiler i web:** browseren kan ikke læse mapperne over den valgte; en `Nullable` i en overliggende
  `Directory.Build.props` ses kun, hvis løsningens mappe vælges. Desktop og kommandolinjen læser opad.
- **EF Core: generering** udtrykker kun tabeller (ER-diagrammet kender ikke arv, owned eller komplekse typer), og
  tekststandardværdier og kommentarer bevares ikke.
- **EF Core: ASP.NET Identity** bruger de syv standardtabeller; en `IdentityDbContext` med ekstra tabeller fra
  nyere versioner (fx passkeys) får dem ikke med uden ModelSnapshot.
- **SQL-import: `ON UPDATE`** (og indeks på udtryk) kan modellen ikke udtrykke; de springes over med advarsel.
- **Fluent-kald uden for listen** springes over med advarsel (`efcore-chain.ts`); listen står i `docs/efcore.md`.

## Kvalitet

- Med rette vinkler kan en linje krydse en relationstekst, fx PaymentMethods i eShop Ordering-klassediagrammet. Fundet af layoutmålingen.
- **Build-advarsel:** `index-*.js` er over 500 kB. Kendt, ikke en fejl.
