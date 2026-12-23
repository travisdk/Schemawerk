# Brugervejledning og udviklernoter

Oversigten på engelsk står i [README](../README.md).

Schemawerk er et diagramværktøj, der kører både som webapp og som desktop-app ud fra den samme
kodebase. Diagramtyperne er **mind map**, UML-diagrammerne **klasse**, **use case**,
**tilstand**, **aktivitet** og **sekvens**, **ER-diagrammer** til databaser og **arkitekturoversigter**. Arkitekturen er lavet, så nye diagramtyper kan
tilføjes uden at ændre kernen eller editoren.

## Funktioner i mind map

| Handling                        | Tast / greb                                                        |
| ------------------------------- | ------------------------------------------------------------------ |
| Nyt underemne                   | `Tab` (også under redigering: gemmer og går videre)                |
| Nyt emne på samme niveau        | `Enter` (på roden: nyt underemne)                                  |
| Navigér                         | Piletaster – ud fra layoutet, på begge sider                       |
| Redigér tekst                   | `F2`, dobbeltklik eller bare begynd at skrive                      |
| Bekræft / afbryd redigering     | `Enter` / `Escape`                                                 |
| Slet emne med undertræ          | `Delete` eller `Backspace` (roden kan ikke slettes)                |
| Fold gren ind/ud                | `Mellemrum` – knappen hedder «Fold ind»/«Fold ud» efter tilstanden |
| Gå til centrum                  | `Home`                                                             |
| Flyt gren                       | Træk emnet hen på et andet emne                                    |
| Frit emne                       | «Free topic» (eller højreklik på lærredet) – lægges hvor som helst |
| Fortryd / gentag                | `Ctrl+Z` / `Ctrl+Y` eller `Ctrl+Shift+Z` (⌘ på Mac)                |
| Ny / Åbn / Gem / Gem som        | `Ctrl+N` / `Ctrl+O` / `Ctrl+S` / `Ctrl+Shift+S`                    |
| Indsæt indrykket liste          | `Ctrl+V` indsætter listen under det valgte emne                    |
| Zoom, panorér, tilpas til skærm | Musehjul, træk i baggrunden, knapperne nederst                     |
| Minikort til/fra                | `Alt+M` eller knappen med kortet nederst til højre                 |
| Sidepanel til/fra og fokus      | `Alt+B` / `F6` (typer med sidepanel, se «Sidepanelet»)             |

En foldet gren har en lille afrundet mærkat «+N» ved enden (N er antal direkte underemner, uden fyld, så den ikke ligner en prioritet). Tooltip og skærmlæser siger fx «3 underemner skjult (12 i alt)». Et klik på mærkaten folder grenen ud. Mærkaten er også med i SVG-, PNG- og PDF-eksport (testet i alle tre).

«Tilpas til skærm» og visningen efter import og åbning holder diagrammet fri af tastaturtippet og knapperne nederst.

- **Minikort.** Et lille overblik i hjørnet nederst til højre, over zoomknapperne. Klik i det centrerer
  udsnittet, træk panorerer, og musehjulet zoomer. Det viser elementerne og forbindelserne i forenklet form
  (rammer som kontur, sekvensdiagrammets livslinjer, mind mappets grene i deres farver) og opdateres, når
  layoutet er færdigt; under et træk flytter kun udsnittet sig. Under Indstillinger vælges
  om det vises automatisk (når hele diagrammet ikke er synligt), altid eller aldrig. Det er ikke med i
  eksporten.
- Layoutet er altid automatisk: hovedgrene fordeles balanceret til venstre og højre, og dybere
  niveauer vokser væk fra roden. Placeringen beregnes med `d3-hierarchy` (Reingold–Tilford) med
  nodernes faktiske højde, så emner aldrig overlapper.
- Hver hovedgren får sin egen farve fra en palet, som efterkommerne arver. Farven kan ændres for en
  gren i værktøjslinjen («Auto» nulstiller).
- Kanter tegnes som bløde kurver, tykkest tæt på centrum.
- Filformatet er `.swerk` (JSON med `format: "schemawerk"` og `schemaVersion`). Eksport til SVG og PNG
  samt tekst (Markdown-outline, FreeMind/Freeplane, OPML, Mermaid-mindmap og PlantUML-mindmap).
- Import af tekst og filer: Markdown-outline, FreeMind/Freeplane (`.mm`), OPML, Mermaid-mindmap,
  PlantUML-mindmap og XMind (`.xmind`, både det nye format og XMind 8; ark vælges i dialogen). Indsat
  tekst genkendes automatisk, så Mermaid og PlantUML virker også i Markdown-importen.

| Format                   | Import | Eksport | Bemærkninger                                                                                |
| ------------------------ | :----: | :-----: | ------------------------------------------------------------------------------------------- |
| Markdown-outline         |   ✓    |    ✓    | Overskrift som rod, punktlister som grene                                                   |
| FreeMind / Freeplane     |   ✓    |    ✓    | `TEXT`/HTML-indhold, `FOLDED`, `POSITION` for hovedgrene, farve fra kant/node               |
| OPML 2.0                 |   ✓    |    ✓    | Side, folding og farve som `_side`, `_collapsed`, `_color` (andre ignorerer dem)            |
| Mermaid `mindmap`        |   ✓    |    ✓    | Alle nodeformer; side, folding og farve som klasser `:::left`, `:::folded`, `:::color-<id>` |
| PlantUML `@startmindmap` |   ✓    |    ✓    | `*`-niveauer, `+`/`-` for højre/venstre, `#`-overskrifter, `[#farve]`, `[collapsed]`        |
| XMind (`.xmind`)         |   ✓    |    –    | Nyt format (content.json) og XMind 8 (content.xml); flere ark vælges                        |

Ikke alt kan vises. Links, relationer på tværs, rammer, opsummeringer og flydende emner springes over,
og importen siger hvad der blev udeladt og hvor mange.

### Noter i mind map

- Et emne kan have en **note**: detaljer der hører til emnet. Højreklik på emnet og vælg «Note…»;
  tom tekst fjerner noten. Et lille mærke i hjørnet viser, at der er en note, og noten vises som tooltip.
- FreeMind/Freeplane læser og skriver noter (`richcontent TYPE="NOTE"`), med ét linjeskift pr. afsnit.
  Andre formater (OPML, Markdown, Mermaid, PlantUML) kan ikke vise noter, og eksporten nævner antallet.
  XMind-noter importeres ikke endnu.

### Billeder i mind map

- Hvert emne kan have **ét billede**, der vises over teksten. Indsæt det ved at indsætte (`Ctrl+V`)
  et billede, trække et billede ind på emnet, vælge «Indsæt billede» i værktøjslinjen eller i
  højreklikmenuen. Billedet kan udskiftes eller fjernes der samme sted.
- Hjørnehåndtaget skalerer billedet med bevaret sideforhold; layoutet tager højden med. Fortryd og
  gentag virker på alt.
- Formater: PNG, JPEG, WebP, GIF (første billede) og SVG. SVG renses ved indlæsning: scripts,
  eventattributter, `foreignObject` og eksterne referencer fjernes.
- Længste side må højst være 2048 px, og et billede må højst fylde 2 MB efter komprimering. Fotos
  nedskaleres og komprimeres automatisk i webappen og på desktop; gennemsigtighed bevares for PNG og WebP.
  Er billedet stadig for stort, får du en besked om det.
- Samme billede på flere emner gemmes én gang i filen.
- Import: FreeMind/Freeplane tager `ExternalObject`-hooks og `<img>` i indholdet, og relative stier
  slås op i forhold til `.mm`-filen. XMind-filens billeder hentes fra zip-filen. `data:`-adresser
  importeres direkte. Adresser på `http`/`https` hentes aldrig; de nævnes i advarslen. Mangler en fil,
  nævnes den i advarslen. Har et emne flere billeder, bruges det første.
- Eksport: SVG og PNG indeholder billederne. FreeMind/Freeplane (`.mm`) skriver en `Images`-mappe ved
  siden af filen (i webappen: en zip med `.mm` og `Images`). XMind-eksport findes ikke. OPML, Markdown,
  Mermaid og PlantUML har ingen billeder og nævner antallet, der udelades.
- Kommandolinjen og MCP-serveren kan vise og sætte billeder: `schemawerk info` viser id, type og størrelse
  (aldrig selve dataen), `schemawerk set-image <fil> <node> <billede>` og værktøjet `set_image`.
  Ikoner og markører sættes med `set-icon`, `set-marker` og tilsvarende kommandoer (se afsnittet om ikoner og markører).

**Filformatet** har fra version 3 en sektion `assets` med billederne, nøglet på id (`img-` + de første
24 hex-tegn af SHA-256-hashen). Hvert billede har `mime`, `width`, `height`, `hash` og `data` (base64).
Noder refererer med `data.image` (id) og `data.imageWidth` (bredde i diagrammet). Ubrugte billeder fjernes
ved gem, og en fil uden billeder skriver ingen `assets`-sektion. En version 2-fil migreres automatisk.
Base64 gør billedet ca. en tredjedel større i filen (et 200 kB-billede fylder ca. 270 kB), og en lille SVG fylder kun få kB.

- Produktet hed tidligere Diagrammix. Filer fra dengang (`.diagrammix`, `format: "diagrammix"`,
  `schemaVersion` 0–1) kan stadig åbnes og migreres til `schemaVersion` 2. Gem skriver aldrig
  oven i en sådan fil: der vises en gem-dialog med en ny `.swerk`-fil i det nye format.
- Lyst og mørkt tema følger systemet.
- Webappen gemmer løbende det åbne dokument i IndexedDB (databasen `schemawerk`, så der er plads til
  billeder) og gendanner det ved genindlæsning. Et autosave fra `localStorage` (den gamle nøgle
  `diagrammix.autosave.v1` eller `schemawerk.autosave.v1`) flyttes automatisk over og ryddes op.
  Er lageret fuldt, bliver dokumentet åbent, og brugeren får besked om at gemme det til en fil.
  Skrivningen sker efter en kort forsinkelse. Lukkes fanen lige efter en ændring, kan de sidste
  sekunders ændringer gå tabt, fordi IndexedDB ikke kan garantere at afslutte en skrivning under lukning.

### Ikoner og markører i mind map

- **Markører** er faste kategorier med værdier, og et emne har højst én markør pr. kategori:
  prioritet 1–9, fremskridt 0, 25, 50, 75 og 100 %, flag og stjerne i rød, orange, gul, grøn, blå og
  lilla, humør (glad, neutral, ked af det, overrasket, vred) og status (ja, nej, spørgsmål, advarsel,
  idé, info). Der er 37 markører i alt.
- **Ikoner** er Lucide- og Tabler-ikoner, som søges på deres navn eller et dansk søgeord, eller emojis. Et emne kan
  have op til 8 ikoner, i den rækkefølge de er sat. Ikonerne hentes først når de bruges, og de tegnes
  som vektorer i SVG og PNG.
- Ikonvælgeren åbnes med **Ikoner** i værktøjslinjen, med Alt+I eller fra højreklikmenuen. Fanen **Ikoner**
  har søgning, kategorier og senest brugte; fanen **Markører** sætter markører, eller fremhæver en markør
  så de andre emner dæmpes. Et valgt ikon lukker vælgeren, en markør gør ikke.
