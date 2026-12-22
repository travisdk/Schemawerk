# Kodeimport til klassediagram: fokus og genkendelse

Et klassediagram af et helt projekt drukner domænemodellen i handlere, DTO’er og infrastruktur. Importen har
derfor et **fokus** og nogle filtre. De er de samme i dialogen, i kommandolinjen og i MCP-serveren, og koden
ligger i `packages/code-sync/src/focus/`. ER-diagrammer af EF Core er beskrevet i [efcore.md](efcore.md).

## Klassediagram eller database

Samme kode kan give tre slags billeder. Dialogen og hjælpen «Hvilken skal jeg vælge?» bruger disse navne:

| Vælg                       | Spørgsmålet                     | Viser                                                  |
| -------------------------- | ------------------------------- | ------------------------------------------------------ |
| Klassediagram: Domænemodel | Hvad handler systemet om?       | Entiteterne og det, de bruger                          |
| Klassediagram: Datamodel   | Hvad bliver gemt?               | Kun de klasser, EF Core gemmer                         |
| Database (ER-diagram)      | Hvordan ligger det i databasen? | Tabeller, kolonner, nøgler og indeks, læst fra EF Core |

I mindre projekter er domænemodellen og datamodellen ofte næsten ens. Forskellen på klassediagram og ER-diagram:
arv er pile mellem klasser, men i databasen ofte én tabel med en kolonne for typen; en owned type er en klasse for
sig, men som regel kolonner i ejerens tabel; mange-til-mange er én linje, men i databasen en ekstra tabel.

## Fokus (klassediagrammer)

**Standard**, når intet fokus er angivet (dialog, kommandolinje og MCP): **datamodellen**, når koden har en EF
Core-model (en `DbContext` med entiteter), ellers **domænemodellen**.

| Fokus                                 | Tager med                                                                                                                                                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Datamodel (EF Core) (`ef`)            | Typerne i DbContext-modellen: entiteter, owned og komplekse typer, koblingsklasser, deres enums og egne baseklasser. Kræver en DbContext.                                                         |
| Domænemodel (`domain`)                | Med DbContext: EF Core-typerne, det de henviser til gennem egenskaber og basetyper (også de interfaces de implementerer), og de enums de bruger. Ellers: domæneområdet. Uden de udeladte grupper. |
| Et eller flere projekter (`projects`) | Typerne i de valgte projekter, uden de udeladte grupper.                                                                                                                                          |
| Alt (`all`)                           | Alle typer.                                                                                                                                                                                       |

I dialogen er datamodellen det ene synlige valg. Domænemodel, Et eller flere projekter, Alt, træet, de udeladte
grupper og «Kun typer tæt på» ligger under **Flere valg**, som er foldet sammen, medmindre noget af det er i brug
(et husket eller gemt valg). Uden en EF Core-model vælges domænemodellen, og dialogen siger det på én linje.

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

- Klassediagrammet: en almindelig association (pil) til entiteten med egenskabens navn (`ArtistId`) og
  multipliciteten `1`, `0..1` (nullable) eller `0..*` (samling). Egenskaben står stadig i klassen. Selve id-typen
  vises ikke som klasse, når dens entitet er med. Er der også en navigation (`Artist` ved siden af `ArtistId`),
  tegnes kun én streg: navigationen.
- ER-diagrammet: se [efcore.md](efcore.md).

«Reference by id» er ikke en egen relationstype. To valg i importen (og i «Opdater fra kode»):

- **Id-referencer uden navigation vises som** `association` (standard) eller `association med «by id»`; i det sidste
  står `«by id»` foran navnet. Stereotypen kan også sættes i hånden på en association: skriv `«by id»` i navnet,
  eller brug «Reference by id» i højreklikmenuen på relationen.
- **Skjul fremmednøgle-felter, der hører til en navigation** (standard: til): `CustomerId` skjules i klassen, når den
  har `Customer Customer` (EF Core-mønsteret), så feltet ikke står to gange. Slås valget fra, vises feltet, stadig
  med én streg.

Gamle filer med relationstypen «Reference by id» konverteres ved åbning til en association med `«by id»`.
Kodeeksport: en association giver en navigation; en association med `«by id»` giver kun id-egenskaben (typen tages fra
målets `Id`, ellers `int`), og findes feltet allerede, tilføjes intet. PlantUML og Mermaid skriver `«by id»` som en
del af navnet.

## Arv fra egne baseklasser

Baseklasser vises med arvepil, også ved `domain` og `ef`. Med **Fold nedarvede medlemmer ind**
(`--fold-inherited`, MCP `foldInherited`) står medlemmerne i stedet i de afledte klasser, så fx `Id: ArtistId`
står direkte på `Artist`. Kun tekniske baseklasser foldes: abstrakte, eller navngivet `Entity`, `AggregateRoot`,
`ValueObject`, `Base…`/`…Base`. En konkret overtype (`Singer : Person`) er en del af modellen og bliver stående.
`Equals`, `GetHashCode`, `ToString`, operatorer, konstruktører og private medlemmer gentages ikke. Bruger en
anden klasse baseklassen som type, bliver den også stående. ER-diagrammet har altid de nedarvede kolonner.

