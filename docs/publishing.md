# Gør repoet offentligt

Tjekliste til at skifte `travisdk/Schemawerk` fra privat til offentligt som source-available. Synligheden skiftes i
hånden; intet i projektet gør det. Repoet er offentligt (`PUBLIC`, verificeret med `gh repo view` 2026-12-15) og har
været det siden 2026-12-13.

## Skal være i orden først

- [x] **LICENSE** beskriver softwaren som «proprietary». Ordet «confidential» er slettet (besluttet 2026-12-13), da det
      ikke passer til kode, alle kan læse.
- [x] **Kontakt** går via GitHub-profilen <https://github.com/travisdk>.
- [x] **Ingen døde links.** `schemawerk.henrikjuhl.dk` svarer nu, men webdemoen på `/app/` er stadig pladsholderen, til
      den nye demo er lagt op (sites-projektets `npm run deploy -- schemawerk`). README, demoen (`DOWNLOAD_URL` i
      `apps/web/src/DemoFrame.tsx`) og scripts linker derfor ikke til siden endnu.
- [x] **Historikken.** Den indeholder to steder med lokale mappestier: en profilfil, der blev committet ved en fejl
      (commit `d4a4352`, slettet i `c7b9ce0`), og en tidligere udgave af `docs/efcore.md`. Besluttet 2026-12-13:
      historikken bliver, som den er.
- [x] **Gentag scanningen** af historikken, hvis der er kommet commits siden:
      `gitleaks git --redact --log-opts=--all .`
- [x] **Det pushede er det rigtige:** `main` er pushet og står på samme commit som `origin/main`.
- [ ] Se README på GitHub i lyst og mørkt tema (logo, billeder, GIF og Mermaid-diagrammet).

## Beskrivelse og emner

Beskrivelse:

> Diagram editor for UML, ER, data flow diagrams and mind maps, with C#/EF Core and TypeScript code to diagram and
> back. Free to use, source available.

Website: tomt, indtil siden svarer (se «Efter skiftet»).

Emner (topics): `diagram-editor`, `uml`, `er-diagram`, `mind-map`, `ef-core`, `csharp`, `typescript`, `react`,
`tauri`, `mcp`, `source-available`

## Indstillinger

| Indstilling                                 | Forslag | Hvorfor                                                                          |
| ------------------------------------------- | ------- | -------------------------------------------------------------------------------- |
| Issues                                      | Fra     | Ingen support er lovet; kontakt går via GitHub-profilen.                         |
| Discussions, Wiki, Projects                 | Fra     | Bruges ikke; dokumentationen ligger i repoet.                                    |
| Sponsorships                                | Fra     |                                                                                  |
| Secret scanning og push protection          | Til     | Fanger nøgler, før de bliver offentlige.                                         |
| Private vulnerability reporting             | Til     | Sikkerhedsfejl kan meldes uden et offentligt issue.                              |
| Actions                                     | Til     | CI og byggeworkflow kører der. Workflows fra forks skal godkendes, før de kører. |
| Regel for `main`: ingen force-push/sletning | Til     | Beskytter historikken.                                                           |

Pull requests kan komme fra forks. Luk dem venligt: uden en aftale om rettigheder bør andres kode ikke merges.

## Skift synligheden

Settings → General → Danger Zone → Change repository visibility → Public. Alle commits, grene og tags på GitHub bliver
synlige. Kun `main` er pushet.

## Byg og hent pakkerne

`.github/workflows/build.yml` startes i hånden og laver pakkerne til Linux og Windows med én `SHA256SUMS`, gemt i 30
dage som artifactet `schemawerk-packages`. På et offentligt repo kan alle, der er logget ind på GitHub, hente det.

```bash
gh workflow run build.yml --ref main
pnpm fetch:release   # seneste grønne kørsel på main → dist/release
```

Linux bygges på `ubuntu-22.04`, den ældste runner GitHub tilbyder, så pakkerne ikke kræver en nyere glibc end
almindelige systemer har; `ci.yml` tester på samme system. `ubuntu-22.04` udfases 17. april 2027 med korte afbrydelser
fra marts (actions/runner-images#14254). Skift da til `ubuntu-24.04` i begge workflows, og ret README.

`fetch:release` kræver `gh` og erstatter kun de gamle filer i `dist/release`, når `SHA256SUMS` passer.

## Efter skiftet

- [ ] Opdatér beskrivelsen på GitHub i hånden (repoets forside → tandhjulet ved «About») med teksten under
      «Beskrivelse og emner»; den gamle siger «all rights reserved», som ikke passer med licensen.
- [ ] Når `schemawerk.henrikjuhl.dk` svarer: sæt links til siden og webdemoen ind i README igen, sæt `DOWNLOAD_URL` i
      `DemoFrame.tsx` (og ret `demo.spec.ts`), og udfyld repoets Website-felt med `https://schemawerk.henrikjuhl.dk`.
- [ ] Opret eventuelt en release `v1.0.0-beta.3` med teksten fra `CHANGELOG.md` og filerne fra `dist/release`.
- [ ] Fastgør projektet på profilen: gå til `https://github.com/travisdk`, vælg **Customize your pins**, sæt kryds ved
      `Schemawerk`, gem, og træk det øverst.
- [ ] Sæt et forhåndsbillede (Settings → General → Social preview), fx `docs/images/readme-class.png`.
- [ ] Åbn repoet i et privat browservindue og se det, som en besøgende gør.