- Tastatur på de markerede emner: Alt+1–9 sætter prioritet, Alt+0 fjerner den, Alt+P skifter fremskridt og
  Alt+Shift+P fjerner det. Hintlinjen nederst viser genvejene. Flere markerede emner ændres samlet, og hver
  ændring er ét fortryd-trin.
- Kommandolinjen og MCP-serveren kan sætte og fjerne ikoner og markører (`set-marker`, `clear-marker`,
  `set-icon`, `clear-icons` og de tilsvarende værktøjer), og `schemawerk info` viser navnene.

Oversættelse til og fra andre formater:

| Format                   | Ikoner (Lucide og emojis)                                                         | Markører                                                                                             |
| ------------------------ | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| FreeMind / Freeplane     | Udelades med besked                                                               | `<icon BUILTIN>` for de navne der findes (begge veje); andre udelades                                |
| XMind (kun import)       | Ingen                                                                             | Prioritet, opgave, flag, stjerne, smiley og symbol; ingen eksport                                    |
| Mermaid `mindmap`        | Udelades med besked; `::icon(fa …)` importeres kun som markør                     | Kun markører med et Font Awesome-navn (fx rødt flag, gul stjerne), højst én pr. emne                 |
| PlantUML `@startmindmap` | Udelades med besked                                                               | Kun markører med et OpenIconic-navn (flag, stjerne, flueben, kryds, advarsel, info, pære, spørgsmål) |
| Markdown-outline, OPML   | Emojis først i teksten (begge veje); Lucide- og Tabler-ikoner udelades med besked | Markørens emoji først i teksten (begge veje)                                                         |

Navnene for XMind og for de fleste FreeMind-ansigter, -statusser og -flag er ikke verificeret mod formatets
officielle liste; de er de bedste bud. Et markørnavn der ikke findes i formatet udelades med besked.

### Frie emner og layout i mind map

- **Frie emner** hænger ikke i træet. «Free topic» i værktøjslinjen (eller højreklik på det tomme lærred) laver et nyt
  emne ved siden af mind map'et, og det trækkes derefter hen, hvor det skal ligge. Et frit emne kan have egne
  underemner, som ligger til højre for det. Træk det hen på et emne for at hænge det i træet. Omvendt trækkes et emne ud
  til et tomt sted for at gøre det frit (et dybere emne skal trækkes mindst 60 px; «Make free» i højreklikmenuen gør
  det uden at flytte det). Frie emner gemmes i `.swerk`-filen (`data.free`, `data.x`, `data.y`) og er med i SVG, PNG og
  PDF. Markdown, OPML, Mermaid, PlantUML og FreeMind har kun et træ, så de frie emner udelades med en advarsel.
- **Hovedgrene skifter side:** træk en hovedgren over på den anden side af roden (tæt på roden); siden gemmes i filen.
  Trækkes den langt væk, bliver den et frit emne. Den automatiske placering bruges stadig for resten.
- **Layout for hele mind map'et** vælges i «Layout» i værktøjslinjen (og i højreklikmenuen på lærredet): _Balanceret_
  (som hidtil), _Kun til højre_ eller _Organisationsdiagram_ (roden øverst, grenene nedad). Valget gemmes i filen
  (`layout` på roden) og bruges af SVG, PNG og PDF. Piletasterne følger retningen: i organisationsdiagrammet går
  ned til barnet, op til forælderen og til siderne til naboen på samme niveau.

## Funktioner i UML-klassediagram

| Handling                       | Tast / greb                                                      |
| ------------------------------ | ---------------------------------------------------------------- |
| Ny klasse                      | «Ny klasse», `Insert` eller dobbeltklik på et tomt sted          |
| Ny note                        | «Ny note»                                                        |
| Redigér klasse, note, relation | `Enter`, `F2` eller dobbeltklik; `Ctrl+Enter` gemmer             |
| Ny relation                    | Træk fra en af prikkerne på kanten af et element hen på et andet |
| Relationstype                  | «Relation»-menuen (gælder nye relationer og den valgte relation) |
| Flyt                           | Træk, eller piletaster (`Shift` = større skridt); gitter på 8 px |
| Gå mellem elementer            | `Tab` / `Shift+Tab`                                              |
| Slet element (med relationer)  | `Delete` eller `Backspace`                                       |
| Ryd op                         | «Arrangér» (lagdelt auto-layout, kan fortrydes)                  |

- En klasse redigeres som tekst: navn, `--`, attributter, `--`, operationer. En linje som
  `«interface»`, `«abstract»` (kursivt navn) eller `«enumeration»` øverst giver en stereotype.
  Uden `--` sorteres linjer med parentes automatisk som operationer.
- Relationer: association, rettet association, generalisering, realisering, afhængighed,
  aggregering og komposition. Kilde → mål følger trækretningen (underklasse → overklasse,
  helhed → del). Associationer har navn og multipliciteter i begge ender. Forbindelser til en
  note bliver automatisk stiplede note-forbindelser. I redigeringsfeltet hedder multiplicitetsfelterne efter
  klasserne («Ved Order», «Ved OrderItem»), «+»-pladserne ved enderne gør det samme, og de to klasser for den valgte
  relation er svagt fremhævet, så man kan se, hvilken ende der hører til hvilken klasse.
  Redigeringsfeltet placeres ved siden af linjen, hvor det ikke dækker de to klasser eller andre tekster, også når
  klasserne står så tæt, at linjen er kortere end feltet.
  En klasse, der peger på en anden via et id-felt (`CustomerId`, med eller uden en navigation `Customer`), er en
  almindelig association, aldrig to streger. «Reference by id» findes ikke som egen type; stereotypen `«by id»` sættes
  i navnet eller med «Reference by id» i højreklikmenuen på relationen. Kodeimporten har to valg: hvordan
  id-referencer uden navigation vises (association, eller association med «by id»), og om fremmednøgle-felter, der
  hører til en navigation, skjules (standard: ja). Gamle filer konverteres ved åbning. Se `docs/code-import.md`.
  Med en association valgt har værktøjslinjen og højreklikmenuen to menuer navngivet efter klasserne («Ved Order»,
  «Ved OrderItem») med multiplicitet (1, 0..1, 0.._, 1.._) og «Rolle…», som åbner redigeringsfeltet ved den ende.
  Kommandolinjen har `--id-references association|by-id` og `--show-foreign-keys` (MCP: `idReferences`,
  `hideForeignKeys`).
- Eksport til SVG, PNG og **PlantUML**; import fra PlantUML (class, abstract class, interface,
  enum, noter og de almindelige pile, også de omvendte). Importerede diagrammer arrangeres
  automatisk.
- «Arrangér» (klasser og tabeller): arv og fremmednøgler lodret med overklassen øverst,
  associationer i samme lag ved siden af hinanden, få krydsninger og ingen linjer gennem
  elementer; lige linjer føres uden om elementer, og flere forbindelser til samme side får hver sit
  tilslutningspunkt. Resultatet er det samme hver gang. Målingen bag står i [layout-2026-12.md](layout-2026-12.md).
- **Hjælpelinjer ved træk** (alle frit placerede typer): et element der trækkes snapper (inden for 6 px) til andre
  elementers kanter og midter, vandret og lodret, og en tynd linje viser hvortil. Gitteret på 8 px gælder, hvor der intet er
  at snappe til. Hold `Alt` nede for at slå hjælpen fra under trækket. Hjælpelinjerne gælder ét element ad gangen (ikke et
  flervalg) og ikke sekvensdiagrammet.
- **Slip på tom plads:** trækkes en linje fra en node og slippes, hvor der intet er, vises en lille menu ved slippunktet:
  tilstand, valg og slut (tilstandsdiagram), entitet (ER), klasse, interface og enum (klassediagram), handling,
  beslutning, fork/join og slut (aktivitet), use case og aktør (use case) samt proces, datalager og ekstern enhed
  (dataflowdiagram, kun dem reglerne tillader). Valget opretter noden dér og forbinder den
  med den relationstype, der er valgt i værktøjslinjen; kun valg der må forbindes, vises. I ER får den nye entitet også
  fremmednøglekolonnen ud fra den anden ends primærnøgle. `Escape` eller klik udenfor ændrer intet, og hele handlingen
  fortrydes i ét trin. Sekvensdiagrammer og mind maps har ikke menuen.
- **Linjernes ender:** en relation vælger selv den side af kassen, der giver den korteste linje. Den valgte relations ender
  har et håndtag; træk det til en anden side af kassen, så gemmes valget i filen og følges, også når elementer flyttes.
  «Automatic placement» i relationens højreklikmenu nulstiller valget. I ER kan en ende kun skifte mellem venstre og højre
  og sidder altid ved den koblede række. Ellipserne i use case-diagrammet bruger ikke et gemt valg.
- **Tekster på linjer** (alle diagramtyper, også dataflowdiagrammer) følger en fast regel:
  - Et navn står midt på linjen, ved rette vinkler midt på det længste lige stykke, over vandrette og til højre for
    lodrette stykker.
  - Kun hvis det dér ville ramme et element, en anden tekst eller en linje, flyttes det det mindste stykke ad linjen mod
    en fri plads.
  - Tekster der hører til en ende, bliver ved enden: multipliciteter, roller og vagten på en pil ud af en valg-rombe.
  - Navnet kan trækkes med musen langs linjen. Placeringen gemmes i filen som en andel af linjens længde og følger
    derfor med, når elementer flyttes. «Automatic placement» i relationens højrekliksmenu går tilbage til reglen.
  - Tekster tegnes altid oven på elementerne, både på lærredet og i SVG, PNG og PDF.
- **Menuer:** et menupunkts navn brydes aldrig midt i et ord; menuen bliver bredere (inden for vinduet), og hvis der
  ikke er plads, flyttes mærket (genvej, endelse) ned under navnet. Et punkt, der er grået ud, har en kort forklaring
  som undertekst og tooltip (og værktøjslinjens grå knapper i tooltip), fx «Vælg et element først».
- **Linjeføring** (alle UML-diagrammer og ER): et diagram uden eget valg får rette vinkler op til 150
  elementer og lige linjer i større diagrammer; så siger en lille besked til og tilbyder rette vinkler
  (én gang pr. diagram). Grænsen rører kun standarden: «Lines» i værktøjslinjen gemmer et fast valg for
  diagrammet, og en enkelt relation kan vælge selv i sin menu. Under Indstillinger vælges
  linjeføringen for nye og importerede diagrammer: automatisk (standard), rette vinkler eller lige.
- **Mermaid** (`classDiagram`) både som eksport og import: klasser med krop eller
  `Klasse : medlem`-linjer, etiketter (`class C1["Ordre linje"]`) for navne der ikke er gyldige
  Mermaid-id'er, annotationer (`<<interface>>`), generics, multipliciteter og
  `note for Klasse "tekst"`.

## Funktioner i UML-use case-diagram

- **Aktører** («Ny aktør»), **use cases** («Ny use case», `Insert` eller dobbeltklik) og
  **systemgrænser** («Ny systemgrænse»). Omdøb med `Enter`, `F2`, dobbeltklik eller ved at
  begynde at skrive.