## Skjul fælles basisklasser

**Skjul fælles basisklasser** (`--hide-bases`, MCP `hideBases`, og i dialogen og værktøjslinjen) skjuler en basisklasse,
som mindst tre andre klasser i diagrammet arver fra, fx `Entity<TId>`. Den og pilene til den (også dem fra de klasser,
der arver fra den) fjernes fra visningen, og de afledte klasser viser basisklassens navn uden typeargumenter som
stereotype, fx «Entity». Klasser med to afledte klasser bliver stående. Valget er slået fra som standard.

Intet går tabt: de skjulte elementer ligger i dokumentet (sektionen `hidden`, version 5), og valget kan slås fra igen i
værktøjslinjen. Diagrammet arrangeres igen, når valget skiftes. Ved opdatering fra kode følger skjul-tilstanden
diagrammet. SVG, PNG og PDF viser det skjulte som det ser ud på skærmen; Mermaid og PlantUML tager altid basisklassen og
arven med.

## Udeladte grupper

Ved `domain` og `projects` udelades disse, og datamodellen (`ef`) har kun EF Cores typer. Hver gruppe kan lægges
til ved alle tre (`--role`), og dialogen viser antallet. Reglerne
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
| `domain-event`    | `IDomainEvent`, `DomainEvent`, `INotification` (MediatR), også gennem egne interfaces og basetyper; de tre typer selv hører med                             | Kun i domæneområdet og uden for EF Core-modellen: typer `…Event`, og typer i en mappe eller et navnerum `Events` eller `DomainEvents`                                                 |
| `entry`           |                                                                                                                                                             | `Program`, `Startup`, `DependencyInjection`, `AssemblyReference`                                                                                                                      |
| `extension`       |                                                                                                                                                             | `…Extensions`, eller en klasse med kun udvidelsesmetoder                                                                                                                              |
| `generated`       |                                                                                                                                                             | `.g.cs`, `.Designer.cs`, `.generated.cs`, eller `<auto-generated>`/`@generated` i filens hoved                                                                                        |
| `other`           |                                                                                                                                                             | Ved `domain`: typer uden særlig rolle, som ikke hører til modellen (fx `Result`, `Error` og ubrugte interfaces)                                                                       |

\* Kun **uden for domænet**: en entitet eller et domænebegreb som `LoanRequest` i domænemappen bliver stående.
**Domænehændelser:** enums er ikke selv hændelser, men følger med, når en tilvalgt hændelse bruger dem. En
entitet i EF Core-modellen er aldrig en hændelse, uanset navn. Uden DbContext holder en klasse, der arver fra
`Entity` eller `AggregateRoot`, også fast i modellen, hvis den hedder `…Event`; uden en sådan baseklasse afgør
navnet det, og den kan vælges til som hændelse. Har en entitet en egenskab med hændelser
(`IReadOnlyCollection<IDomainEvent> DomainEvents`), tegnes relationen, når gruppen er valgt til.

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

Gemmes intet fokus for en mappe, gælder standarden. Huskede valg fra tidligere importer bruges uændret.

Dialogen husker fokus, tilvalgte grupper, træets valg, relationsled, «private medlemmer» og indfoldningen pr. mappe (desktop:
mappens fulde sti; web kender den ikke og bruger løsningsfilens eller mappens navn), for de 30 senest brugte.
Kommandolinjen og MCP husker intet ved import; dér angives valgene hver gang. `schemawerk sync` bruger
diagrammets egne.

## Opdatér fra kode

**Opdatér fra kode** og `schemawerk sync` gælder ER-diagrammer og klassediagrammer. Reglerne for, hvad koden og
diagrammet ejer, står i [sync-plan.md](sync-plan.md).

- **ER-diagrammer:** hvilke tabeller der er med, bestemmes af EF Core-modellen, ved import og opdatering ens.
  Fokus, udeladte grupper, træ og relationsled bruges derfor ikke. Kilden (DbContext eller ModelSnapshot) huskes i
  diagrammet, og dialogen lader dig vælge mapper.
- **Klassediagrammer:** dialogen viser de samme valg som importen, udfyldt med dem diagrammet husker (sprog,
  private medlemmer, indfoldning, fokus, tilvalgte grupper, træ og relationsled), uanset hvad der senere er valgt
  for mappen. De kan ændres. **Nulstil til valgene fra importen** sætter dem tilbage til dem, diagrammet først blev
  importeret med. **Vis ændringer** deler listen i «Ændringer i koden» og «På grund af dine nye valg»: den første er
  det, koden ville have ændret med de gamle valg. Når opdateringen anvendes, husker diagrammet de nye valg, også
  hvis intet andet ændres. Elementer, der falder ud, fjernes kun, hvis de er mærket fra koden; det du har tegnet,
  bliver. Fravælges en klasse og vælges til igen, placeres den som et nyt element.
