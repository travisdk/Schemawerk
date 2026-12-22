# EF Core i kodeimport og -eksport

I dialogen hedder valget **Database (ER-diagram)**; klassediagrammet af de samme klasser hedder **Datamodel
(EF Core)**, se [code-import.md](code-import.md).

`packages/code-sync` læser en EF Core-model i C# og laver et ER-diagram af den (tabeller, kolonner, nøgler,
relationer), og genererer C# med EF Core ud fra et ER-diagram. Kilden er enten **DbContext og
entitetsklasserne** eller **ModelSnapshot** fra migrationerne (EF Cores færdigberegnede model).

Kommandolinjen: `schemawerk import csharp <mappe> --diagram er [--ef-source context|snapshot]`.
**ModelSnapshot er forvalgt**, når filerne indeholder en: den er EF Cores egen, færdigberegnede model og dermed den
mest præcise kilde. I dialogen «Importér kode» er den valgt på forhånd (med en forklaring), og i kommandolinjen
bruges den uden `--ef-source` (med en besked på stderr). DbContext vælges med «DbContext og entitetsklasser» i
dialogen eller `--ef-source context`.

## Hvad der bliver til tabeller

Entiteter er `DbSet<T>`-typerne, typer der konfigureres med `Entity<T>`/`IEntityTypeConfiguration<T>`,
koblingsklasser fra `UsingEntity<T>`, og alt der kan nås via navigationer til klasser i kildekoden.
En baseklasse bliver kun en entitet, hvis den selv er et `DbSet` eller er konfigureret; ellers giver den
bare sine egenskaber videre (som `Entity<TId>` i Clean Architecture-projekter; typeparametre bindes til de
faktiske typer). Tabelnavn: `ToTable`/`ToView`, `[Table]`, `DbSet`-navnet, klassenavnet (i den rækkefølge).

Egenskaber medtages efter EF Cores egne regler: offentlige egenskaber med `set`/`init` (også `private set`),
og alt der nævnes i `Property(…)`. Skrivebeskyttede samlinger af entiteter er navigationer (også når de
kun har et privat felt). `[NotMapped]` og `Ignore` udelader.

## Stærkt typede id’er

Typer der omslutter en nøgle og er en entitets id (reglerne står i [code-import.md](code-import.md)) behandles
også uden konfiguration:

- Kolonnen får den omsluttede type (`ArtistId(Guid)` → `uuid`). En konfigureret `HasConversion` eller
  kolonnetype går forud. En `record`-id er aldrig en entitet.
- En egenskab af en anden entitets id-type bliver en fremmednøgle med relation, også uden navigation og uden
  `HasOne`: `zero-or-more → one`, eller `zero-or-one` når den er nullable. Er relationen allerede sat op
  (`HasOne<Artist>().WithMany().HasForeignKey(…)` eller en navigation), laves der ikke en ekstra.
- En samling af id’er (`List<TagId>`) er én tekstkolonne (JSON) og en mange-til-mange-relation uden
  fremmednøgle. Databasen har dér ingen constraint; relationen viser modellens sammenhæng.
- Nedarvede egenskaber (`Entity<TId>.Id`) er kolonner i entitetens tabel.

Id’er i owned og komplekse typer (fx en ordrelinje der er owned) giver ikke en relation.

`Ignore(…)` på en navigation betyder, at typen ikke medtages gennem den.

## Nullable

Om `string` og andre referencetyper uden `?` er påkrævede, afgøres som i MSBuild og compileren (`msbuild.ts`):

1. `#nullable enable|disable|restore` i kildefilen gælder fra sin linje, og det direktiv der står før typen
   vinder (`enable annotations` tæller; `… warnings` ændrer ikke annotationerne).
2. Ellers projektets `<Nullable>`: `enable` og `annotations` slår det til, alt andet (også intet) er slået fra.
   Det læses i MSBuilds rækkefølge: nærmeste `Directory.Build.props` (og dem den selv importerer opad med
   `GetPathOfFileAbove`), projektfilen (`.csproj`) med sine `<Import>`, nærmeste `Directory.Packages.props` og til
   sidst nærmeste `Directory.Build.targets`; sidste tildeling vinder. Betingelsen `'$(Nullable)' == ''` (og
   `!=`) forstås; andre betingelser, og `<Choose>`, springes over med en advarsel. En kildefil hører til den
   nærmeste `.csproj` i dens mappe eller mapperne ovenfor.
3. **Reserve:** findes ingen projektfil til filen, gættes der som før (en referencetype med `?`, en `null!`-
   initialisering eller `#nullable enable` i koden), og importen siger det i en advarsel («No project file …
   guessed from the code»).