- En systemgrænse omslutter automatisk sine use cases. En use case bliver medlem ved at blive
  trukket ind i rammen (eller oprettet inde i den) og forlader den ved at blive trukket ud. Træk i
  rammens titel for at flytte hele systemet. Klik inde i rammen går igennem til lærredet.
  Beholdere (systemgrænser, svømmebaner) opfører sig ens: mens et element trækkes, fremhæves den beholder, det havner
  i ved slip. Slippes det med midtpunktet inde, bliver det medlem og ligger helt inden for kanten (beholderen vokser,
  om nødvendigt); slippes det med midtpunktet udenfor, er det ikke medlem og lægges helt uden for kanten. Et element
  hænger aldrig halvt ind i en beholder, og en beholder kan ikke gøres mindre end sine medlemmer.
- Relationer: association (aktør — use case), «include», «extend» og generalisering. Typen
  tilpasses automatisk til det der forbindes (to aktører giver generalisering, aktør og use case
  giver association), og associationer kan få et navn.
- «Arrangér»: aktører til venstre, systemets use cases i en kolonne med inkluderede/udvidende
  ved siden af, use cases uden system og deres aktører til højre.
- Eksport til SVG, PNG og PlantUML; import fra PlantUML (`actor`, `usecase`, `:Navn:`, `(Navn)`,
  `rectangle`/`package`, `<<include>>`/`<<extend>>`).

## Funktioner i UML-tilstandsdiagram

- **Tilstande** med navn og aktiviteter (første linje er navnet, de næste fx `entry / tænd lys`),
  samt **start**, **slut** og **valg** (rombe).
- `Insert` laver en ny tilstand under den valgte og forbinder dem med en transition; knapperne
  Start, Slut og Valg gør det samme for pseudotilstande. Så kan et forløb bygges med tastaturet.
- **Transitioner** trækkes mellem tilstande, også fra en tilstand til sig selv (tegnes som en
  løkke). Teksten redigeres som `hændelse [vagt] / handling`. Transitioner i begge retninger
  mellem to tilstande lægges side om side med teksten på hver sin side.
- **Aktivitet ▾** i værktøjslinjen (kun aktiv, når en tilstand er valgt) indsætter en ny linje
  `entry /`, `do /` eller `exit /` sidst i tilstanden og åbner redigeringen med markøren på linjen.
  Formularen viser en grå hjælpetekst med formatet.
- Løkker (en transition til sig selv) tegnes ud fra tilstandens frie side, den side der vender væk
  fra de andre transitioner.
- Reglerne håndhæves: intet ind i start, intet ud af slut, og løkker kun på tilstande.
- «Arrangér» lægger forløbet ovenfra og ned (cykler brydes automatisk). Eksport til SVG, PNG og
  PlantUML; import fra PlantUML (`[*]`, `state`, `<<choice>>`, aktiviteter, retningspile som
  `-down->`).
- **Mermaid** (`stateDiagram-v2`) både som eksport og import; noter og `direction` ignoreres ved
  import.

## Funktioner i UML-aktivitetsdiagram

- **Handlinger** (afrundede), **beslutning/sammenfletning** (rombe), **fork/join** (bjælke),
  **start**, **slut** og **flowslut** (cirkel med kryds) under «Kontrolelement». `Insert` laver
  en handling under den valgte og forbinder dem, så forløbet kan bygges med tastaturet.
- **Kontrolflow** trækkes mellem elementerne og kan have en vagt, fx `[på lager]`. Reglerne
  håndhæves (intet ind i start, intet ud af slut/flowslut).
- **Svømmebaner** («Ny bane») viser, hvem der udfører handlingerne: én bane pr. aktør, afdeling eller
  system, og hver handling hører til den bane, den står i. Banerne danner én sammenhængende tabel: en ny bane lægges
  ved siden af de eksisterende, og alle baner har fælles top og bund og støder op til hinanden uden mellemrum.
  Træk et element ind i en bane for at flytte det dertil (banen fremhæves under trækket); træk i banens titel for at
  flytte hele banen. Slippes en bane forbi en anden, bytter de plads, så rækkefølgen kan ændres ved at trække i
  overskriften. Banens kanter trækkes for at gøre den bredere eller smallere (ikke smallere end indholdet).
- «Arrangér» lægger forløbet ovenfra og ned med en kolonne pr. bane.
- Tekstformatet er **Mermaid** (flowchart med udvidede former og subgraphs som baner), som kan
  udtrykke vilkårlige forløb og vises direkte på bl.a. GitHub. Import forstår også de klassiske
  former (`(( ))`, `{ }`, `((( )))`) og kæder som `a --> b -->|ja| c`.

## Funktioner i UML-sekvensdiagram

- **Deltagere** og **aktører** står på række med livslinjer; layoutet er helt automatisk, og
  afstanden tilpasses beskedernes tekster.
- **Beskeder** trækkes fra en prik på én deltager til en anden livslinje (eller samme, for en
  besked til sig selv), og teksten kan skrives med det samme (`Escape` fortryder). Typer:
  synkron (udfyldt pil), asynkron (åben pil) og svar (stiplet).
- **Aktiveringsbjælker** udledes automatisk: en synkron besked aktiverer modtageren, og et svar
  fra den afslutter aktiveringen; et synkront kald til sig selv giver en indlejret bjælke.
  Pilene starter og ender på bjælkernes kanter.
- **Kombinerede fragmenter** (`alt`, `opt`, `loop`, `par`, `break`, `critical`): vælg en
  besked og brug menuen «Ramme». Er beskeden et kald, kommer hele kaldet til og med svaret
  med. Er ingen besked valgt, lægges en tom ramme nederst i diagrammet; flyt beskeder ind i den med
  `Alt`+↑/↓. Punkter, der er grå, forklarer hvorfor (fx «Vælg en besked inde i en ramme først» ved «Ny else-gren»). Rammer kan ligge i hinanden; «Ny else-gren» deler en `alt`/`par` ved den valgte
  besked. Klik på fanen eller betingelsen for at vælge en ramme (`Enter` redigerer
  betingelsen, «Ramme» skifter type, `Delete` pakker den ud). En ramme, der bliver tom, fordi dens sidste besked flyttes eller slettes, fjernes af sig selv.
- Aktiveringsbjælker følger rammerne: hver gren starter med de bjælker, der er åbne før rammen,
  og efter rammen fortsætter diagrammet med tilstanden efter første gren. Eksporten skriver hver
  `activate` én gang.
- **Roller:** en deltager kan være en database (tegnes som en cylinder), `entity`, `collections`,
  `queue`, `boundary` eller `control`. Databasen har sin egen figur; de øvrige vises med en
  stereotype (fx ««queue»»). Mermaid kan ikke udtrykke roller, så de forsvinder ved eksport til Mermaid.
- Rækkefølge: træk en deltager sidelæns, eller brug `Alt+←/→`. Beskeder flyttes i tid med
  `Alt+↑/↓` (eller «Tidligere»/«Senere»); ved en rammekant krydses kanten ét skridt ad gangen
  (ud af, ind i eller over i nabogrenen). Piletaster uden `Alt` går mellem deltagere og beskeder.
- Eksport til SVG, PNG og PlantUML (med `activate`/`deactivate` og rammer); import fra PlantUML
  (`participant`, `actor`, `database` m.fl., `->`, `->>`, `-->`, omvendte pile, implicitte
  deltagere og `alt`/`else`/`opt`/`loop`/`par`/`break`/`critical`/`end`; `group` ignoreres).
- **Mermaid** (`sequenceDiagram`) både som eksport og import, med aktiveringer og rammer
  (`par … and`, `critical … option`). Import forstår også `-)`, `--)`, `-x`, `->`, `-->`,
  `+`/`-`-aktiveringer og implicitte deltagere; noter, `autonumber`, `rect` og `box` ignoreres.
  `;` og `#` i tekster skrives som `#59;`/`#35;`.

## Funktioner i ER-diagram

- **Entiteter** med navn og attributter. Hver attribut har navn, datatype, primærnøgle (PK),
  fremmednøgle (FK), unik (UQ), påkrævet eller valgfri (vises med `?`) og en standardværdi.
  `Enter`/`F2` eller dobbeltklik åbner formularen med én linje pr. attribut i formen
  `navn: type PK FK UQ NN = standard -- kommentar`. Entitets- og attributnavne holdes unikke;
  en entitet uden primærnøgle får en advarsel (og kan stadig gemmes og åbnes).
- **Relationer** i crow's foot-notation med kardinalitet i begge ender (præcis én, nul eller én,
  én eller flere, nul eller flere), identificerende (optrukket) eller ikke-identificerende
  (stiplet), og en tekst. En ny relation tegnet fra primærnøglens entitet til fremmednøglens er
  én ved start og nul eller flere ved slut. Kardinalitet, type og linjeføring (lige eller rette
  vinkler) vælges i værktøjslinjen eller relationens højreklikmenu; kardinalitetsmenuerne hedder
  efter den entitet, kardinaliteten gælder for («Ved Customer»).
- **Række-snap:** når en entitet trækkes (eller flyttes med piletaster), og en række, der er koblet til en relation, kommer
  inden for få pixel af rækken i den anden ende, låses den, så linjen bliver vandret, og en tynd linje viser det. `Alt`
  slår det fra; med piletasterne standser et tryk, der passerer den lige position, dér.
- **Datatyper:** feltet til typen har eksempler i den grå hjælpetekst (fx `int`, `varchar(100)`).
  Typer som ikke findes i listen (fx en tastefejl som `strng`) får en besked under formularen,
  men de bliver ikke afvist: typen gemmes uændret.
- **Fremmednøgler** knyttes til relationen: ud fra kolonnens navn, eller med menuen «Fremmednøgle»
  (se Kendte begrænsninger). Linjen går ud fra fremmednøglens række og ind ved den primærnøgle, den peger på, både med rette vinkler og med lige linjer. «Tilføj fremmednøgle» laver dem ud fra målets primærnøgler. Slettes fremmednøglen, slettes relationen også; omdøbes den, følger relationen
  med. Slettes relationen, bliver kolonnen stående uden kobling.
- Som de andre UML-typer: tastatur, undo/redo, flervalg, kopiér og indsæt, højreklikmenu og
  «Arrangér» (forældre over børn).
- **Mermaid** (`erDiagram`): attributter med `PK`/`FK`/`UK` og kommentarer, relationer med
  `||`, `|o`, `}|`, `}o` og `--`/`..`. Påkrævet/valgfri og standardværdier kan ikke udtrykkes;
  ved import kobles fremmednøgler ud fra navnene (`customer_id` → CUSTOMER).
- **PlantUML** (IE-notation): `entity`-blokke med `*` for påkrævet, `<<PK>>`/`<<FK>>`/`<<UQ>>`,
  `= standard` og en `--`-linje efter primærnøglerne; samme crow's foot-pile som Mermaid.
- **SQL DDL** i **SQL Server**, **PostgreSQL** og **SQLite**: eksporten (én post pr. dialekt i
  «Eksportér») laver `CREATE TABLE` med typer, `NOT NULL`, `DEFAULT`, `UNIQUE` og
  `PRIMARY KEY`; fremmednøgler som `ALTER TABLE … ADD CONSTRAINT` (i SQLite inde i
  `CREATE TABLE`). Importen læser `CREATE TABLE` og `ALTER TABLE … ADD CONSTRAINT`, genkender
  dialekten (den står i titlen) og springer andre sætninger, kommentarer og `GO` over med en
  advarsel. Kardinaliteter udledes af fremmednøglens `NULL`/`UNIQUE`. SQL kan ikke udtrykke
  «én eller flere», relationstekster, kommentarer eller relationer uden fremmednøgle.