- **Ældre diagrammer:** uden mærker, eller uden et husket fokus, bruges domænemodellen. Et diagram beholder sit
  fokus ved opdatering, selv om standarden er en anden. Et diagram, der er importeret før grupperne
  `repository`, `domain-service` og `domain-event` fandtes, får foreslået dem fjernet ved næste opdatering;
  ændringslisten viser det, før noget anvendes, og grupperne kan sættes på igen i samme dialog.

## Hvor koden blev hentet

Schemawerk husker, hvilken mappe eller hvilke filer et diagram blev importeret fra, og **Opdatér fra kode** og
`schemawerk sync` bruger samme placering uden at spørge. Dialogen viser den, lader dig vælge en anden med de
sædvanlige knapper, og **Glem placeringen** fjerner den. En ny placering huskes, når den er brugt til en opdatering
(eller koden allerede passer til diagrammet).

**Den fulde sti står aldrig i `.swerk`-filen**, som kan deles. Den gemmes i appens lokale indstillinger, knyttet til
dokumentets id:

| Vært           | Hvor                                                                                                            | Hvad                                 |
| -------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Desktop        | Appens lokale lager (`schemawerk.codeSources`, de 200 senest brugte)                                            | Fulde stier                          |
| Web (Chromium) | IndexedDB (`schemawerk-sources`)                                                                                | Browserens mappe- eller filhåndtag   |
| Web (andre)    | IndexedDB                                                                                                       | Kun navnet, som vises ved næste valg |
| Kommandolinje  | `sources.json` i `$SCHEMAWERK_CONFIG_DIR`, ellers `$XDG_CONFIG_HOME`/`%APPDATA%`/`~/.config` under `schemawerk` | Fulde stier                          |

**Relativ sti i filen.** Ligger koden i samme mappetræ som `.swerk`-filen, gemmes desuden en relativ sti i
`metadata.codeSource` (desktop når filen gemmes, kommandolinjen og MCP når de skriver den), så det virker, når
mappen flyttes eller deles. «Samme mappetræ» betyder, at den ene ligger inde i den anden, eller at begge ligger i
samme git-repository. Hjemmemappen, mapperne over den og roden tæller ikke som træ. Samme regel gælder ved læsning,
så en fremmed fil ikke kan pege opdateringen på mapper uden for sit eget træ. Webudgaven kender ingen stier og lader
feltet stå. Den lokalt huskede placering går forud, medmindre filen er flyttet eller kopieret; så prøves filens egen
sti først.

**Når placeringen mangler:**

- Desktop og kommandolinje: er mappen væk eller ikke til at læse, siger dialogen (eller `sync`, med fejlkode) det og
  viser den gamle sti, og du vælger den igen. Desktop-appen må kun læse under hjemmemappen efter en genstart, så en
  kilde uden for den skal vælges igen.
- Chromium: browseren kan kræve, at adgangen gives igen. Det er ét klik på **Giv adgang til «mappen»**.
- Firefox og Safari: browseren kan ikke huske adgang; dialogen viser navnet på den sidst brugte mappe.

## Kommandolinje og MCP

```sh
schemawerk import csharp <mappe> --out model.swerk                       # datamodellen (uden EF Core: domænemodellen)
schemawerk import csharp <mappe> --out m.swerk --focus domain
schemawerk import csharp <mappe> --out m.swerk --project Shop.Domain --project Shop.Application
schemawerk import csharp <mappe> --out m.swerk --role dto --exclude Shop.Domain/Primitives
schemawerk import csharp <mappe> --out m.swerk --around Order --depth 2
schemawerk import csharp <mappe> --out m.swerk --fold-inherited
schemawerk import csharp <mappe> --out m.swerk --hide-bases
schemawerk import csharp <mappe> --out m.swerk --id-references by-id      # id-referencer med «by id»
schemawerk import csharp <mappe> --out m.swerk --show-foreign-keys        # behold CustomerId ved navigationen
schemawerk import csharp <mappe> --out m.swerk --diagram er              # databasen
schemawerk sync m.swerk <mappe>                                          # diagrammets egne valg
schemawerk sync m.swerk                                                  # fra den huskede placering
schemawerk sync m.swerk --forget                                         # glem placeringen
schemawerk sync m.swerk <mappe> --focus ef --role domain-event           # nye valg, som gemmes
```

Gives `--private` eller en af fokus-mulighederne til `sync`, erstatter de **alle** diagrammets valg (det, der ikke
angives, får standardværdien, som ved import), undtagen sprogene og fokus, som beholdes. Ændringer på grund af valgene listes for sig.
`--check` skriver intet. ER-diagrammer afviser mulighederne.

MCP-værktøjet `import_code` har de samme valg (`focus`, `projects`, `roles`, `include`, `exclude`, `around`,
`depth`, `foldInherited`, `hideBases`, `idReferences`, `hideForeignKeys`) og svarer med, hvad der blev udeladt.