Projektfilerne følger med, når en mappe vælges: i dialogen og kommandolinjen læses `.csproj`, `.props` og
`.targets` sammen med kildefilerne (de tæller ikke som kildefiler), og kommandolinjen og desktop-appen tager
også `Directory.Build.props` m.fl. og den nærmeste `.csproj` fra mapperne _ovenfor_ den valgte med (som
`../Directory.Build.props`). Browseren (web) kan kun læse det der er valgt: vælg løsningens mappe, eller tag
`.csproj`-filen med, hvis `Nullable` står i en overliggende `Directory.Build.props`. MCP-serveren har ingen
kodeimport. ModelSnapshot kender nullable præcist og bruger ingen af delene.

## Understøttet

**Attributter:** `Table`, `Column` (navn og `TypeName`), `Key`, `PrimaryKey`, `Required`, `MaxLength`,
`StringLength`, `Precision`, `NotMapped`, `ForeignKey` (på egenskab og navigation), `InverseProperty`,
`Keyless`, `Owned`, `ComplexType`, `Index` (flere kolonner, `IsUnique`, `Name`; flere attributter pr. klasse).
Andre attributter ignoreres uden advarsel.

**Fluent API** (`Entity<T>`, `IEntityTypeConfiguration<T>`, `EntityTypeBuilder<T>`, hjælpemetoder med en
`ModelBuilder`-parameter og ModelSnapshot):

| Område             | Kald                                                                                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nøgler og tabeller | `HasKey`, `HasNoKey`, `HasAlternateKey` (som et unikt indeks), `ToTable` (navn, skema, `(string)null`), `ToView`, `Ignore`                                                                                          |
| Kolonner           | `Property` (også `Property<T>("navn")` for skyggeegenskaber og felter), `HasColumnName`, `HasColumnType`, `HasMaxLength`, `HasPrecision`, `HasDefaultValue`, `HasDefaultValueSql`, `IsRequired`, `HasField`         |
| Indekser           | `HasIndex(...)` (flere kolonner, navn som andet argument), `IsUnique`, `HasFilter`, `HasDatabaseName`                                                                                                               |
| Konvertering       | `HasConversion<T>()` (typen bliver kolonnetypen), `HasConversion(x => x.Value, …)` (typen af medlemmet), enums som tal (underliggende type) eller tekst                                                             |
| Relationer         | `HasOne`/`HasMany` (også `HasOne<T>()` og `HasMany<T>("felt")`), `WithOne`/`WithMany`, `HasForeignKey` (også sammensat og `<T>`), `HasPrincipalKey`, `OnDelete`, `Navigation(…).HasField/IsRequired`, `UsingEntity` |
| Arv                | `HasBaseType`, `HasDiscriminator`, `UseTphMappingStrategy`, `UseTptMappingStrategy`, `UseTpcMappingStrategy`                                                                                                        |
| Owned og komplekse | `OwnsOne`, `OwnsMany`, `WithOwner`, `ComplexProperty` (alle med indlejret konfiguration)                                                                                                                            |

**Konventioner:** primærnøgle `Id`/`<Type>Id`; fremmednøgle `<Navigation>Id`, `<Type>Id`, `<Navigation><Nøgle>`;
skygge-fremmednøgle `<Navigation><Nøgle>` (`<Type><Nøgle>` uden navigation); navigationer parres via
`[InverseProperty]` eller den eneste ubrugte navigation tilbage; en relation er påkrævet ved
`[Required]`, `IsRequired()`, en ikke-nullable fremmednøgle eller en ikke-nullable navigation i nullable-kontekst.

### Arv

- **TPH** (standard): én tabel med alle kolonner; afledte typers kolonner er valgfrie; en discriminator
  (`Discriminator`, eller navn og type fra `HasDiscriminator`) tilføjes. Relationer til og fra afledte typer
  bruger rodens tabel.
- **TPT** (`UseTptMappingStrategy`, eller `ToTable` på en afledt type): en tabel pr. type; de afledte får rodens
  nøgle og en identificerende relation til basetabellen.
- **TPC** (`UseTpcMappingStrategy`): en tabel pr. konkret type med alle kolonner; abstrakte typer har ingen tabel.

### Owned og komplekse typer

- `OwnsOne` og `ComplexProperty` (og `[Owned]`/`[ComplexType]` på typen) bliver kolonner i ejerens tabel med
  præfiks `Navigation_` (indlejret: `Address_Geo_Lat`). `HasColumnName` i den indlejrede konfiguration vinder.
  Bruges en owned/kompleks type flere steder, er alle brug det.
- `OwnsOne` med `ToTable` er en egen tabel; nøglen er fremmednøglen til ejeren (`<Ejer><Nøgle>`, eller
  `WithOwner().HasForeignKey`).
