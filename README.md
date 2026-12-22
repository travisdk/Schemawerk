<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/logo-dark.svg" />
    <img src="assets/brand/logo-light.svg" alt="Schemawerk" height="72" />
  </picture>
</h1>

[![CI](https://github.com/travisdk/Schemawerk/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/travisdk/Schemawerk/actions/workflows/ci.yml)

Schemawerk is a diagram editor for mind maps, UML and database diagrams that runs in the browser and as a desktop app,
and can turn C# and TypeScript code into diagrams and back again.

> **Schemawerk 1.0 beta 4 is work in progress.** More features are being added over time.

![C# code with an EF Core model imported as an ER diagram, a column added, and EF Core code exported again](docs/images/readme-efcore.gif)

## License

Schemawerk is free to use, but it is not open source.

- You may download and use the official builds for free, for any purpose, including at work.
- You may read the source code and build it yourself for your own use.
- You may not modify the code and share it, publish your own versions, or redistribute the source code or builds.
- Diagrams and other files you make with Schemawerk are yours.

The full terms are in [LICENSE](LICENSE). Third-party components keep their own licenses, listed in [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).

## Diagrams

| UML class diagram                                    | ER diagram                                           |
| ---------------------------------------------------- | ---------------------------------------------------- |
| ![UML class diagram](docs/images/readme-class.png)   | ![ER diagram](docs/images/readme-er.png)             |
| **UML sequence diagram**                             | **UML activity diagram**                             |
| ![Sequence diagram](docs/images/readme-sequence.png) | ![Activity diagram](docs/images/readme-activity.png) |
| **Mind map**                                         | **UML use case diagram**                             |
| ![Mind map](docs/images/readme-mindmap.png)          | ![Use case diagram](docs/images/readme-usecase.png)  |

The pictures show the built-in examples and are made by `scripts/readme-media.mjs`.

## Features

**Diagram types:** mind map; UML class, use case, state, activity and sequence diagrams; ER diagrams in crow's foot
notation; data flow diagrams (Yourdon/DeMarco or Gane & Sarson) with decomposition into levels; architecture overviews with
components, people, zones and icons; C4 models (context, container and component levels) with people, systems, containers,
components and boundaries; flowcharts with ISO 5807 symbols and swimlanes; and a freeform diagram: a free canvas with all the shapes, text, icons and free lines. The user interface is available in English and Danish, in a light and a dark theme.

**Import and export.** Diagrams are saved as `.swerk` files (JSON). Every type exports to SVG, PNG and PDF. Text
formats:

| Diagram   | Import                                                               | Export                                                        |
| --------- | -------------------------------------------------------------------- | ------------------------------------------------------------- |
| Mind map  | Markdown outline, FreeMind/Freeplane, OPML, Mermaid, PlantUML, XMind | Markdown outline, FreeMind/Freeplane, OPML, Mermaid, PlantUML |
| Class     | PlantUML, Mermaid                                                    | PlantUML, Mermaid                                             |
| Use case  | PlantUML                                                             | PlantUML                                                      |
| State     | PlantUML, Mermaid                                                    | PlantUML, Mermaid                                             |
| Activity  | Mermaid                                                              | Mermaid                                                       |
| Sequence  | PlantUML, Mermaid                                                    | PlantUML, Mermaid                                             |
| ER        | Mermaid, PlantUML, SQL (SQL Server, PostgreSQL, SQLite)              | Mermaid, PlantUML, SQL (same three dialects)                  |
| DFD       | none                                                                 | Mermaid                                                       |
| Overview  | Mermaid (`architecture-beta`)                                        | Mermaid (`architecture-beta`)                                 |
| C4        | C4-PlantUML, Mermaid C4                                              | C4-PlantUML, Mermaid C4                                       |
| Flowchart | Mermaid, PlantUML (activity)                                         | Mermaid, PlantUML (activity)                                  |
| Freeform  | none                                                                 | none (SVG, PNG and PDF only)                                  |

**Code to diagram.** C# and TypeScript become UML class diagrams. A focus setting keeps the domain or data model and
leaves out handlers, DTOs and infrastructure. The code is parsed, not compiled.

**EF Core.** A `DbContext` or a `ModelSnapshot` becomes an ER diagram: conventions, data annotations and the fluent
API, inheritance mappings, owned and complex types, join tables and indexes. What is and is not supported is listed in
[docs/efcore.md](docs/efcore.md).

**Diagram to code.** Class diagrams export to C# or TypeScript, ER diagrams to C# with EF Core. What cannot be
expressed is reported as a warning.

**Update from code.** A diagram imported from code can be updated when the code changes. You see the list of changes
first; positions, your own notes and labels are kept, and the update is one undo step.

**PDF and print.** Vector PDF with selectable text, paper sizes, scaling, page splitting, header and footer. Direct
printing on the desktop has been tried on Linux only.

**Command line and MCP server.** `schemawerk` creates, checks, imports, exports and syncs `.swerk` files without the
app, and `schemawerk mcp` lets an AI tool read and edit diagrams. See [docs/mcp.md](docs/mcp.md).

A detailed user guide, in Danish, is in [docs/brugervejledning.md](docs/brugervejledning.md).

## Known limitations

- **Diagram to code is a one-off export.** It writes new files and does not keep code and diagram in sync. The reverse
  direction, updating a diagram from code, is a separate feature and only covers ER and class diagrams.
- **Code import parses the source; it does not compile it.** Types it does not know are copied unchanged, with a warning.
- **Mermaid cannot express sequence diagram participant roles** (such as database). They are left out of a Mermaid export.
- **ER data types are not checked.** The type field shows examples of common types and warns about unknown ones; it never blocks.
- **State self-transitions are drawn as loops** that leave and return on the same side of the state.
- **The line toolbar picks a free spot** (below, above or beside the middle) so it does not cover text, including that of a neighbouring line.
- **The edit form is lifted** when it would go below the canvas or into the bottom help line.
- **Class type fields show examples and warn about unknown types**, like the ER type field; there is no type autocomplete.
- **Foreign keys are linked by name** (`customer_id`, `customerId`, `CustomerId` to Customer or Customers), also for columns
  added or renamed later and in older files. The Foreign key menu lists the columns of the "many" table and "None"; "None" is
  saved in the file. Only one column can be chosen at a time.
- **Automatic orthogonal lines** apply up to 150 elements in a diagram. Above that, straight lines are used unless the
  diagram sets orthogonal routing itself.
- **Free mind map topics** are saved in the `.swerk` file and included in SVG, PNG and PDF. Tree-only formats (Markdown,
  OPML, Mermaid, PlantUML, FreeMind) leave them out with a warning. A free topic's subtopics always lie to its right.
- **Snap guides while dragging** work on one element at a time; a multi-selection follows the grid only. Use-case
  ellipses ignore a saved line-end side.
- **Data flow diagrams** export images and PDF of the level that is shown, or of all levels (one file per level, or one set of pages per level in the PDF). The Mermaid
  export keeps the levels as nested groups but loses the layout, the frame and the exact symbols. There is no import,
  and flows between levels are not checked beyond warning about a parent flow that is not connected inside.
- **Direct printing** has been tried on Linux only.

## Everything stays on your machine

The web app is static files and runs in the browser. Documents are saved in the browser's own storage (IndexedDB) or in
files you choose, and code you import is parsed locally. An end-to-end test
([demo.spec.ts](apps/web/e2e/demo.spec.ts)) opens every diagram type, updates a diagram from code, saves a PDF and
reads the license list, and fails if the app contacts any address other than its own.

## Architecture

A pnpm monorepo. Arrows point from a package to what it depends on.

```mermaid
graph TD
  subgraph apps
    web["web"]
    desktop["desktop (Tauri)"]
    cli["cli (command line, MCP)"]
  end
  subgraph diagrams["diagram types"]
    mindmap["diagram-mindmap"]
    uml["diagram-uml-* and diagram-er"]
  end
  web & desktop --> editor["editor (React)"]
  web & desktop & cli --> diagrams
  web & desktop & cli --> code["code-sync"]
  web & desktop & cli --> pdf
  editor --> core["core (pure TypeScript)"]
  mindmap --> core
  uml --> diagramcommon["diagram-common"]
  uml --> core
  diagramcommon --> core
  code --> uml
  code --> core
  pdf --> core
```

- `core` holds the document model, commands with undo and redo, serialization and the `DiagramType` contract. It knows
  nothing about React or the DOM.
- The editor talks to diagram types only through `DiagramType` and never imports one.
- Differences between browser and desktop sit behind the `PlatformServices` interface.
- The folders under `packages/` and the dependency rules are described in [docs/arkitektur.md](docs/arkitektur.md)
  (in Danish).

## Quality

| Tests                                   | Number                               |
| --------------------------------------- | ------------------------------------ |
| Unit and integration (Vitest)           | 1672                                 |
| Web end-to-end (Playwright)             | 174, run in both Chromium and WebKit |
| Desktop end-to-end (tauri-driver, Xvfb) | 31                                   |
| Performance regression (Vitest)         | 7                                    |

Numbers as of version 1.0 beta 3. A few tests are skipped when a tool or a sample project is not installed.

`pnpm verify` runs type checking, lint, a size ratchet for long files and functions, formatting, copyright headers,
third-party license checks, unit and performance tests, web end-to-end tests, a desktop build, a check that no build
contains source maps, and the desktop end-to-end tests. A branch can only be merged into `main` after a green run on
its last commit.

[CI](.github/workflows/ci.yml) runs type checking, lint, formatting and the other static checks on Linux, and the unit,
performance and web end-to-end tests on Linux and Windows. CI runs the web end-to-end tests in Chromium only; WebKit
and the desktop end-to-end tests run locally in `pnpm verify`. On Windows the end-to-end tests skip the screenshot
comparisons, whose reference pictures are made on Linux.

Written during the work (in Danish):

- [docs/review-2026-11.md](docs/review-2026-11.md): code review and clean-up plan
- [docs/perf-2026-11.md](docs/perf-2026-11.md): performance measurements before and after
- [docs/layout-2026-12.md](docs/layout-2026-12.md): the automatic layout and how it is measured
- [docs/efcore.md](docs/efcore.md): what the EF Core import understands

Code comments and test names are in Danish.

## How it was built

The code was written with [Claude Code](https://claude.com/claude-code). My role was architecture, requirements,
prioritisation, review and the quality rules. [CLAUDE.md](CLAUDE.md) (in Danish) is an example of how the work was
steered: the conventions, the test strategy and the places where new functionality belongs.

## Run it locally

You may build Schemawerk from the unmodified source for your own use; see [License](#license).

The project is developed with Node.js 24 and pnpm 10 (`corepack enable pnpm`). The desktop app also needs Rust and
[Tauri's system packages](https://tauri.app/start/prerequisites/).

```bash
pnpm install
pnpm dev:web        # web app on http://localhost:5173
pnpm dev:desktop    # desktop app with hot reload
pnpm check          # type check, lint, format and tests for what has changed
pnpm verify         # everything
```

## Install the desktop app

`pnpm release` builds the packages for the system it runs on into `dist/release`, with checksums in `SHA256SUMS`. The
build workflow ([build.yml](.github/workflows/build.yml), started by hand) makes all of them:

| File                                    | For                                                |
| --------------------------------------- | -------------------------------------------------- |
| `Schemawerk_1.0.0-beta.4_amd64.deb`     | Debian and Ubuntu: `sudo apt install ./<file>`     |
| `Schemawerk-1.0.0-beta.4-1.x86_64.rpm`  | Fedora and relatives: `sudo dnf install ./<file>`  |
| `Schemawerk_1.0.0-beta.4_x64-setup.exe` | Windows installer                                  |
| `schemawerk-cli-1.0.0-beta.4.tar.gz`    | Command line on Linux; needs Node.js 20 or newer   |
| `schemawerk-cli-1.0.0-beta.4.zip`       | Command line on Windows; needs Node.js 20 or newer |

The Linux packages are built on Ubuntu 22.04. The program needs glibc 2.34 or newer and uses the system's GTK and
WebKitGTK 4.1. The deb has been installed and started in clean Ubuntu 22.04 and 24.04 containers and the rpm in a
Fedora 45 container; the program has also been started on Linux Mint 22.3, without installing the package. The command
line has been run with Node.js 20 in the Ubuntu containers. The Windows packages are built by CI but have not been
tried on a real Windows machine yet, and they are not signed. There are no tested builds for macOS.

## The web demo

`pnpm build:demo` builds the web app for the path `/app/` into `dist/demo`. All asset paths start with `/app/`; a server
hosting it should redirect `/app` to `/app/`. The demo shows a line saying that it is a demo, and that Schemawerk is
work in progress.

## Third-party material

Libraries and fonts that ship with the apps have their own licenses, listed in
[THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).

The pictures `docs/images/layout-eshop-*.png` are diagrams generated from the source code of Microsoft's
[eShop](https://github.com/dotnet/eShop) sample application, MIT License, Copyright (c) .NET Foundation and
Contributors. No eShop source code is included in this repository.
