# Changelog

## 1.0.0 (2026-12-13)

First versioned release.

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
