# Kodeimport til klassediagram: fokus og genkendelse

Et klassediagram af et helt projekt drukner domænemodellen i handlere, DTO’er og infrastruktur. Importen har
derfor et **fokus** og nogle filtre. De er de samme i dialogen, i kommandolinjen og i MCP-serveren, og koden
ligger i `packages/code/src/focus/`. ER-diagrammer af EF Core er beskrevet i [efcore.md](efcore.md).

## Fokus

| Fokus                                 | Tager med                                                                                                                                                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domænemodel (`domain`, standard)      | Med DbContext: EF Core-typerne, det de henviser til gennem egenskaber og basetyper (også de interfaces de implementerer), og de enums de bruger. Ellers: domæneområdet. Uden de udeladte grupper. |
| Kun EF Core-entiteter (`ef`)          | Typerne i DbContext-modellen: entiteter, owned og komplekse typer, koblingsklasser, deres enums og egne baseklasser. Kræver en DbContext.                                                         |
| Ét eller flere projekter (`projects`) | Typerne i de valgte projekter, uden de udeladte grupper.                                                                                                                                          |
| Alt (`all`)                           | Alle typer.                                                                                                                                                                                       |

**Domænet** er projekter med `Domain` eller `Core` som led i navnet (`Shop.Domain`). Findes ingen, er det typer i
mapper eller navnerum der hedder `Domain`, `Core` eller `Entities`. Findes heller ikke det (og ingen DbContext),
tages alt med, som ikke er en udeladt gruppe, og importen siger det i en advarsel.

**Modellen, når der er en DbContext:** udgangspunktet er typerne i EF Core-modellen. Derfra følges typerne i felter,
egenskaber, basetyper og implementerede interfaces, så længe de ikke tilhører en udeladt gruppe. Desuden kommer de
enums i domæneområdet med, som en valgt types metoder returnerer eller tager som parameter. Et interface eller en enum
tages altså **kun** med, når modellen bruger den; at ligge i domæneprojektet er ikke nok. Resten af domæneområdet (fx
`Result`, `Error` og ubrugte interfaces) er udeladt under `other` og kan tilvælges.

**Projekter** findes ud fra `.csproj`, løsningsfiler (`.sln`, `.slnx`) og `package.json`. Uden projektfil er den
øverste mappe projektet. Vælg løsningens mappe, så alle projekter kan ses.

## Stærkt typede id’er

En type er et stærkt typet id, når den kun omslutter en nøgleværdi (`Guid`, heltal, `Ulid` eller `string`, evt.
sammen med `bool`-flag), og den er en entitets id: entiteten har `Id` eller `<Navn>Id` af typen (også arvet, fx
`Artist : Entity<ArtistId>`), eller typen hedder `<Entitet>Id`. `record struct`, `record`, `struct` og `class`
genkendes.

En egenskab af id-typen et andet sted er en **reference via id**, også uden navigation:

- Klassediagrammet: en stiplet pil til entiteten med teksten `«id» ArtistId` og multipliciteten `1`, `0..1`
  (nullable) eller `0..*` (samling). Egenskaben står stadig i klassen. Selve id-typen vises ikke som klasse, når
  dens entitet er med. Har klassen også en navigation (`Artist` ved siden af `ArtistId`), vises kun den.
- ER-diagrammet: se [efcore.md](efcore.md).

PlantUML og Mermaid har ingen egen pil til det; referencen eksporteres som en afhængighed og genkendes på
`«id»` i teksten ved import.

## Arv fra egne baseklasser

Baseklasser vises med arvepil, også ved `domain` og `ef`. Med **Fold nedarvede medlemmer ind**
(`--fold-inherited`, MCP `foldInherited`) står medlemmerne i stedet i de afledte klasser, så fx `Id: ArtistId`
står direkte på `Artist`. Kun tekniske baseklasser foldes: abstrakte, eller navngivet `Entity`, `AggregateRoot`,
`ValueObject`, `Base…`/`…Base`. En konkret overtype (`Singer : Person`) er en del af modellen og bliver stående.
`Equals`, `GetHashCode`, `ToString`, operatorer, konstruktører og private medlemmer gentages ikke. Bruger en
anden klasse baseklassen som type, bliver den også stående. ER-diagrammet har altid de nedarvede kolonner.

## Udeladte grupper

Ved `domain` og `projects` udelades disse. Hver gruppe kan tilvælges igen, og dialogen viser antallet. Reglerne
står samlet i `focus/roles.ts`; en ny regel er en linje i en af tabellerne. **Arv og interfaces prøves før navne**,
og arven følges gennem egne typer (`ICommand : IRequest` gør også dem der implementerer `ICommand`, til commands).