## Funktioner i dataflowdiagram

Dataflowdiagrammer (DFD) fra struktureret analyse viser, hvordan data løber gennem et system.

- **Elementer:** processer, datalagre og eksterne enheder. Dobbeltklik på lærredet (eller `Insert`) giver en ny proces;
  datalagre og eksterne enheder oprettes i værktøjslinjen eller med højreklik. Dobbeltklik på et element omdøber det.
- **Datastrømme:** træk fra en prik til et andet element. Dobbeltklik på strømmen for at navngive dataene.
- **Notation:** menuen «Notation» skifter hele diagrammet mellem Yourdon/DeMarco (processer som cirkler, datalagre som
  to vandrette streger) og Gane & Sarson (afrundede rektangler med nummer øverst, datalagre som åben kasse med id til
  venstre). Eksterne enheder er rektangler i begge. Valget gemmes i filen.
- **Regler:** brud giver advarsler («!»), aldrig forbud. En datastrøm skal have en proces i mindst én ende, og en
  proces bør have både indgående og udgående strømme. Hold musen over mærket for at læse advarslen.
- **Niveauer:** markér en proces, og vælg «Åbn underdiagram» (`Ctrl+↓`). Stien øverst viser, hvor du er; klik på et
  trin eller brug `Ctrl+↑` for at gå op. Alt ligger i samme fil.
- **Numre:** står der kun én proces øverst, er det kontekstdiagrammets system med nummer 0, og delprocesserne hedder
  1, 2 og så videre, derunder 1.1 og 1.2. Står der flere øverst, hedder de 1, 2. Datalagre hedder D1, D2.
- **Strømme på kanten:** processens ind- og udgående strømme vises på rammen om underdiagrammet. Træk fra en af dem til
  en delproces (eller omvendt) for at føre strømmen videre. Strømme, der ikke er ført videre, har stiplet kant.
  Slettes forælderens strøm, forsvinder de videreførte med den, og slettes en proces, forsvinder dens underdiagrammer.
- **Kopi af et datalager:** samme datalager må gerne stå flere steder på et niveau, så linjerne ikke krydser. Højreklik
  på det og vælg «Indsæt kopi af datalager»: kopien får samme id og navn og stilles ved siden af. Datalagre med samme id
  eller navn på et niveau markeres som kopier, hos Gane & Sarson med en ekstra lodret streg i venstre side af id-feltet
  og hos Yourdon/DeMarco med en stjerne ved navnet. Markeringen følger med i eksport og udskrift. Kopierne omdøbes
  hver for sig.
- **Kopiér og indsæt:** en kopi af en nedbrudt proces (`Ctrl+C`, `Ctrl+V` eller «Dupliker») tager hele dens
  underdiagram med alle niveauer. Forælderens strømme og de ydre elementer, de går til, kommer med, så kopien har de
  samme forbindelser. Det indsatte får nye numre, der passer til det sted, kopien sættes ind.
- **Arrangér, minikort, hjælpelinjer og fortryd** virker som i de andre diagramtyper; Arrangér ordner det viste niveau.
- **Eksport:** Eksport → SVG eller PNG spørger først, om det er **dette niveau** (det åbne) eller **alle niveauer**.
  Alle niveauer giver én fil pr. niveau: i webappen en zip-fil, i desktopappen en mappe, som du vælger. Filerne
  nummereres i rækkefølgen 01, 02 … og har stien i navnet. **PDF** (Eksport → PDF…) har det samme valg i
  opsætningen; alle niveauer giver sider for hvert niveau i rækkefølge, og sidehovedet er niveauets sti. Mermaid
  (flowchart) indeholder alle niveauer som indlejrede grupper; placeringer, rammen og de præcise DFD-symboler går tabt,
  hvilket står øverst i filen. Der er ingen import.
- **Kommandolinjen:** `schemawerk export fil.swerk --format svg --level 1.2 --out fil.svg` tegner det niveau, hvis
  proces har nummer 1.2 (`top` er det øverste niveau). `--all-levels` skriver en SVG pr. niveau ved siden af `--out`,
  og med `--format pdf` får PDF'en alle niveauer.

## Funktioner i arkitekturoversigt

En arkitekturoversigt viser, hvilke systemer og personer der er med, hvor de ligger, og hvem der taler med hvem. Den er
lavet til læsere uden teknisk baggrund: få slags elementer, ingen regler.

- **Komponent:** en boks med et ikon (valgfrit), et kort navn og en beskrivelse på højst to linjer. Dobbeltklik på
  lærredet (eller `Insert`) giver en ny komponent. **Person** har person-ikonet fra start.
- **Tekst:** dobbeltklik eller `F2` redigerer navn og beskrivelse direkte i boksen. `Enter` gemmer, `Shift+Enter` giver
  ny linje i beskrivelsen, og `Escape` fortryder.
- **Zoner:** «Ny zone» laver en ramme med navn, fx «I skyen» eller «Hos kunden». Træk elementer og andre zoner ind og ud;
  et element ligger helt inde eller helt ude. Zonen flytter sit indhold med og vokser efter det. Slettes en zone, bliver
  indholdet liggende.
- **Forbindelser:** træk fra en prik til et andet element. Menuen «Relation» vælger pil, pile i begge ender eller streg.
  Dobbeltklik på linjen for at skrive på den. Linjerne har rette vinkler eller er lige, som i de andre diagramtyper.
- **Knudepunkt:** et lille punkt, hvor flere linjer kan mødes.
- **Farve:** seks rolige farver til komponenter, personer og zoner.
- Skalering, kopiér og indsæt, flervalg, fortryd, «Arrangér», minikort og eksport (SVG, PNG, PDF og udskrift) virker
  som i de andre diagramtyper.
- **Mermaid (`architecture-beta`):** Eksport → Mermaid og Import → Mermaid (architecture-beta). Zoner bliver til
  `group`, komponenter og personer til `service` og knudepunkter til `junction`. Mermaids ikoner `cloud`, `database`,
  `disk`, `internet` og `server` svarer til Lucide-ikonerne `cloud`, `database`, `hard-drive`, `globe` og `server`;
  beslægtede ikoner får det nærmeste og resten intet, med en advarsel. Tekst på linjer, beskrivelser, farver og
  personer kan formatet ikke vise, og det siges ved eksporten. Zoner har intet ikon.
- **Kommandolinjen og MCP:** typen hedder `architecture`. Teksten «Navn» efterfulgt af linjeskift og mere tekst sætter
  også beskrivelsen. `schemawerk set-icon fil.swerk database Kunder` sætter elementets ikon.

### Ikonvælgeren

Vælg et element, og tryk `Alt+I`, højreklik → «Vælg ikon…» eller brug knappen i værktøjslinjen. «Ny komponent med
ikon…» opretter og vælger i ét.

- Søg på ikonets navn eller på et søgeord, også på dansk: «database», «sky», «bruger», «server», «mobil», «betaling»,
  «lager», «lås», «kalender», «pil op» og «stopur». `Enter` vælger det første match.
- Ikonerne kommer fra to sæt: **Lucide** og **Tabler** (outline-stilen; de udfyldte findes ikke). Filteret «Ikonsæt»
  viser «Alle sæt», kun Lucide eller kun Tabler. Et navn der findes i begge sæt vises én gang under «Alle sæt», som
  Lucide-udgaven; vælger du Tabler, får du Tabler-udgaven. Hold musen over et ikon for at se sættet.
- Ikonerne kan også findes efter kategori. `Pil ned` går fra søgefeltet til gitteret, piletasterne flytter rundt,
  `Enter` vælger, og `Escape` lukker.
