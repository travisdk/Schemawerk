# Changelog

## 1.0.0-beta.5 (2026-12-23)

- New elements, zones, boundaries and swimlanes are no longer placed on top of existing elements: they go to the
  nearest free spot to the middle of the visible canvas, and the view follows if that spot is off screen.
- Flowchart, architecture overview and C4 have a side panel like the freeform diagram: a palette to drag or add elements
  from, and the properties of the selection (common properties when several elements are selected). The panel can be
  collapsed (Alt+B), F6 moves the keyboard to it, and typing in one field is a single undo step. In C4 the palette
  follows the level, and an implied relation lists where it comes from.
- The source code has been reorganised (`packages/` is now grouped by role) without changes in behaviour.
- C4: implied relations. A relation between containers or components is shown on the levels above, between the visible
  parents, as a dashed arrow that the legend explains. Selecting it lists where it comes from and leads there; it cannot
  be edited or deleted. SVG, PNG and PDF include them, C4-PlantUML and Mermaid C4 can be exported for the shown level,
  and `--level` on the command line and in the MCP server marks them.
- Fixed: the two C4 examples follow the C4 model. People and external systems are connected on the drawn levels, the
  payment and mail relations start at the part that uses them, the hotel boundary holds the receptionist and the booking
  system, and the examples open with the legend shown.
- New diagram type: freeform diagram, a free canvas without rules. It has all 24 shapes, text boxes, icons and images, dragged
  from a palette or added from the keyboard, and lines that are straight, right-angled or curved, with arrow ends, dashes,
  free ends and bend points. Fill, line, font, alignment and opacity can be changed on everything selected at once (also
  with free colours), appearance can be copied between elements, and elements can be ordered, grouped, locked, aligned and
  distributed. It exports to SVG, PNG and PDF, works from the command line and the MCP server (`set-appearance`, `group`),
  and has two examples (a network drawing and a process overview).
- The shape drawing, shape names and text measuring of the flowchart now live in the shared shapes package, and line
  ends have a circle.
- New diagram type: flowchart, with ISO 5807 symbols, labelled arrows (Yes/No suggested on decisions), colours, icons
  and vertical or horizontal swimlanes that automatic layout respects. It imports and exports Mermaid flowchart and
  PlantUML activity, has two examples, and works from the command line and the MCP server.
- New diagram type: architecture overview, with components, people, zones inside zones, labelled connections, a small
  set of colours and two examples. It imports and exports Mermaid `architecture-beta`, and works from the command line
  and the MCP server.
- New diagram type: C4 model, on three levels (system context, container and component). People, software systems,
  containers (plain, database, queue, web browser or mobile app), components and boundaries, with labelled relations that
  carry a technology. Double-click or Ctrl+↓/↑ moves between the levels, a legend can be shown, and two examples (a webshop
  and a booking system) are included. It imports and exports C4-PlantUML and Mermaid C4, and works from the command line
  and the MCP server.
- Fixed: a C4 element that is not a member of a boundary no longer sits inside it. Arrange, import, moving and the
  examples push such elements outside the boundary, and each level keeps the positions of the people and systems it shares
  with the other levels.
- Command line and MCP: a level is chosen by a unique key (`1.2` for data flow, `online-shop/api` for C4) or by its full
  title, without regard to case. Names with spaces and systems that start with the same word can be chosen, and an
  unknown or ambiguous level lists the keys. `export_svg` and `export_pdf` accept `level` (and `allLevels` for PDF).
- Icon library: Lucide icons with one search by name and keyword (also Danish), categories and full keyboard control.
  Mind map search finds keywords too, and unknown icons are shown with a neutral placeholder.
- Icon library: Tabler (outline style, MIT) is added as a second icon set, with its own categories. The picker searches
  both sets at once, shows a name that exists in both only once (Lucide), and can be filtered to «All sets», Lucide or
  Tabler; the set is shown when hovering an icon. Danish search words now cover 286 icons (e.g. «lås», «kalender»,
  «pil op», «stopur»). Existing `lucide:` icons are shown unchanged; command line and MCP accept `tabler:name`.

## 1.0.0-beta.4 (2026-12-19)

- Data flow diagrams: a copy of a data store can be inserted, copies on a level are marked, and a process that has been
  broken down can be copied. Export includes all levels.
- Relation labels (names, multiplicities, roles) stay out of the way of shapes and lines. A label can be dragged and
  reset with «Automatic placement».
- Elements can be resized with handles.
- Class diagrams: the fields and ends of a relation are named after the classes, and the ends are highlighted. «Reference
  by id» is an association with «by id».
- Mind map: the fold action is named after the current state, and a folded branch shows how many items it hides. Free
  items and layouts (balanced, right side only, organisation chart) are available.
- Containers: the drop target is highlighted while dragging, and swimlanes are drawn as one table.
- Menus: disabled items say why, and names are never broken in the middle of a word.
- Relation lines in ER diagrams meet the middle of the row at both ends, and rows snap while moving.
- Desktop app: line style can be chosen from the Lines menu.

## 1.0.0-beta.3 (2026-12-14)

- The start page shows the version in small text under the logo (it replaces the «Beta» mark).
- Fixed: the toolbar of a relation could cover the line itself, so a click meant to select it could hit «Delete».
- Fixed: «Fit» was ignored when clicked right after zooming.
- Fixed: the command line no longer prints an error when its output is piped to a command that stops reading, such as
  `head`.

## 1.0.0-beta.2 (2026-12-14)

- The Linux packages are built on Ubuntu 22.04, so the program needs glibc 2.34 or newer (beta.1 was built on a newer
  Ubuntu and asked for glibc 2.39, which gave a warning on Ubuntu 22.04).

## 1.0.0-beta.1 (2026-12-14)

First versioned release. Version 1.0 is work in progress; more features are being added over time.

- **CI** on Linux and Windows with GitHub Actions.
- **Windows packages:** a desktop installer (NSIS) and the command line as a zip, built by a workflow that is started by
  hand. Not yet tried on a real Windows machine.
- The About dialog, the web demo and the README say that Schemawerk is work in progress.
- Fixed: on Windows, saving or updating a diagram whose source code is on another drive than the file no longer hangs.
- The version is shown as «1.0 beta 1» in the app, the web demo and the command line; the file names keep `1.0.0-beta.1`.
- **Diagram types:** mind map; UML class, use case, state, activity and sequence diagrams; ER diagrams in crow's foot
  notation.
- **Editing:** keyboard and mouse editing, undo and redo, automatic layout, right-angle or straight lines, minimap,
  light and dark theme, English and Danish.
- **Formats:** its own `.swerk` file; export to SVG, PNG and PDF, and printing; import and export of Mermaid,
  PlantUML, SQL, Markdown outline, FreeMind/Freeplane and OPML (which formats apply depends on the diagram type);
  import of XMind.
- **Code:** C# and TypeScript to class diagrams, EF Core to ER diagrams, diagrams back to C#, TypeScript or EF Core,
  and updating an imported diagram when the code changes.
- **Command line and MCP server:** create, inspect, edit, convert and export `.swerk` files without the app.
- **Apps:** web app and a desktop app (Tauri) packaged as deb and rpm.