- `OwnsMany` er en egen tabel med fremmednøgle til ejeren (`<Ejer><Nøgle>`) og en skygge-nøgle `Id`. Tabellen hedder
  som den owned type (`Phone`), eller `ToTable`; bruges den owned type af flere samlinger (`Phones` og `Faxes`),
  hedder tabellerne `<Ejerens tabel>_<Navigation>` (`Customers_Phones`). Det er målt mod rigtig EF Core.

### Mange-til-mange

Uden egen klasse laves koblingstabellen som i EF Core: `<A><B>` (alfabetisk), kolonner `<NavigationPåModsiden><Nøgle>`
(`PostsId`, `TagsId`), sammensat nøgle. `UsingEntity` giver eget navn, egne kolonner (`Property<T>`; en værditype er
påkrævet) og fremmednøglenavne. Er koblingen en klasse (`UsingEntity<PostTag>`), er den en almindelig entitet; har
den ingen egen nøgle, får den en sammensat nøgle af de to fremmednøgler.

### ASP.NET Identity

`IdentityDbContext<TUser, TRole, TKey>` giver de syv standardtabeller (`AspNetUsers`, `AspNetRoles`,
`AspNetUserRoles`, `AspNetUserClaims`, `AspNetUserLogins`, `AspNetUserTokens`, `AspNetRoleClaims`) med
nøgletypen fra `TKey` (tekst som standard); brugerklassens egne egenskaber lægges i `AspNetUsers`.

## Springes over uden advarsel (påvirker ikke tabellerne, eller kan ikke vises)

`HasQueryFilter`, `HasData`, `HasComment`, `HasConstraintName`, `HasValue`,
`IsComplete`, `ToSqlQuery`, `ToFunction`, `HasCheckConstraint`, `HasTrigger`, `IsTemporal`, `IsMemoryOptimized`,
`IsClustered`, `IsConcurrencyToken`, `IsRowVersion`, `IsUnicode`, `IsFixedLength`, `ValueGenerated*`,
`UsePropertyAccessMode`, `AutoInclude`, `HasSentinel`, alle `UseIdentity*`/`UseSerial*`/`UseHiLo*`/`UseSequence`
(nøglen vises som almindelig nøgle), og på modelniveau `ApplyConfiguration`, `ApplyConfigurationsFromAssembly`
(konfigurationsklasser læses altid), `HasDefaultSchema`, `HasSequence`, `HasAnnotation`, `HasPostgresExtension`,
`HasDbFunction`, `UseCollation` m.fl., samt `Ignore<T>()`/`Owned<T>()`. Indeksenes `IsDescending`, `IncludeProperties`,
`IsClustered` og `HasMethod` vises ikke. Skemaer (`HasDefaultSchema`, skema i
`ToTable`) indgår ikke i tabelnavnet.

## Giver advarsel

- Et kald der kan påvirke strukturen og ikke kendes: `Skipped unsupported configuration X(…) for Entitet.`
  (fx `ToJson`, `ComplexCollection`, `HasGeneratedTsVectorColumn`).
- Modelkald uden for listerne ovenfor: `Skipped model-level configuration X.`
- En relation hvis modsatte entitet ikke findes i kildekoden.
- `HasConversion` med en konverterklasse (`new XConverter()`, `HasConversion<XConverter>()`): kolonnetypen
  kan ikke afgøres og tages fra egenskabens type.
- En relation til en abstrakt TPC-type (har ingen tabel).
- Syntaksfejl i en fil.

## ModelSnapshot

`BuildModel` i en klasse der arver fra `ModelSnapshot` læses med de samme kald (entiteter angives som tekst,
`Property<T>("Navn")` med `HasColumnType`). Statiske udvidelseskald (`Npgsql…Extensions.UseHiLo(id, "seq")`) og
`var id = b.Property<int>("Id")…` læses som kæder. Forskelle fra DbContext-resultatet:

- Kolonnetyperne er leverandørens (`uniqueidentifier`, `character varying(200)`) i stedet for de generelle
  (`uuid`, `varchar(200)`).
- Sletteadfærd står eksplicit på alle relationer (`Cascade` for påkrævede), også hvor koden bruger standarden.
- Kolonnerne står alfabetisk (afledte typers kolonner og Discriminator står dér, hvor EF Core har dem).
- SQL Server lægger selv `WHERE [Kolonne] IS NOT NULL` på unikke indekser over valgfrie kolonner (og sætter
  `nvarchar(450)` på indekserede strenge). Det står i snapshotten, men ikke i koden: DbContext-importen kender ikke
  leverandøren og viser et sådant indeks som kolonnens UQ.
- Derimod er tabeller, kolonner, nøgler, nullable, indekser og relationer ens (testet for alle eShops kontekster,
  GigBooking og en rigtig EF Core-model, se nedenfor).