- «Fjern ikon» tager ikonet væk. Senest brugte ikoner står øverst.
- Filen gemmer kun ikonets navn (fx `lucide:database`). Et ukendt navn vises som en stiplet firkant.
- Ikonerne er fra [Lucide](https://lucide.dev) (ISC) og [Tabler](https://tabler.io/icons) (MIT). Lucide-ikoner gemmes
  som `lucide:navn`, og Tabler-ikoner som `tabler:navn` (fx `tabler:stopwatch`). Ældre filer med `lucide:` vises uændret.

## Funktioner i C4-model

C4-modellen beskriver et system i tre niveauer: **systemkonteksten** (personer og systemer), **containere** (programmer
og databaser inde i et system) og **komponenter** (dele inde i en container). Hvert niveau er et underdiagram, og
navigationen står øverst på lærredet som brødsmuler: `System context › Webshop › API`.

- **Elementer:** personer, softwaresystemer, containere og komponenter. En container kan være en almindelig boks, en
  database, en kø, en webbrowser eller en mobilapp. Eksterne elementer er grå. Et element kan have et ikon og en farve
  fra det faste sæt (samme som i arkitekturoversigten).
- **Grænser:** en stiplet ramme, der samler elementer. Der er tre slags: virksomhed (på systemkonteksten), system
  (samler containere) og container (samler komponenter). Træk et element ind i en grænse for at lægge det der; en grænse
  flytter sit indhold med sig.
- **Relationer:** træk fra en prik til et andet element. Teksten skrives på linjen som `beskrivelse [teknologi]`, fx
  `Bruger webshoppen [HTTPS]`; teknologien står i firkantede parenteser efter beskrivelsen.
- **Niveauer:** dobbeltklik på et system eller en container (eller `Ctrl+↓`) går ned i det. `Ctrl+↑` går op igen. På
  et niveau vises de elementer, der hører dertil, og personer og systemer vises altid. Et navn ændres ét sted og vises
  derfor på alle niveauer.
- **Afledte relationer:** en relation til en container eller komponent vises også på niveauerne over, mellem de
  elementer, der ses dér: `Gæst → Webbooking` bliver til `Gæst → Bookingsystem` på systemkonteksten. Flere relationer
  mellem samme par samles til én pil, og en direkte relation mellem parret vises i stedet for den afledte. En afledt
  pil er stiplet og kan ikke redigeres eller slettes; vælg den for at se, hvor den kommer fra, og gå til niveauet med
  den rigtige relation.
- **Hvad der kan oprettes:** menuerne viser kun det, der hører til niveauet. Er et punkt ikke tilladt, er det grå med
  en forklaring, fx «Komponenter kan kun tilføjes i en container».
- **Forklaring:** «Forklaring» i værktøjslinjen viser de elementtyper, der er på niveauet. Den gemmes med diagrammet.
- **Eksempler:** «Webshop (C4)» viser kunde, medarbejder, webshoppen med fire containere og API'ets komponenter, samt
  betaling og e-mail. «Bookingsystem (C4)» er et mindre eksempel med to niveauer.
- **Eksport:** SVG, PNG og PDF eksporterer det niveau, der vises, eller alle niveauer (PDF: én side pr. niveau).
- **Tekstformater:** C4-PlantUML (`C4_Context`, `C4_Container`, `C4_Component`) og Mermaid C4 (`C4Context`,
  `C4Container`, `C4Component`) kan importeres og eksporteres. Makroer, som programmet ikke kender, og `!include`-linjer
  springes over med en advarsel. Ved eksport siges det, hvad formatet ikke kan vise: ikoner, farver, browser- og
  mobilformer (eksporteres som almindelige containere), linjer uden pil (eksporteres som pile), flerlinjede
  beskrivelser (samles på én linje) og forklaringen (kun i Mermaid). «C4-PlantUML (vist niveau)» og «Mermaid C4
  (vist niveau)» eksporterer kun det viste niveau, med de afledte relationer som almindelige `Rel`.
- **Kommandolinjen og MCP:** typen hedder `c4`. Med `--level` (MCP: `level`) viser `info`, `read_document`, `export`
  og `export_text` ét niveau, og afledte relationer er markeret med `derived`. Elementer oprettes med `add-person`, `add-system`, `add-container`,
  `add-component` og `add-boundary`, og et niveau angives med forælderen (systemet eller containeren).

## Funktioner i Flowchart

- **Figurer** efter ISO 5807 (proces, beslutning, start/slut, input/output, foruddefineret proces, dokument,
  flere dokumenter, manuel indtastning og handling, forberedelse, datalager, database, forbindelsespunkter,
  forsinkelse og kommentar) samt enkelte basisfigurer. Figurerne vælges under «Figurer»; `Insert` laver et trin
  under det valgte og forbinder dem, så forløbet kan bygges med tastaturet. «Skift figur» står i højreklikmenuen.
- **Pile** trækkes fra figurens prikker og kan have tekst (dobbeltklik). De to første pile ud fra en beslutning
  får «Ja» og «Nej». Diagrammet advarer om en beslutning med kun én udgang, pile ind i en start og ud af en slut.
- **Udseende:** tekst redigeres direkte i figuren, farven vælges under «Farve», et ikon sættes med `Alt+I`, og
  størrelsen ændres med håndtagene. Kopiér, sæt ind, flervalg, fortryd og gentag virker som i de andre typer.
- **Svømmebaner** kan være lodrette eller vandrette, med navn. Træk en figur ind i en bane, og træk i banens titel
  for at flytte banen. Alle baner i et diagram går samme vej. Automatisk placering holder hver figur i sin bane.
- **Retning:** «Arrangér oppefra og ned» eller «Arrangér fra venstre mod højre».
- **Import** fra Mermaid (`flowchart` og `graph`; `subgraph` bliver til baner) og PlantUML activity med den nye
  syntaks (`start`, `stop`, `:handling;`, `if`, `while`, `repeat` og `|bane|`).
- **Eksport** til Mermaid, PlantUML, SVG, PNG og PDF. Det, et format ikke kan vise, giver en advarsel: ikoner og
  visse figurer i begge tekstformater; i PlantUML også pile, der ikke passer i `if`/`while`/`repeat`, og retningen
  fra venstre mod højre uden baner. Mermaids `BT` og `RL` vises som oppefra og ned og fra venstre mod højre.

## Funktioner i Frit diagram

Et frit lærred uden regler, til tegninger der ikke passer i en bestemt diagramtype (fx et netværk eller en procesoversigt).
Intet valideres, og typen har ingen tekstformater; den eksporteres til SVG, PNG og PDF, som lærredet ser ud.

- **Figurer, tekst og ikoner:** alle 24 figurer fra figurbiblioteket, en tekstboks uden ramme og et ikon som eget element.
  Træk dem ud fra paletten til venstre, eller klik på dem. `Insert` lægger en figur, `Alt+T` en tekstboks og `Alt+I`
  vælger et ikon (søg på fx «kurv»). Tekst redigeres med dobbeltklik; størrelsen ændres med håndtagene.
- **Billeder:** et billede sættes på en figur som i mind map (højreklik «Tilføj billede…», træk en fil hen på figuren
  eller sæt ind fra udklipsholderen). Kopieres figuren til et andet diagram, følger billedet ikke med.
- **Linjer:** trækkes fra en figurs prikker. Under «Lines» vælges ret, retvinklet eller buet; pilespidser (ingen, pil, åben
  pil, rude, åben rude, cirkel) vælges for hver ende, stregen kan være hel, stiplet eller prikket, og teksten på linjen kan
  trækkes langs den. Enden følger figuren, hvor den er sluppet på kanten. En «fri linje» har ender, der kan trækkes
  hvor som helst, og et trukket midtpunkt bliver et knækpunkt (dobbeltklik fjerner det).
- **Udseende:** fyld, linjefarve, tykkelse, streg, skriftstørrelse, fed, kursiv, justering og gennemsigtighed i panelet til
  venstre og under «Appearance». Farverne er paletten eller en fri farve (vælger og hex-felt); de seneste frie farver huskes
  i diagrammet. «Kopiér udseende» (`Ctrl+Alt+C`) og «Indsæt udseende» (`Ctrl+Alt+V`) virker mellem figurer og linjer, og
  en ændring gælder alt markeret.
- **Orden, grupper og lås:** forrest/bagerst/et skridt frem/tilbage (`Ctrl+]`, `Ctrl+[`, med Skift helt), gruppér
  (`Ctrl+G`) og opløs (`Ctrl+Shift+G`). En gruppe flyttes og markeres som ét; dobbeltklik går ind i den. Et låst element
  (`Ctrl+L`, med et lille mærke) kan ikke flyttes, skaleres eller slettes, før det låses op i højreklikmenuen.
- **Justér og fordel:** venstre, vandret midte, højre, top, lodret midte og bund; fordel vandret eller lodret (mindst tre);
  samme bredde, højde eller størrelse. De eksisterende hjælpelinjer og magnetismen bruges.
- **Kommandolinjen og MCP:** typen hedder `freeform`. `set-appearance` (`set_appearance`) og `group`/`ungroup`
  (`group_elements`) ændrer udseende og grupper; figurer og linjer oprettes som i de andre typer. Rotation er ikke med.

## Sidepanelet

Flowchart, Arkitekturoversigt, C4-model og Frit diagram har et panel til venstre for lærredet. De andre typer har det
ikke endnu.

- **Tilføj:** træk et element ud på lærredet, også ind i en zone, en grænse eller en svømmebane. Et klik, eller `Enter`
  på punktet, tilføjer det midt i udsnittet. Det, der ikke må tilføjes på det viste C4-niveau, er gråt og forklarer
  hvorfor. En ny svømmebane lægges altid efter de andre.
- **Egenskaber:** felterne for det markerede element eller den markerede forbindelse (i Frit diagram «Udseende»). Er
  flere markeret, vises de fælles felter, og en ændring gælder dem alle. Diagrammet opdateres, mens der skrives, og alt
  skrevet i et felt fortrydes som ét trin. En afledt C4-relation kan ikke redigeres; panelet viser, hvilke relationer
  den kommer fra, med et link til niveauet.
- **Tastaturet:** `F6` går fra lærredet til paletten, `Tab` mellem felterne og `Escape` tilbage til lærredet.
- **Fold sammen:** med knappen øverst i panelet eller `Alt+B`. Valget huskes.

Panelet er en ekstra vej: menuerne, formularerne på lærredet og genvejene virker som før.

## Elementernes størrelse

Elementer får normalt størrelsen ud fra teksten. Et valgt element har håndtag i hjørner og på kanter, så det kan gøres
større eller smallere: processer, datalagre og eksterne enheder i DFD, tilstande, use cases, aktører, systemgrænser,
handlinger i aktivitetsdiagrammer og noter. Klasser og ER-tabeller kan gøres bredere; højden følger indholdet.

- Teksten ombrydes inden for den nye størrelse, og elementet kan ikke gøres mindre end teksten kræver. Lange ord knækkes
  ikke. Navne og medlemmer i tilstande, klasser og tabeller ombrydes ikke.
- En proces-cirkel (Yourdon/DeMarco) forbliver rund. Hold `Shift` nede for at bevare sideforholdet for andre former.
- Den trukne kant snapper til gitteret og til andre elementers kanter og midter (vises med en hjælpelinje). `Alt` slår
  hjælpelinjerne fra.
- Linjerne følger med under trækket. Ét træk er ét fortryd-trin.
- Størrelsen gemmes i filen og følger med i SVG, PNG, PDF og udskrift. «Automatisk størrelse» i højrekliksmenuen
  nulstiller den.
- Sammensatte tilstande følger deres indhold, og svømmebaner skaleres i deres egne kanter. En systemgrænse kan gøres
  større end sine use cases, men ikke mindre.
- Beholdere (systemgrænser, svømmebaner og sammensatte tilstande) følger samme regler: den fremhæves, mens man trækker
  et element hen over den; medlemskab afgøres af elementets midte; et element ligger helt inde eller helt ude (et
  ikke-medlem skubbes helt uden for kanten); og beholderen følger med, når den flyttes.

## PDF og udskrift

**Eksport → PDF…** og **Eksport → Udskriv…** (`Ctrl+P`, ⌘P på Mac) åbner den samme dialog med
forhåndsvisning af siderne. PDF'en bygges af SVG-eksporten, så den er vektorbaseret og ligner
diagrammet, med billeder, ikoner og markører, og teksten kan markeres og søges.

- **Papir:** A4, A3, A5, Letter, Legal eller egne mål i millimeter; stående, liggende eller
  automatisk efter diagrammets form; margener pr. side.
- **Skalering:** tilpas til side, tilpas til bredde, 100 % eller valgfri procent. Fylder diagrammet
  mere end én side, deles det med 10 mm overlap, og hver side får nummer, række og kolonne.
- **Sidehoved og sidefod:** filnavn, dato og sidenummer.
- **Indhold:** hele diagrammet eller kun det markerede; altid lyst, med mindre «Behold det
  aktuelle tema» er valgt. Indstillingerne huskes.
- **Gemme:** web downloader filen; desktop bruger gem-dialogen og spørger, før noget overskrives.
- **Skrifttyper:** Noto Sans (med Math, Symbols 2 og en ensfarvet Emoji; SIL OFL 1.1) indlejres, og
  teksten måles med de samme skrifter, så PDF'en er ens på alle maskiner. Derfor kan boksenes
  bredde afvige en smule fra skærmen. Kinesisk, japansk, koreansk og andre skriftsystemer uden for
  disse skrifter er ikke dækket, emojis er ensfarvede, og af en animeret GIF vises første billede.

Udskrift bruger de samme sider som PDF'en:

| Sted            | Udskrift                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------ |
| Web             | Browserens udskriftsdialog; papirstørrelsen sættes med `@page` (ældre Safari kan se bort). |
| Desktop Linux   | GTK's udskriftsdialog med den valgte papirstørrelse. Liggende sider drejes på arket.       |
| Desktop Windows | WebView2's udskriftsdialog (ikke afprøvet på en Windows-maskine).                          |
| Desktop macOS   | Ingen direkte udskrift: «Gem PDF og åbn» åbner filen i standardprogrammet (ikke afprøvet). |

Fra kommandolinjen:

```bash
schemawerk export shop.swerk --format pdf --out shop.pdf \
  --paper a3 --orientation landscape --margins 15 --scale 100 --footer name,page
```

## Eksempler

Hver diagramtype har to indbyggede eksempler: et lille, der viser det grundlæggende, og et
større med typens vigtigste funktioner (fx en webshop som klassediagram og som database, et
bibliotekssystem som use cases, login med token som sekvensdiagram). De findes på dansk og
engelsk og vises i brugerens sprog.

- Eksemplerne åbnes fra velkomstskærmen (grupperet efter type, med forhåndsbillede), fra menuen
  «Eksempler» i værktøjslinjen og på macOS fra Hjælp → Eksempler i den native menu.
- Et eksempel åbnes altid som et nyt, unavngivet dokument; Gem beder om et filnavn.
- Hver pakke leverer sine egne eksempler i `src/examples/`: kilden som tekst (Markdown, PlantUML
  eller Mermaid) pr. sprog og det genererede `.swerk`-indhold ved siden af, så de virker ens på
  web og desktop uden filadgang. Appen samler dem med `createExampleRegistry` (ikke et felt i
  `DiagramType`). Ændres en kilde, opdateres indholdet med
  `pnpm vitest run packages/<pakke>/src/examples -u`. Dataflowdiagrammets eksempler (et lønsystem og en webshop)
  har ingen tekstkilde; de bygges med typens kommandoer i `packages/diagrams/dfd/src/examples/`.

## Kendte begrænsninger

- **Diagram til kode er en engangseksport.** Den skriver nye filer og holder ikke koden og diagrammet
  synkrone. Den modsatte vej (opdatering fra kode) er en egen funktion, der kun gælder ER- og klassediagrammer.
- **Kodeimport er parsing, ikke kompilering.** Typer, der ikke kendes, kopieres uændret med en advarsel.
- **Mermaid kan ikke udtrykke sekvensdiagrammets roller** (database m.m.); de udelades ved eksport.
- **Datatyper i ER kontrolleres ikke.** Listen giver eksempler og en advarsel; en ukendt type gemmes uændret.
- **Tilstande med en overgang til sig selv** tegnes med en løkke, der forlader tilstanden og vender tilbage på samme side.
- **Værktøjslinjen over en linje** vælger en plads (under, over eller ved siden af midten), hvor den ikke dækker tekst,
  heller ikke en nabolinjes (fx beskeder tæt på hinanden i et sekvensdiagram).
- **Redigeringsformularen** løftes op, hvis den ellers ville gå under lærredet eller ind i hjælpelinjen nederst.
- **Typer i klasseformularen** får eksempler og en advarsel om ukendte typer, ligesom ER-formularen; der er ingen
  automatisk udfyldning af typer.
- **Fremmednøgler kobles ud fra navnet.** En kolonne som `customer_id`, `customerId` eller `CustomerId` kobles til
  Customer (også når tabellen hedder Customers), uanset om kolonnen findes, før relationen tegnes, tilføjes eller
  omdøbes bagefter, eller filen er ældre. Menuen «Fremmednøgle» (værktøjslinje og højreklik på relationen) viser
  kolonnerne i «mange»-tabellen som valg med flueben ved den valgte, og «Ingen». «Ingen» gemmes i filen, så navnet ikke
  kobler igen. Kun én kolonne kan vælges ad gangen; en sammensat nøgle følger navnene, men kan ikke vælges i menuen.
- **Automatisk rette vinkler** gælder op til 150 elementer i et diagram; over det tegnes lige linjer, medmindre
  diagrammet selv har valgt rette vinkler i «Linjer».
- **Frie emner i mind map** er kun med i `.swerk`, SVG, PNG og PDF; formater med et ren træ (Markdown, OPML, Mermaid,
  PlantUML, FreeMind) udelader dem med en advarsel. Et frit emnes undertræ ligger altid til højre for det, også i
  organisationsdiagrammet.
- **Hjælpelinjer ved træk** gælder ét element ad gangen; et flervalg følger kun gitteret.
- **Direkte udskrift** er kun testet på Linux.

## Struktur

```
packages/
  core/             Ren TypeScript (ingen React, ingen DOM): dokumentmodel, kommandoer
                    (command pattern), undo/redo, serialisering + validering + migrering,
                    DiagramType-interfacet og registeret.
  editor/           React-editoren: lærred (React Flow), værktøjslinje, tastatur, Zustand-store
                    og PlatformServices-interfacet. Kender hverken web eller Tauri.
  diagrams/         Én diagramtype pr. mappe (pakkerne hedder @schemawerk/diagram-<navn>):
    mindmap/        Mind map-typen. Roden (src/*.ts) er ren TypeScript: træudledning af noder
                    og kanter, kommandoer, layout, navigation, Markdown og SVG.
                    src/react/ indeholder nodekomponenter og den færdige editor-diagramtype.
    uml-class/      UML-klassediagrammet: klasser, noter, relationer, tekstformat for
                    klasser, PlantUML og Mermaid (import/eksport) og SVG. src/react/ har komponenterne.
    uml-usecase/    Use case-diagrammet: aktører, use cases, systemgrænser (afledt af
                    medlemmerne), relationsregler, arrangering, PlantUML og SVG.
    uml-state/      Tilstandsdiagrammet: tilstande med aktiviteter, start/slut/valg,
                    transitioner inkl. løkker, PlantUML, Mermaid og SVG.
    uml-activity/   Aktivitetsdiagrammet: handlinger, kontrolelementer, svømmebaner,
                    arrangering, Mermaid og SVG.
    uml-sequence/   Sekvensdiagrammet: deltagere, automatisk layout med livslinjer,
                    beskeder i tidsorden, aktiveringsbjælker, rammer (fragmenter),
                    PlantUML, Mermaid og SVG.
    dfd/            dataflowdiagrammet: processer, datalagre, eksterne enheder og datastrømme i niveauer
    flowchart/      Flowchart: figurer, beslutninger, svømmebaner, Mermaid, PlantUML og SVG.
    freeform/       Frit diagram: figurer, tekst, ikoner og frie linjer uden regler; udseende, orden, grupper, lås og SVG.
    er/             ER-diagrammet: entiteter med attributter, crow's foot-relationer og
                    fremmednøgler; Mermaid, PlantUML og SQL (egen lexer/parser, tre dialekter).
                    Følger fase 4-skabelonen: selection, actions, keyboard, type, arrange.
    c4/             C4-modellen: systemkontekst, container og komponent; C4-PlantUML, Mermaid C4 og SVG.
    architecture/   Arkitekturoversigt: komponenter, personer, zoner og forbindelser; Mermaid og SVG.
  shared/           Fælles for flere diagramtyper:
    diagram-common/ Fælles grundlag for alle UML-typer: geometri (kanter klippet til omrids),
                    relationsender (pile, trekanter, romber), fri placering på gitter,
                    lagdelt auto-arrangering, svømmebaner, standardtaster og SVG-hjælpere.
                    src/react/ har den fælles relationskomponent med tekstformular.
    shapes/         Figurbiblioteket (ISO 5807 og basisfigurer): konturer, tekstfelt og ombrydning som ren logik.
    icons/          Ikonbiblioteket: ikonsæt med licens, id'er, kategorier, søgeord og søgning.
  export/
    pdf/            PDF og udskriftssider ud fra SVG-eksporten (pdfkit og indlejrede skrifter).
                    Indlæses først, når PDF-dialogen åbnes eller der eksporteres.
  code-sync/        Kode til diagram: C# og TypeScript læses med web-tree-sitter (wasm, medfølger i
                    buildet) til klassediagrammer, og EF Core (DbContext, DbSet, konventioner og
                    OnModelCreating) til ER-diagrammer. Ren logik; værterne leverer wasm-filerne.
apps/
  cli/              Kommandolinjen `schemawerk` og MCP-serveren (`schemawerk mcp`): arbejder på
                    .swerk-filer uden React og DOM med de samme diagramtyper og kommandoer.
                    Bundles med esbuild til én fil. Se docs/mcp.md.
  web/              Vite-app. PlatformServices via File System Access API med fallback til
                    download og filvælger. Autosave til IndexedDB. Playwright-tests i e2e/.
  desktop/          Tauri v2-app der genbruger editoren. PlatformServices via plugin-dialog og
                    plugin-fs. På macOS en native menu (Fil, Rediger, Vis); på Linux og
                    Windows bruges appens egen værktøjslinje og genveje. Desktop-tests i e2e/
                    (tauri-driver + WebKitWebDriver + xdotool på Xvfb).
```

Afhængighederne går kun én vej: `core` ← `diagram-mindmap`/`diagram-common`/`diagram-uml-class`
(rene dele; reglerne står i [arkitektur.md](arkitektur.md)) og `core` ← `editor` ← de enkelte typers `react`-dele ← apps. ESLint håndhæver at `core` og den rene del af `diagram-mindmap`
ikke importerer React eller editoren, og `core` typechecker uden DOM-typer.

### Nøglebegreber

- **Dokument** (`DiagramDocument`): `id`, `diagramType`, `schemaVersion`, `nodes`, `edges`,
  `styles` og `metadata`. Uforanderligt; alle ændringer sker via kommandoer.
- **Kommando** (`Command`): `apply(doc)` returnerer det nye dokument _og_ den kommando der
  fortryder ændringen. Historikken gemmer kun de inverse kommandoer; undo/redo er symmetrisk.
  `composite` samler flere ændringer til ét trin.
- **DiagramType**: `id`, `displayName`, `createEmptyDocument`, `layout(document)` (positioner og
  præsentationsdata), `nodeComponents`, `keyboard` (tastebindinger som returnerer effekter),
  `validate` og en række valgfrie udvidelser (træk-og-slip, indsæt, farver, eksport/import,
  SVG-rendering, værktøjslinje-handlinger).
- **Frit placerede diagrammer** (UML) bruger de valgfrie dele af `DiagramType`: `moveNode`
  (træk, med live forhåndsvisning af kanterne), `connectionKinds` + `connect` (træk fra
  nodernes forbindelsesprikker), `selectedConnectionKind`/`setConnectionKind`, `createAt`
  (dobbeltklik) og `editOnType: false`. Mind map bruger dem ikke og er upåvirket.
- **PlatformServices**: åbn, gem, eksportér, udskriv og bekræft. Implementeres af hver app.

## Kom i gang

Krav: Node 20+ og pnpm 10 (`corepack enable pnpm`). Til desktop desuden Rust og Tauri's
systemkrav (se nedenfor).

```bash
pnpm install
pnpm dev:web        # webappen på http://localhost:5173
pnpm dev:desktop    # desktop-appen (Tauri) med hot reload
```

### Scripts i roden

| Script                 | Gør                                                                               |
| ---------------------- | --------------------------------------------------------------------------------- |
| `pnpm dev:web`         | Udviklingsserver for webappen                                                     |
| `pnpm dev:desktop`     | Desktop-appen i udviklingstilstand                                                |
| `pnpm test`            | Alle tests: unit (Vitest) og end-to-end (Playwright mod prod-build)               |
| `pnpm check`           | Hurtigt tjek af det ændrede: typecheck, lint, format og unit-tests                |
| `pnpm check:commit`    | Som `check`, plus størrelse, licenser, copyright og relevante e2e (Chromium)      |
| `pnpm verify`          | Fuld verifikation: typecheck, lint, format, unit, e2e, Tauri-build og desktop-e2e |
| `pnpm merge <gren>`    | Merger en gren til main, hvis `pnpm verify` har været grøn på dens sidste commit  |
| `pnpm test:unit`       | Kun unit tests                                                                    |
| `pnpm test:e2e`        | Bygger webappen og kører Playwright-testene                                       |
| `pnpm test:desktop`    | Desktop-e2e på en virtuel skærm (Xvfb); springes over uden Xvfb                   |
| `pnpm build:web`       | Produktionsbuild af webappen (`apps/web/dist`)                                    |
| `pnpm build:cli`       | Bygger kommandolinjen og MCP-serveren (`apps/cli/dist/schemawerk.mjs`)            |
| `pnpm build:desktop`   | Debug-build af Tauri-appen (uden installationspakker)                             |
| `pnpm typecheck`       | TypeScript strict på alle pakker                                                  |
| `pnpm lint` / `format` | ESLint / Prettier                                                                 |

Første gang Playwright bruges: `pnpm --filter @schemawerk/web exec playwright install chromium webkit`.

### Værktøjer til testene

| Værktøj                              | Bruges af                                      | Installation (Ubuntu/Debian)                      |
| ------------------------------------ | ---------------------------------------------- | ------------------------------------------------- |
| `pdftoppm`, `pdfinfo`, `pdftotext`   | Visuelle PDF-tests (web), PDF-tests på desktop | `sudo apt install poppler-utils`                  |
| `Xvfb`, `xdotool`, `WebKitWebDriver` | Desktop-tests                                  | `sudo apt install xvfb xdotool webkit2gtk-driver` |
| `tauri-driver`                       | Desktop-tests                                  | `cargo install tauri-driver`                      |

Mangler et værktøj, springes de berørte tests over med en besked om, hvad der skal installeres.
`pnpm verify` kan så være grøn, men commit'en noteres ikke og kan derfor ikke merges til main.

### Testniveauer og merge til main

- `pnpm check` køres ofte, `pnpm check:commit` før hver commit. Begge sammenligner med `main`
  (`--base <ref>` for noget andet, `--dry-run` for kun at se valget). Reglerne står i CLAUDE.md.
- `pnpm verify` noterer en grøn kørsel på et rent arbejdstræ i `.git/schemawerk-verified`.
- `pnpm merge <gren>` kræver, at grenens sidste commit er noteret, og at `main` ikke er kommet
  videre. Git-hooks stopper det samme ved et almindeligt `git merge` til main. De er en sikring mod
  fejl, ikke mod vilje: `--no-verify`, `--ff-only`, cherry-pick og commits direkte på main går uden om.

### Kommandolinje og MCP-server

```bash
pnpm build:cli
node apps/cli/dist/schemawerk.mjs new er shop.swerk
claude mcp add schemawerk -- node "$PWD/apps/cli/dist/schemawerk.mjs" mcp
```

`schemawerk` opretter, validerer, arrangerer, importerer og eksporterer `.swerk`-filer, og
`schemawerk mcp` lader Claude Code og Claude Desktop læse og redigere diagrammer. Åbnes den samme
fil i desktop-appen, indlæses AI'ens ændringer live som ét fortryd-trin. Installation,
konfiguration og alle værktøjer står i [docs/mcp.md](mcp.md).

### Kode som diagram

**Import → Kode (C#, TypeScript)…** i web og desktop (eller `schemawerk import csharp|typescript|code
<sti> --out f.swerk [--private] [--diagram class|er]`) læser en mappe eller flere filer og tegner dem.
Dialogen vælger sprog, mapper/filer, om private medlemmer skal med, og klasse- eller ER-diagram
(ER kræver C# med en `DbContext`). Resultatet arrangeres automatisk, og advarsler vises samlet bagefter.

| Genkendes                                                                                                | Bemærkninger                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C#: class, abstract class, interface, record, struct, enum, felter, properties, metoder, konstruktører   | Generics, `static`/`abstract`, synlighed, arv og implementering, navnerum.                                                                                                                                                                                                                                                                                             |
| TypeScript: class, abstract class, interface, enum, objekt-typealiasser, parameter-properties, accessors | `extends`/`implements`, `namespace`; navnerum og modul gemmes på elementerne.                                                                                                                                                                                                                                                                                          |
| Associationer                                                                                            | Fra properties/felter hvis type er en anden indlæst klasse; multiplicitet fra `?`, samlinger (`List`, `IEnumerable`, `ICollection`, arrays, `Array<T>` m.fl.) og `[T, ...T[]]`. Gensidige properties bliver én association.                                                                                                                                            |
| EF Core                                                                                                  | `DbContext`/`DbSet`, `[Key]`, `Id`/`NavnId`, `[ForeignKey]`, `[Required]`, `[MaxLength]`, `[Column]`, `[Table]`, nullable, navigationer, `HasKey`, `HasOne`/`HasMany`/`WithOne`/`WithMany`/`HasForeignKey`/`IsRequired`, `Property(...).HasMaxLength/HasColumnName`, `ToTable`, unikke indekser, `IEntityTypeConfiguration<T>`, mange-til-mange (implicit join-tabel). |

Begrænsninger: koden skal ikke kunne kompileres (syntaksfejl giver en advarsel, og det læselige bruges),
men der laves ingen typeanalyse; typer matches på navn. Nullable læses fra projektfilerne og
`#nullable`-direktiver; hvad der understøttes af EF Core står i [efcore.md](efcore.md).
Wasm-grammatikkerne (`tree-sitter-c-sharp`, `tree-sitter-typescript`, MIT) hentes aldrig fra nettet.

Koden kan vises på tre måder: **Domænemodel** (hvad handler systemet om?), **Datamodel (EF Core)** (hvad bliver
gemt?) og **Database (ER-diagram)** (hvordan ligger det i databasen?). Dialogen forklarer forskellen.

Et **klassediagram** viser som standard datamodellen (de klasser, EF Core gemmer), når projektet har en
`DbContext`, og ellers domænemodellen. Under **Flere valg** kan du vælge domænemodellen, projekter eller alt. Tests,
handlere, DTO’er, controllere, repositories, domænetjenester, domænehændelser og anden infrastruktur er udeladt og
kan tilvælges. Du kan også fravælge navnerum i et træ og nøjes med typerne tæt på en klasse. Stærkt typede id’er
(`ArtistId`) vises som relationer til entiteten, også uden navigation, og medlemmer fra egne baseklasser kan foldes
ind. Reglerne står i
[docs/code-import.md](code-import.md).

### Living diagrams from code

A diagram imported from code can be updated when the code changes, without losing the work done in it.
This works for **ER diagrams** (C# with EF Core, read from the `DbContext` or from the `ModelSnapshot`) and
**UML class diagrams** (C# and TypeScript).

In the web and desktop app, choose **Import → Update from code…** and read the list of
added, changed, renamed and removed tables, classes, columns, members and relations before applying it. The
update is a single undo step. Positions, column comments, your own relation labels, and notes, elements and
relations you drew yourself are kept. New elements are placed next to something they are related to, and
nothing else moves. Where the code and the diagram disagree about something that came from the code, the code
wins. The diagram remembers how it was imported (EF Core source, or focus, filters, folding and private
members). For a class diagram those choices are shown again and can be changed: **Data model (EF Core)** (the
default for a new import with a `DbContext`), **Domain model**, **One or more projects** or **Everything**, plus the left-out groups such as domain events. The
preview lists what the new choices add and remove separately from changes in the code, and one button resets to
the choices from the import.

Schemawerk remembers where the code was read from, so the next update does not ask. The full path is kept in
the app's local settings, never in the `.swerk` file; only a relative path is written there, and only when the
code is in the same folder tree as the file. If the folder is gone you are asked again and shown the old path.
In the dialog you can choose another place or forget it; on the command line, pass a folder or `--forget`. In
Chromium you may be asked to allow access again with one click; Firefox and Safari only remember the folder's
name. Details are in [docs/code-import.md](code-import.md).

To try it without code of your own, open **Web shop from C# code** on the start page of the web app, choose
**Import → Update from code…** and then **Use version 2 of the example**.

From the command line (built from this repository with `pnpm build:cli`):

```bash
node apps/cli/dist/schemawerk.mjs sync docs/model.swerk src           # update the diagram
node apps/cli/dist/schemawerk.mjs sync docs/model.swerk src --check   # only report
node apps/cli/dist/schemawerk.mjs sync docs/model.swerk src --focus ef  # new choices for a class diagram
node apps/cli/dist/schemawerk.mjs sync docs/model.swerk               # from where it was read last
```

With `--check` nothing is written. The exit code is 0 when the diagram matches the code, 1 when it is behind
(or the command failed, for instance on a missing folder) and 2 on wrong usage, so the same line fails a CI
step. As a git hook, in `.git/hooks/pre-commit` (made executable), with `SCHEMAWERK` set to the path of
`schemawerk.mjs`:

```sh
#!/bin/sh
exec node "$SCHEMAWERK" sync docs/model.swerk src --check
```

Limitations: a renamed column or member shows as one removed and one added, so a comment on that column is
lost. A renamed table or class is only recognised when it has at least two columns or members, most of them
unchanged, and there is one candidate. While a file has syntax errors nothing is removed, so `--check` does not
report removals then. Code without project files takes the folder name as its project name, so use the same
folder name if the import filtered on projects.

### Diagram som kode

**Eksport → Kode (C#, TypeScript)…** i web og desktop (eller `schemawerk export <fil> --format csharp-classes|typescript-classes|csharp-efcore --out <mappe>`)
genererer kode fra diagrammet og viser forhåndsvisningen og advarslerne, før noget gemmes. Web henter filerne som zip;
desktop gemmer i en mappe, og en eksisterende fil erstattes kun efter bekræftelse.

| Diagram       | Genereres                                                                                                                                                                                                      | Valg                       |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Klassediagram | C#: klasser, abstrakte klasser, interfaces, records, structs, enums, properties med nullable reference types, metoder der kaster `NotImplementedException`, arv, implementering, navnerum og én fil pr. type   | navnerum for typer uden et |
| Klassediagram | TypeScript: interfaces, klasser, enums (eller union-typer), valgfrie felter (`?`), og én fil pr. type eller alt i én fil                                                                                       | filer, enum-form, filnavn  |
| ER-diagram    | C# med EF Core: entiteter med `[Table]`, nøgler, kolonner med `MaxLength`/`Required`/`TypeName`, navigationer, `DbContext` med `DbSet` og `OnModelCreating` (unikke indekser, standardværdier for tal og bool) | navnerum                   |

Typer i klassediagrammet oversættes til C#- og TypeScript-typer, uanset hvordan de er skrevet (fx `Int`
eller `string`). En type der ikke kendes, kopieres uændret, og eksporten skriver en advarsel om den.

Medlemmer får PascalCase-navne som standard (valget «PascalCase for medlemmer» slås fra for at beholde navnene).
Kun de `using`-linjer filen bruger, skrives med. Namespace-feltet foreslår et navn ud fra filnavnet (eller titlen, hvis
filen ikke er gemt), og `DbContext` får navnet efter filen, fx `OrderSysDbContext`.
EF Core-eksporten giver navigationer i begge ender af en relation (`Customer` i `Order`, og en samling i flertal,
fx `ICollection<Order> Orders`, i `Customer`); en valgfri fremmednøgle giver nullable navigationer.

Eksporten er en engangsgenerering: den skriver nye filer og følger ikke senere ændringer i diagrammet eller
i koden. Vil du have koden opdateret, eksportér igen til en ny mappe og sammenlign selv. (Den modsatte vej
findes som opdatering fra kode, se nedenfor.)

Koden kan importeres igen med kodeimporten og giver det samme diagram (testet for alle tre). Ikke alt kan udtrykkes:
relationsnavne i ER-diagrammer, kolonnekommentarer, ikke-numeriske standardværdier, `internal` i TypeScript og
navnerum i TypeScript bevares ikke, og eksporten skriver en advarsel om det. C#-navne bliver til PascalCase.
Compile-testene kører `dotnet build` (springes over uden dotnet) og `tsc`.

### Desktop

Desktop-appen kræver Rust (stable) og Tauri v2's systemkrav. På Ubuntu/Debian:

```bash
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev \
  libssl-dev libayatana-appindicator3-dev librsvg2-dev
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

Debug-buildet ligger bagefter i `apps/desktop/src-tauri/target/debug/schemawerk-desktop`.
Installationspakker bygges med `pnpm --filter @schemawerk/desktop tauri build`:

- **Linux:** kun `deb` og `rpm` (sat i `src-tauri/tauri.linux.conf.json`, som Tauri fletter oven i
  `tauri.conf.json`). Pakkerne bruger systemets egne GTK-, WebKitGTK- og øvrige biblioteker, som
  installeres af pakkehåndteringen som afhængigheder. AppImage er fravalgt, fordi den pakker
  disse biblioteker (bl.a. GTK og WebKitGTK under LGPL) med appen; uden AppImage distribuerer
  Schemawerk ingen LGPL-biblioteker.
- **Windows og macOS:** standardmålene (msi/nsis hhv. app/dmg).

Tauri er låst til 2.12-serien (`tauri ~2.12.7`, `tauri-build ~2.7.6`, `@tauri-apps/api 2.12.5`),
fordi `tauri-plugin-dialog` 2.8.4 endnu bygger mod gtk 0.18, mens Tauri 2.13 er gået til gtk
0.19. Når plugin'et følger med, kan alle Tauri-pakker løftes samlet.

## Tilføj en ny diagramtype

En diagramtype er en pakke der implementerer `DiagramType` fra `@schemawerk/core`. Hverken kernen
eller editoren skal ændres.

Nye UML-agtige typer kan genbruge det meste fra `@schemawerk/diagram-common`:
`freeformKeyboard()` (med egen flyt/slet), `moveNodeTo`, `connectNodes` (evt. med løkker og
dubletter), `deleteElement`, `routeEdges` (kanter klippet til rektangel, ellipse eller rombe,
parallelle kanter side om side, løkker, faste tekster), `arrangeLayered` (med cyklusbrydning) og
`RelationEdge`, samt `reorderNode`/`reorderEdge` til typer hvor rækkefølgen betyder noget.
Et nodelayout kan desuden have `zIndex`, `passThrough` (rammer man kan klikke igennem) og
`connectable: false`, og en handling kan have en `group`, så den vises i en menu.
`diagram-uml-sequence` viser at en type også kan have et helt automatisk layout og bruge
`moveNode` til at ændre rækkefølge i stedet for position. En ny type definerer hovedsageligt sine nodeformer,
relationstabel og import/eksport-formater; `diagram-uml-state` er den mindste skabelon.

1. **Opret pakken** `packages/diagrams/<navn>` (pakkenavn `@schemawerk/diagram-<navn>`) med samme opsætning
   som `packages/diagrams/mindmap`
   (`package.json` med `exports` for `.` og `./react`, `tsconfig.json`, `vitest.config.ts`).
2. **Model og regler (ren TypeScript)** i `src/`:
   - Vælg node- og kanttyper (fx `uml.class`, `uml.association`) og hvad der ligger i `data`.
   - Skriv `validate(doc)` med typens regler.
   - Skriv kommandoer som `composite` af kernens primitiver (`insertNode`, `insertEdge`,
     `setNodeData`, `setStyle` …), så undo/redo virker automatisk.
   - Skriv `layout(doc, { measureText })`, som returnerer `nodes` (x, y, bredde, højde + `data`
     til komponenten), `edges` (start- og slutpunkt + `data`) og `bounds`. Til typer med fri
     placering kan positionerne blot læses fra `node.data`.
   - Definér `keyboard` som en liste af bindinger, der returnerer en `EditorEffect`
     (`{ command, select, edit }`).
   - Valgfrit: `dropNode`, `pasteText`, `colorChoices`/`setColor`, `textExports`,
     `textImports`, `renderSvg` og `actions` til værktøjslinjen.
   - Lav en fabrik à la `createMindMapType(nodeComponents, edgeComponents)` og test det hele med
     Vitest uden DOM.
3. **Visning (React)** i `src/react/`: nodekomponenter der modtager `DiagramNodeProps`
   (`node`, `layout`, `selected`, `editing` …) og evt. kantkomponenter med `DiagramEdgeProps`.
   `NodeTextEditor` fra editoren giver indlejret tekstredigering. Eksportér den færdige
   `EditorDiagramType`.
4. **Registrér typen** i begge apps (`apps/web/src/main.tsx` og `apps/desktop/src/main.tsx`):

   ```ts
   const registry = createRegistry([mindMapDiagramType, umlClassDiagramType]);
   ```

   «Ny» og «Importér» er menuer med alle registrerede typer, og filer åbnes med den rigtige
   type ud fra `diagramType`. Giv typen en `description` og et `icon` (navn fra
   `packages/editor/src/icons.tsx`) til «Ny»-menuen. Husk også et punkt i macOS' native menu
   (`apps/desktop/src-tauri/src/main.rs` og `runMenuCommand` i `apps/desktop/src/main.tsx`).

5. **Filformat**: ændres strukturen inkompatibelt, hæves `CURRENT_SCHEMA_VERSION` i core, og der
   tilføjes en migrering i `migrations` (`serialization.ts`), så gamle filer stadig kan åbnes.

## Tests

- **Unit (Vitest)**: kommandoer, undo/redo, serialisering, validering og migrering (core);
  layout uden overlap og med balanceret fordeling, fold, flytning af undertræer, navigation,
  Markdown frem og tilbage (også 100 tilfældige træer) og SVG (mind map); geometri,
  relationsender, fri placering og auto-arrangering (diagram-common); klassetekst, kommandoer,
  layout, tastatur, validering, PlantUML og Mermaid frem og tilbage og SVG (klassediagram); omrids-klipning,
  parallelle kanter og løkker (diagram-common); systemgrænser og medlemskab, relationsregler og
  arrangering (use case); tilstandstekst, transitionsregler, løkker og Mermaid (tilstand); baner,
  flowregler, arrangering og Mermaid frem og tilbage (aktivitet); automatisk layout,
  rækkefølge af deltagere og beskeder, aktiveringer, rammer (indramning, else-grene,
  flytning over rammekanter, oprydning), PlantUML og Mermaid (sekvens); Mermaid-titler og escaping (diagram-common); store og
  filhandlinger mod en falsk platform og en minimal testdiagramtype (editor).
- **End-to-end (Playwright)** mod produktionsbuildet af webappen i Chromium og WebKit:
  oprettelse med Tab/Enter, piletaster, redigering, sletning, fold, undo/redo, træk-og-slip,
  farver, zoom, gem/åbn (både File System Access API og fallback), eksport til Markdown, SVG
  og PNG, autosave og indsæt fra udklipsholderen. For klassediagrammer: oprettelse (knap og
  dobbeltklik), redigering af klasser, relationer trukket mellem klasser, skift af
  relationstype, multipliciteter, note-forbindelser, flytning med træk og piletaster,
  sletning, Arrangér, gem/åbn samt PlantUML- og SVG-eksport. For use case: aktør, use case
  ved dobbeltklik i systemet, associationer og «include», medlemskab ved træk ind og ud,
  flytning af hele systemet og PlantUML. For tilstande: forløb med `Insert`, redigering af
  tilstande og transitioner, løkker, start/slut/valg, afvisning af ugyldige transitioner,
  PlantUML og SVG. For aktivitet: forløb med tastatur og kontrolelementer, vagter, baner og
  Mermaid. For sekvens: deltagere, beskeder med tekst, svar, fortryd af ny besked, rækkefølge
  med træk og `Alt+↑`, rammer (alt/else, indlejret loop, klik gennem rammer, udpakning og
  fortryd), aktiveringsbjælker samt PlantUML. Mermaid-import og -eksport for klasse, tilstand
  og sekvens.
- WebKit (WPE MiniBrowser) segfaulter ved parallelle workers på Linux, så `pnpm test:e2e` kører Chromium parallelt
  og derefter WebKit serielt (`--workers=1`).
- **PDF:** unit-tests læser de genererede PDF'er (sidetal, format, retning, margener, skalering,
  sidehoved, sidenumre og tekstudtræk for alle diagramtyper), visuelle tests sammenligner den
  rasteriserede side med PNG-eksporten, og e2e-tests dækker dialogen på web og desktop, herunder
  GTK's gem- og udskriftsdialog. Desktop-testene spærrer for rigtige printere.

## Licens og ophavsret

Copyright (c) 2026 Henrik Juhl. All rights reserved.

Schemawerk er gratis at bruge, men det er ikke open source.

- Du må hente og bruge de officielle udgaver gratis til alle formål, også på arbejdet.
- Du må læse kildekoden og selv bygge den uændret til eget brug.
- Du må ikke ændre koden og dele den, udgive egne versioner eller videredistribuere kildekoden eller udgaver
  af programmet.
- Diagrammer, kode og andre filer, du laver med Schemawerk, er dine.

De fulde vilkår står i [LICENSE](../LICENSE) (på engelsk).

Linux-udgaven distribueres kun som deb og rpm og bruger systemets egne biblioteker (GTK,
WebKitGTK m.fl.); de følger ikke med Schemawerk og er derfor ikke med i listen nedenfor. AppImage
er fravalgt, fordi den ville pakke disse LGPL-biblioteker med appen.

Tredjepartskomponenter, der følger med appen (fx React, React Flow, d3, Zustand, Lucide- og Tabler-ikoner,
skriften Inter og Tauri med tilhørende Rust-crates), er omfattet af deres egne licenser som listet
i [THIRD_PARTY_LICENSES.txt](../THIRD_PARTY_LICENSES.txt). Filen kommer med i web-buildet og i
desktop-appen og kan ses i appens Om-dialog.

- `pnpm licenses:generate` opdaterer THIRD_PARTY_LICENSES.txt ud fra de aktuelle afhængigheder
  (npm-produktionsafhængigheder i web og desktop samt Rust-crates i Tauri-binæren).
- `pnpm licenses:check` (del af `pnpm verify`) fejler, hvis en distribueret afhængighed har en
  copyleft- eller ukendt licens, mangler licenstekst, eller hvis filen er forældet. Godkendte
  undtagelser (MPL-2.0-crates fra Tauris CSS-parser) står i `scripts/third-party-licenses.mjs`.
- `pnpm headers:check` (del af `pnpm verify`) fejler, hvis en kildefil mangler copyright-linjen;
  `pnpm headers:fix` tilføjer den.
