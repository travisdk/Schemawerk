# Gør repoet offentligt

Tjekliste til at skifte `travisdk/Schemawerk` fra privat til offentligt som source-available. Synligheden skiftes i
hånden; intet i projektet gør det.

## Skal være i orden først

- [ ] **LICENSE siger «proprietary and confidential».** Ordet «confidential» passer ikke til kode, alle kan læse.
      Overvej at slette «and confidential»; resten af teksten kan stå uændret. Det er en juridisk ændring og er derfor
      ikke foretaget.
- [ ] **Kontakt.** README henviser til projektsiden og GitHub-profilen. Kontrollér, at der faktisk kan kontaktes én af
      stederne.
- [ ] **Adresserne.** `https://schemawerk.henrikjuhl.dk` og `/app` skal svare. 2026-12-13 fandtes domænet ikke i DNS.
- [ ] **Desktop-pakkerne** skal ligge det sted, README og demoen henviser til (`pnpm release`, filerne i
      `dist/release` med `SHA256SUMS`).
- [ ] **Historikken.** Den indeholder stier under `/home/henrik` i `profile.cpuprofile` (commit `d4a4352`, slettet i
      `c7b9ce0`) og `~/Programmering/…/GigBooking` i en tidligere udgave af `docs/efcore.md`. Besluttet 2026-12-13:
      historikken bliver, som den er.
- [ ] **Gentag scanningen** af historikken, hvis der er kommet commits siden:
      `gitleaks git --redact --log-opts=--all .`
- [ ] **Det pushede er det rigtige:** `git push`, og se README på GitHub i lyst og mørkt tema (logo, billeder, GIF og
      Mermaid-diagrammet).

## Beskrivelse og emner

Beskrivelse:

> Diagram editor for mind maps, UML and ER diagrams, with C#/EF Core and TypeScript code to diagram and back.
> Source-available, all rights reserved.

Website: `https://schemawerk.henrikjuhl.dk`

Emner (topics): `diagram-editor`, `uml`, `er-diagram`, `mind-map`, `ef-core`, `csharp`, `typescript`, `react`,
`tauri`, `mcp`, `source-available`

## Indstillinger

| Indstilling                                 | Forslag | Hvorfor                                                              |
| ------------------------------------------- | ------- | -------------------------------------------------------------------- |
| Issues                                      | Fra     | Ingen support er lovet; kontakt går via siden eller profilen.        |
| Discussions, Wiki, Projects                 | Fra     | Bruges ikke; dokumentationen ligger i repoet.                        |
| Sponsorships                                | Fra     |                                                                      |
| Secret scanning og push protection          | Til     | Fanger nøgler, før de bliver offentlige.                             |
| Private vulnerability reporting             | Til     | Sikkerhedsfejl kan meldes uden et offentligt issue.                  |
| Actions                                     | Fra     | Projektet har ingen workflows; forks skal ikke kunne køre noget her. |
| Regel for `main`: ingen force-push/sletning | Til     | Beskytter historikken.                                               |

Pull requests kan komme fra forks. Luk dem venligt: uden en aftale om rettigheder bør andres kode ikke merges.

## Skift synligheden

Settings → General → Danger Zone → Change repository visibility → Public. Alle commits, grene og tags på GitHub bliver
synlige. Kun `main` er pushet.

## Efter skiftet

- [ ] Opret eventuelt en release `v1.0.0` med teksten fra `CHANGELOG.md` og filerne fra `dist/release`.
- [ ] Fastgør projektet på profilen: gå til `https://github.com/travisdk`, vælg **Customize your pins**, sæt kryds ved
      `Schemawerk`, gem, og træk det øverst.
- [ ] Sæt et forhåndsbillede (Settings → General → Social preview), fx `docs/images/readme-class.png`.
- [ ] Åbn repoet i et privat browservindue og se det, som en besøgende gør.
