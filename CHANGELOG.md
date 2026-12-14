# Changelog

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
