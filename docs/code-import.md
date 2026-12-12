# Kodeimport til klassediagram: fokus og genkendelse

Et klassediagram af et helt projekt drukner domænemodellen i handlere, DTO’er og infrastruktur. Importen har
derfor et **fokus** og nogle filtre. De er de samme i dialogen, i kommandolinjen og i MCP-serveren, og koden
ligger i `packages/code/src/focus/`. ER-diagrammer af EF Core er beskrevet i [efcore.md](efcore.md).

## Fokus

| Fokus                                 | Tager med                                                                                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Domænemodel (`domain`, standard)      | Med DbContext: EF Core-typerne og alt de henviser til gennem egenskaber og basetyper, samt domænets enums og interfaces. Ellers: domænet. |
| Kun EF Core-entiteter (`ef`)          | Præcis typerne i DbContext-modellen: entiteter, owned og komplekse typer, koblingsklasser og de enums de bruger. Kræver en DbContext.     |
| Ét eller flere projekter (`projects`) | Typerne i de valgte projekter, uden de udeladte grupper.                                                                                  |
| Alt (`all`)                           | Alle typer.                                                                                                                               |

**Domænet** er projekter med `Domain` eller `Core` som led i navnet (`Shop.Domain`). Findes ingen, er det typer i
mapper eller navnerum der hedder `Domain`, `Core` eller `Entities`. Findes heller ikke det (og ingen DbContext),
tages alt med, som ikke er en udeladt gruppe, og importen siger det i en advarsel.

**Projekter** findes ud fra `.csproj`, løsningsfiler (`.sln`, `.slnx`) og `package.json`. Uden projektfil er den
øverste mappe projektet. Vælg løsningens mappe, så alle projekter kan ses.

## Udeladte grupper

Ved `domain` og `projects` udelades disse. Hver gruppe kan tilvælges igen, og dialogen viser antallet. Reglerne
står samlet i `focus/roles.ts`; en ny regel er en linje i en af tabellerne. **Arv og interfaces prøves før navne**,
og arven følges gennem egne typer (`ICommand : IRequest` gør også dem der implementerer `ICommand`, til commands).

| Gruppe (`--role`) | Arver eller implementerer                                                                                                                                   | Ellers efter navn eller placering                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `test`            |                                                                                                                                                             | Testprojekt: navnet ender på `Test(s)`, eller `.csproj` henviser til xunit, NUnit, MSTest m.fl. |
| `dbcontext`       | `…DbContext`                                                                                                                                                | `…DbContext`                                                                                    |
| `migration`       | `Migration`, `ModelSnapshot`                                                                                                                                | Mappen `Migrations`                                                                             |
| `validator`       | `AbstractValidator`, `IValidator`                                                                                                                           | `…Validator`                                                                                    |
| `handler`         | `IRequestHandler`, `INotificationHandler`, `IStreamRequestHandler`, `IPipelineBehavior`, `ICommandHandler`, `IQueryHandler`, `IConsumer`, `IHandleMessages` | `…Handler`, `…Behavior` \*                                                                      |
| `message`         | `IRequest`, `IStreamRequest`, `IBaseRequest`, `ICommand`, `IQuery`                                                                                          | `…Command`, `…Query` \*                                                                         |
| `controller`      | `Controller`, `ControllerBase`, `ApiController`, `IEndpoint`, `ICarterModule`, `CarterModule`, `Endpoint`, `Hub`                                            | `…Controller`; `…Endpoint(s)` \*                                                                |
| `dto`             |                                                                                                                                                             | `…Dto`, `…ViewModel`, `…Vm`, `…Request`, `…Response`, mapperne `DTOs` og `ViewModels` \*        |
| `mapping`         | `Profile`, `IRegister`, `IMapFrom`                                                                                                                          | `…MappingProfile`, `…MapperConfig`                                                              |
| `infrastructure`  | `IEntityTypeConfiguration`, `BackgroundService`, `IHostedService`, `IDesignTimeDbContextFactory`; en klasse der implementerer `I…Repository`                | Projekter som `Infrastructure`, `Persistence`, `Presentation`, `WebAPI`, `Api`, `Web`, `UI` \*  |
| `entry`           |                                                                                                                                                             | `Program`, `Startup`, `DependencyInjection`, `AssemblyReference`                                |
| `extension`       |                                                                                                                                                             | `…Extensions`, eller en klasse med kun udvidelsesmetoder                                        |
| `generated`       |                                                                                                                                                             | `.g.cs`, `.Designer.cs`, `.generated.cs`, eller `<auto-generated>`/`@generated` i filens hoved  |
| `other`           |                                                                                                                                                             | Ved `domain`: typer uden særlig rolle, der ikke hører til domænet (fx domænetjenester)          |

\* Kun **uden for domænet**: en entitet eller et domænebegreb som `LoanRequest` i domænemappen bliver stående.
Infrastrukturprojekter genkendes kun på navnet, når løsningen har mere end ét projekt. EF Cores egne typer er
altid med i domænemodellen, uanset navn. Ved flere typer med samme navn vinder domænets, derefter den i
DbContext’ens projekt.

## Træet og relationsled

- Træet viser projekter og derunder navnerum (C#) eller mapper (TypeScript) med valgte/alle typer. Til- og
  fravalg går forud for fokus; den længste sti vinder. Et nyt fokus nulstiller træets valg.
- **Kun typer tæt på:** vælg en eller flere startklasser og et antal relationsled (arv, implementering, felter og
  egenskaber, begge veje). Kun typer blandt de allerede valgte følges.

## TypeScript

Tests (`*.test.ts`, `*.spec.ts`, mapperne `__tests__`, `__mocks__`, `test(s)`, `e2e`), konfiguration (`*.config.ts`) og
genererede filer udelades. Pakker (`package.json`) vælges som projekter, mapper i træet. Der er ingen regler for
domæne eller applikationslogik efter navn.

## Huskede valg

Dialogen husker fokus, tilvalgte grupper, træets valg, relationsled og «private medlemmer» pr. mappe (desktop:
mappens fulde sti; web kender den ikke og bruger løsningsfilens eller mappens navn), for de 30 senest brugte.
Kommandolinjen og MCP husker intet; dér angives valgene hver gang.

## Opdatér fra kode

**Opdatér fra kode** og `schemawerk sync` gælder kun ER-diagrammer. Fokus, udeladte grupper, træ og relationsled
vælger typer til _klassediagrammer_ og bruges derfor ikke: hvilke tabeller der er i et ER-diagram, bestemmes af EF
Core-modellen, ved import og opdatering ens. Opdateringen bruger den kilde (DbContext eller ModelSnapshot),
diagrammet er læst fra, og ændrer ikke de huskede valg.

## Kommandolinje og MCP

```sh
schemawerk import csharp <mappe> --out model.swerk                       # domænemodellen
schemawerk import csharp <mappe> --out m.swerk --focus ef
schemawerk import csharp <mappe> --out m.swerk --project Shop.Domain --project Shop.Application
schemawerk import csharp <mappe> --out m.swerk --role dto --exclude Shop.Domain/Primitives
schemawerk import csharp <mappe> --out m.swerk --around Order --depth 2
```

MCP-værktøjet `import_code` har de samme valg (`focus`, `projects`, `roles`, `include`, `exclude`, `around`,
`depth`) og svarer med, hvad der blev udeladt.