## Indekser

Et indeks er kolonnerne i rækkefølge, om det er unikt, et eventuelt filter og et eventuelt navn. Kilderne er
`HasIndex(…)` med `IsUnique`, `HasFilter` og `HasDatabaseName` (fra DbContext og ModelSnapshot), `[Index(…)]` med flere
kolonner, `IsUnique` og `Name`, og et sammensat `HasAlternateKey`. Indekser i en owned eller kompleks type i samme tabel
får kolonnenavnet med præfiks; i TPH ligger de i den fælles tabel, i TPC i hver konkret tabel.

- Et **unikt indeks på én kolonne uden filter** bliver kolonnens UQ-mærke, som før. Alt andet (sammensat, filtreret,
  ikke-unikt) er et indeks i `node.data.indexes` og vises som linjer under attributterne (`UQ Navn (A, B) WHERE …`).
- EF Core lægger selv et ikke-unikt indeks på hver fremmednøgle. Det står i ModelSnapshot, men ikke i koden, og er støj; derfor
  udelades det i begge kilder (`finishIndexes` i `efcore-indexes.ts`). Identitys `EmailIndex` er med.
- Formater: **SQL** (alle tre dialekter) skriver `CREATE [UNIQUE] INDEX navn ON tabel (kolonner) [WHERE filter]` og læser
  det igen (også `NONCLUSTERED`, `IF NOT EXISTS`, `USING`, `ASC/DESC`, `INCLUDE (…)` og `WITH (…)`; indeks på udtryk
  springes over med advarsel; et `UNIQUE (a, b)` i CREATE TABLE bliver et unikt indeks). **Mermaid** har ingen indekser ud
  over UK på en kolonne, så de står som kommentarlinjer (`%% unique index Navn (A, B) where …`), som Mermaid ignorerer og
  Schemawerk læser igen. **PlantUML** har dem som tekstlinjer efter en `..`-linje (`unique index Navn (A, B) where …`).
  **C#/EF Core** genererer `HasIndex(e => new { e.A, e.B }).IsUnique().HasFilter("…").HasDatabaseName("…")`.

## Generering

ER-diagrammet har kun tabeller, så den genererede kode har en klasse pr. tabel (ingen arv, owned eller
komplekse typer). Det der bevares ved frem og tilbage: tabel- og kolonnenavne, typer (`[Column(TypeName)]`,
`[MaxLength]`), nøgler (også sammensatte via `HasKey`), nullable, unikke kolonner, numeriske standardværdier,
indekser (sammensatte, filtrerede, navngivne), relationer (også flere mellem samme tabeller med `[InverseProperty]`, 1:1,
sammensatte og ikke-primære fremmednøgler) og sletteadfærd (`OnDelete`). SQL-import læser `ON DELETE`
(`CASCADE`, `SET NULL`, `SET DEFAULT`, `RESTRICT`, `NO ACTION`) i alle tre dialekter, så den også kommer med hertil;
`ON UPDATE` kan modellen ikke udtrykke og springes over med én samlet advarsel. Navigationer hedder efter fremmednøglen (`HomeId` → `Home`).
Tekststandardværdier og kommentarer bevares ikke og giver en advarsel. Filerne bygges med `dotnet build`
i `compile.test.ts` og `efcore-samples.test.ts`.

## Tests og eksempelprojekter

`efcore-real.test.ts` sammenligner med rigtig EF Core. `fixtures/efcore-real` er et lille EF Core 10-projekt (SQL Server)
med TPH, TPT, TPC, `OwnsOne`/`OwnsMany`/`OwnsOne` med egen tabel, mange-til-mange med og uden `UsingEntity` og
sammensatte, unikke og filtrerede indekser; `Migrations/ShopContextModelSnapshot.cs` er skrevet af `dotnet ef migrations
add`, så testen kræver ikke dotnet. Testen kræver, at DbContext-importen og snapshot-importen giver samme tabeller, kolonner,
nøgler, nullable, indekser og relationer. Skal modellen ændres: opret et midlertidigt projekt (Model.cs + EfCheck.csproj),
kør `dotnet ef migrations add Init`, kopiér snapshotten til fixturen og slet projektet.

`pnpm fetch:samples` henter Microsofts eShop (fastlåst commit, til `.samples/`, ignoreret af git).
`efcore-samples.test.ts` importerer eShops fire kontekster og GigBooking (kun læst) og springes over med en besked,
hvis mapperne ikke findes. Stien til GigBooking sættes i `SCHEMAWERK_GIGBOOKING` eller i `.samples/config.json`
(`{ "gigbooking": "/sti/til/GigBooking" }`, ignoreret af git).
