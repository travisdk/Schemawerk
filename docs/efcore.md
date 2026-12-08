# EF Core i kodeimport og -eksport

`packages/code` læser en EF Core-model i C# og laver et ER-diagram af den (tabeller, kolonner, nøgler,
relationer), og genererer C# med EF Core ud fra et ER-diagram. Kilden er enten **DbContext og
entitetsklasserne** eller **ModelSnapshot** fra migrationerne (EF Cores færdigberegnede model).

Kommandolinjen: `schemawerk import csharp <mappe> --diagram er [--ef-source context|snapshot]`.
I dialogen «Importér kode» tilbydes ModelSnapshot, når filerne indeholder en.

## Hvad der bliver til tabeller

Entiteter er `DbSet<T>`-typerne, typer der konfigureres med `Entity<T>`/`IEntityTypeConfiguration<T>`,
koblingsklasser fra `UsingEntity<T>`, og alt der kan nås via navigationer til klasser i kildekoden.
En baseklasse bliver kun en entitet, hvis den selv er et `DbSet` eller er konfigureret; ellers giver den
bare sine egenskaber videre (som `Entity<TId>` i Clean Architecture-projekter; typeparametre bindes til de
faktiske typer). Tabelnavn: `ToTable`/`ToView`, `[Table]`, `DbSet`-navnet, klassenavnet (i den rækkefølge).

Egenskaber medtages efter EF Cores egne regler: offentlige egenskaber med `set`/`init` (også `private set`),
og alt der nævnes i `Property(…)`. Skrivebeskyttede samlinger af entiteter er navigationer (også når de
kun har et privat felt). `[NotMapped]` og `Ignore` udelader.

## Nullable

Projektfilen læses ikke. `string` og andre referencetyper uden `?` er påkrævede, hvis koden bruger nullable
reference types: en referencetype med `?` et sted i typerne, en `null!`-initialisering eller `#nullable
enable` før filens første type. Ellers er de valgfrie, som EF Core gør i et projekt uden nullable. Værdityper,
enums og structs er påkrævede uden `?`. ModelSnapshot kender nullable præcist.

## Understøttet

**Attributter:** `Table`, `Column` (navn og `TypeName`), `Key`, `PrimaryKey`, `Required`, `MaxLength`,
`StringLength`, `Precision`, `NotMapped`, `ForeignKey` (på egenskab og navigation), `InverseProperty`,
`Keyless`, `Owned`, `ComplexType`, `Index` (enkelt kolonne med `IsUnique = true`). Andre attributter
ignoreres uden advarsel.

**Fluent API** (`Entity<T>`, `IEntityTypeConfiguration<T>`, `EntityTypeBuilder<T>`, hjælpemetoder med en
`ModelBuilder`-parameter og ModelSnapshot):

| Område             | Kald                                                                                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nøgler og tabeller | `HasKey`, `HasNoKey`, `HasAlternateKey` (én kolonne → unik), `ToTable` (navn, skema), `ToView`, `Ignore`                                                                                                            |
| Kolonner           | `Property` (også `Property<T>("navn")` for skyggeegenskaber og felter), `HasColumnName`, `HasColumnType`, `HasMaxLength`, `HasPrecision`, `HasDefaultValue`, `HasDefaultValueSql`, `IsRequired`, `HasField`         |
| Indekser           | `HasIndex(...).IsUnique()` (én kolonne vises som unik)                                                                                                                                                              |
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
- `OwnsMany` er en egen tabel (`<Ejer>_<Navigation>`, eller `ToTable`) med fremmednøgle til ejeren og en
  skygge-nøgle `Id`.

### Mange-til-mange

Uden egen klasse laves koblingstabellen som i EF Core: `<A><B>` (alfabetisk), kolonner `<NavigationPåModsiden><Nøgle>`
(`PostsId`, `TagsId`), sammensat nøgle. `UsingEntity` giver eget navn, egne kolonner (`Property<T>`) og
fremmednøglenavne. Er koblingen en klasse (`UsingEntity<PostTag>`), er den en almindelig entitet.

### ASP.NET Identity

`IdentityDbContext<TUser, TRole, TKey>` giver de syv standardtabeller (`AspNetUsers`, `AspNetRoles`,
`AspNetUserRoles`, `AspNetUserClaims`, `AspNetUserLogins`, `AspNetUserTokens`, `AspNetRoleClaims`) med
nøgletypen fra `TKey` (tekst som standard); brugerklassens egne egenskaber lægges i `AspNetUsers`.

## Springes over uden advarsel (påvirker ikke tabellerne, eller kan ikke vises)

`HasQueryFilter`, `HasData`, `HasComment`, `HasConstraintName`, `HasDatabaseName`, `HasFilter`, `HasValue`,
`IsComplete`, `ToSqlQuery`, `ToFunction`, `HasCheckConstraint`, `HasTrigger`, `IsTemporal`, `IsMemoryOptimized`,
`IsClustered`, `IsConcurrencyToken`, `IsRowVersion`, `IsUnicode`, `IsFixedLength`, `ValueGenerated*`,
`UsePropertyAccessMode`, `AutoInclude`, `HasSentinel`, alle `UseIdentity*`/`UseSerial*`/`UseHiLo*`/`UseSequence`
(nøglen vises som almindelig nøgle), og på modelniveau `ApplyConfiguration`, `ApplyConfigurationsFromAssembly`
(konfigurationsklasser læses altid), `HasDefaultSchema`, `HasSequence`, `HasAnnotation`, `HasPostgresExtension`,
`HasDbFunction`, `UseCollation` m.fl., samt `Ignore<T>()`/`Owned<T>()`. Sammensatte unikke indekser og
filtrerede indekser vises ikke (ER-modellen har kun unik pr. kolonne). Skemaer (`HasDefaultSchema`, skema i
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
- Kolonnerne står alfabetisk, og filtrerede unikke indekser på Identity (`NormalizedUserName`) er med.
- Derimod er tabeller, kolonner, nøgler, nullable og relationer ens (testet for alle eShops kontekster og GigBooking).

## Generering

ER-diagrammet har kun tabeller, så den genererede kode har en klasse pr. tabel (ingen arv, owned eller
komplekse typer). Det der bevares ved frem og tilbage: tabel- og kolonnenavne, typer (`[Column(TypeName)]`,
`[MaxLength]`), nøgler (også sammensatte via `HasKey`), nullable, unikke kolonner, numeriske standardværdier,
relationer (også flere mellem samme tabeller med `[InverseProperty]`, 1:1, sammensatte og ikke-primære
fremmednøgler) og sletteadfærd (`OnDelete`). Navigationer hedder efter fremmednøglen (`HomeId` → `Home`).
Tekststandardværdier og kommentarer bevares ikke og giver en advarsel. Filerne bygges med `dotnet build`
i `compile.test.ts` og `efcore-samples.test.ts`.

## Tests og eksempelprojekter

`pnpm fetch:samples` henter Microsofts eShop (fastlåst commit, til `.samples/`, ignoreret af git).
`efcore-samples.test.ts` importerer eShops fire kontekster og GigBooking (`~/Programmering/ClaudeCode/GigBooking`,
kun læst) og springes over med en besked, hvis mapperne ikke findes.