| Gruppe (`--role`) | Arver eller implementerer                                                                                                                                   | Ellers efter navn eller placering                                                                                                                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test`            |                                                                                                                                                             | Testprojekt: navnet ender på `Test(s)`, eller `.csproj` henviser til xunit, NUnit, MSTest m.fl.                                                                                       |
| `dbcontext`       | `…DbContext`                                                                                                                                                | `…DbContext`                                                                                                                                                                          |
| `migration`       | `Migration`, `ModelSnapshot`                                                                                                                                | Mappen `Migrations`                                                                                                                                                                   |
| `validator`       | `AbstractValidator`, `IValidator`                                                                                                                           | `…Validator`                                                                                                                                                                          |
| `handler`         | `IRequestHandler`, `INotificationHandler`, `IStreamRequestHandler`, `IPipelineBehavior`, `ICommandHandler`, `IQueryHandler`, `IConsumer`, `IHandleMessages` | `…Handler`, `…Behavior` \*                                                                                                                                                            |
| `message`         | `IRequest`, `IStreamRequest`, `IBaseRequest`, `ICommand`, `IQuery`                                                                                          | `…Command`, `…Query` \*                                                                                                                                                               |
| `controller`      | `Controller`, `ControllerBase`, `ApiController`, `IEndpoint`, `ICarterModule`, `CarterModule`, `Endpoint`, `Hub`                                            | `…Controller`; `…Endpoint(s)` \*                                                                                                                                                      |
| `dto`             |                                                                                                                                                             | `…Dto`, `…ViewModel`, `…Vm`, `…Request`, `…Response`, mapperne `DTOs` og `ViewModels` \*                                                                                              |
| `mapping`         | `Profile`, `IRegister`, `IMapFrom`                                                                                                                          | `…MappingProfile`, `…MapperConfig`                                                                                                                                                    |
| `infrastructure`  | `IEntityTypeConfiguration`, `BackgroundService`, `IHostedService`, `IDesignTimeDbContextFactory`                                                            | Projekter som `Infrastructure`, `Persistence`, `Presentation`, `WebAPI`, `Api`, `Web`, `UI` \*                                                                                        |
| `repository`      | `IUnitOfWork`, `I…Repository` (også generiske som `IRepository<T>` og `IReadRepository<T>`): klasser der implementerer dem, og interfaces der arver fra dem | Et interface der selv hedder `IUnitOfWork` eller `I…Repository`                                                                                                                       |
| `domain-service`  |                                                                                                                                                             | Kun i domæneområdet og uden for EF Core-modellen: klasser `…Service`, interfaces `I…Service`, og klasser og interfaces i en mappe eller et navnerum `Services` eller `DomainServices` |
| `entry`           |                                                                                                                                                             | `Program`, `Startup`, `DependencyInjection`, `AssemblyReference`                                                                                                                      |
| `extension`       |                                                                                                                                                             | `…Extensions`, eller en klasse med kun udvidelsesmetoder                                                                                                                              |
| `generated`       |                                                                                                                                                             | `.g.cs`, `.Designer.cs`, `.generated.cs`, eller `<auto-generated>`/`@generated` i filens hoved                                                                                        |
| `other`           |                                                                                                                                                             | Ved `domain`: typer uden særlig rolle, som ikke hører til modellen (fx `Result`, `Error` og ubrugte interfaces)                                                                       |

\* Kun **uden for domænet**: en entitet eller et domænebegreb som `LoanRequest` i domænemappen bliver stående.
Infrastrukturprojekter genkendes kun på navnet, når løsningen har mere end ét projekt. EF Cores egne typer er
altid med i domænemodellen, uanset navn (en entitet må gerne hedde `CleaningService`). En DbContext der
implementerer `IUnitOfWork`, hører til `dbcontext`. Ved flere typer med samme navn vinder domænets, derefter den i
DbContext’ens projekt.

## Træet og relationsled

- Træet viser projekter og derunder navnerum (C#) eller mapper (TypeScript) med valgte/alle typer. Til- og
  fravalg går forud for fokus; den længste sti vinder. Et nyt fokus nulstiller træets valg.
- **Kun typer tæt på:** vælg en eller flere startklasser og et antal relationsled (arv, implementering, felter og
  egenskaber og referencer via id, begge veje). Kun typer blandt de allerede valgte følges.

## TypeScript

Tests (`*.test.ts`, `*.spec.ts`, mapperne `__tests__`, `__mocks__`, `test(s)`, `e2e`), konfiguration (`*.config.ts`) og
genererede filer udelades. Pakker (`package.json`) vælges som projekter, mapper i træet. Der er ingen regler for
domæne eller applikationslogik efter navn.

## Huskede valg

Dialogen husker fokus, tilvalgte grupper, træets valg, relationsled, «private medlemmer» og indfoldningen pr. mappe (desktop:
mappens fulde sti; web kender den ikke og bruger løsningsfilens eller mappens navn), for de 30 senest brugte.
Kommandolinjen og MCP husker intet; dér angives valgene hver gang.

## Opdatér fra kode

**Opdatér fra kode** og `schemawerk sync` gælder ER-diagrammer og klassediagrammer. Reglerne for, hvad koden og
diagrammet ejer, står i [sync-plan.md](sync-plan.md).

- **ER-diagrammer:** hvilke tabeller der er med, bestemmes af EF Core-modellen, ved import og opdatering ens.
  Fokus, udeladte grupper, træ og relationsled bruges derfor ikke. Kilden (DbContext eller ModelSnapshot) huskes i
  diagrammet, og dialogen lader dig vælge mapper.
- **Klassediagrammer:** diagrammet husker sprog, private medlemmer, indfoldning, fokus og filtre fra importen og
  bruger dem igen, uanset hvad der senere er valgt for mappen. Uden mærker (ældre diagrammer) bruges
  domænemodellen. Et diagram, der er importeret før grupperne `repository` og `domain-service` fandtes, får
  derfor foreslået repositories og domænetjenester fjernet ved næste opdatering; ændringslisten viser dem, før noget
  anvendes, og grupperne kan vælges til ved en ny import.

## Kommandolinje og MCP

```sh
schemawerk import csharp <mappe> --out model.swerk                       # domænemodellen
schemawerk import csharp <mappe> --out m.swerk --focus ef
schemawerk import csharp <mappe> --out m.swerk --project Shop.Domain --project Shop.Application
schemawerk import csharp <mappe> --out m.swerk --role dto --exclude Shop.Domain/Primitives
schemawerk import csharp <mappe> --out m.swerk --around Order --depth 2
schemawerk import csharp <mappe> --out m.swerk --fold-inherited
```

MCP-værktøjet `import_code` har de samme valg (`focus`, `projects`, `roles`, `include`, `exclude`, `around`,
`depth`, `foldInherited`) og svarer med, hvad der blev udeladt.
