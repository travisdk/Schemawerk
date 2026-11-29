// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Skjul konsolvinduet på Windows i release-builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::menu::{Menu, MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::{AppHandle, Emitter, Runtime};

/// Hændelsen frontend lytter på; payload er kommando-id'et uden "dmx:"-præfiks.
const MENU_EVENT: &str = "schemawerk://menu";
const PREFIX: &str = "dmx:";

fn item<R: Runtime>(
    app: &AppHandle<R>,
    id: &str,
    text: &str,
    accelerator: Option<&str>,
) -> tauri::Result<tauri::menu::MenuItem<R>> {
    let builder = MenuItemBuilder::with_id(format!("{PREFIX}{id}"), text);
    match accelerator {
        Some(acc) => builder.accelerator(acc).build(app),
        None => builder.build(app),
    }
}

/// Native menu. CmdOrCtrl giver Cmd på macOS og Ctrl på Windows/Linux.
fn build_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let export = SubmenuBuilder::new(app, "Eksportér")
        .item(&item(app, "export-svg", "SVG-billede…", None)?)
        .item(&item(app, "export-png", "PNG-billede…", None)?)
        .item(&item(app, "export-text", "Tekst (Markdown / PlantUML / Mermaid)…", None)?)
        .item(&item(app, "export-mermaid", "Mermaid…", None)?)
        .build()?;

    let file = SubmenuBuilder::new(app, "Fil")
        .item(&item(app, "new", "Ny", Some("CmdOrCtrl+N"))?)
        .item(&item(app, "new-mindmap", "Nyt mind map", None)?)
        .item(&item(app, "new-uml-class", "Nyt UML-klassediagram", None)?)
        .item(&item(app, "new-uml-usecase", "Nyt UML-use case-diagram", None)?)
        .item(&item(app, "new-uml-state", "Nyt UML-tilstandsdiagram", None)?)
        .item(&item(app, "new-uml-activity", "Nyt UML-aktivitetsdiagram", None)?)
        .item(&item(app, "new-uml-sequence", "Nyt UML-sekvensdiagram", None)?)
        .item(&item(app, "open", "Åbn…", Some("CmdOrCtrl+O"))?)
        .separator()
        .item(&item(app, "save", "Gem", Some("CmdOrCtrl+S"))?)
        .item(&item(app, "save-as", "Gem som…", Some("CmdOrCtrl+Shift+S"))?)
        .separator()
        .item(&export)
        .item(&item(app, "import-markdown", "Importér Markdown-outline…", None)?)
        .item(&item(app, "import-plantuml", "Importér PlantUML (klasse)…", None)?)
        .item(&item(app, "import-plantuml-usecase", "Importér PlantUML (use case)…", None)?)
        .item(&item(app, "import-plantuml-state", "Importér PlantUML (tilstand)…", None)?)
        .item(&item(app, "import-mermaid-activity", "Importér Mermaid (aktivitet)…", None)?)
        .item(&item(app, "import-plantuml-sequence", "Importér PlantUML (sekvens)…", None)?)
        .item(&item(app, "import-mermaid-class", "Importér Mermaid (klasse)…", None)?)
        .item(&item(app, "import-mermaid-state", "Importér Mermaid (tilstand)…", None)?)
        .item(&item(app, "import-mermaid-sequence", "Importér Mermaid (sekvens)…", None)?)
        .separator()
        .item(&PredefinedMenuItem::quit(app, Some("Afslut"))?)
        .build()?;

    // Fortryd/Gentag håndteres af editoren (Ctrl/Cmd+Z, Ctrl+Y, Ctrl/Cmd+Shift+Z),
    // så menupunkterne har ingen accelerator og stjæler ikke tasterne fra tekstfelter.
    let edit = SubmenuBuilder::new(app, "Rediger")
        .item(&item(app, "undo", "Fortryd", None)?)
        .item(&item(app, "redo", "Gentag", None)?)
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .build()?;

    let view = SubmenuBuilder::new(app, "Vis")
        .item(&item(app, "fit", "Tilpas til skærm", None)?)
        .build()?;

    let mut menu = MenuBuilder::new(app);
    #[cfg(target_os = "macos")]
    {
        // Egen Om-dialog (version, copyright og tredjepartslicenser) i stedet for systemets.
        let app_menu = SubmenuBuilder::new(app, "Schemawerk")
            .item(&item(app, "about", "Om Schemawerk", None)?)
            .separator()
            .services()
            .separator()
            .hide()
            .hide_others()
            .show_all()
            .separator()
            .quit()
            .build()?;
        menu = menu.item(&app_menu);
    }
    menu = menu.item(&file).item(&edit).item(&view);
    menu.build()
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            // Kun macOS får den native menulinje; på Linux og Windows ville den ligge
            // som en gammeldags GTK/Win32-menu oven over appens egen værktøjslinje.
            if cfg!(target_os = "macos") {
                let menu = build_menu(app.handle())?;
                app.set_menu(menu)?;
            }
            Ok(())
        })
        .on_menu_event(|app, event| {
            if let Some(command) = event.id().as_ref().strip_prefix(PREFIX) {
                let _ = app.emit(MENU_EVENT, command.to_string());
            }
        })
        .run(tauri::generate_context!())
        .expect("Schemawerk kunne ikke starte");
}
