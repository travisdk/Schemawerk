// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Skjul konsolvinduet på Windows i release-builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::menu::{Menu, MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::{AppHandle, Emitter, Runtime};

mod i18n;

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
fn build_menu<R: Runtime>(app: &AppHandle<R>, language: &str) -> tauri::Result<Menu<R>> {
    let tx = i18n::menu_texts(language);
    let export = SubmenuBuilder::new(app, tx.export)
        .item(&item(app, "export-svg", tx.export_svg, None)?)
        .item(&item(app, "export-png", tx.export_png, None)?)
        .item(&item(app, "export-text", tx.export_text, None)?)
        .item(&item(app, "export-mermaid", tx.export_mermaid, None)?)
        .item(&item(app, "export-sql", tx.export_sql, None)?)
        .build()?;

    let file = SubmenuBuilder::new(app, tx.file)
        .item(&item(app, "new", tx.new, Some("CmdOrCtrl+N"))?)
        .item(&item(app, "new-mindmap", tx.new_mindmap, None)?)
        .item(&item(app, "new-uml-class", tx.new_uml_class, None)?)
        .item(&item(app, "new-uml-usecase", tx.new_uml_usecase, None)?)
        .item(&item(app, "new-uml-state", tx.new_uml_state, None)?)
        .item(&item(app, "new-uml-activity", tx.new_uml_activity, None)?)
        .item(&item(app, "new-uml-sequence", tx.new_uml_sequence, None)?)
        .item(&item(app, "new-er", tx.new_er, None)?)
        .item(&item(app, "open", tx.open, Some("CmdOrCtrl+O"))?)
        .separator()
        .item(&item(app, "save", tx.save, Some("CmdOrCtrl+S"))?)
        .item(&item(
            app,
            "save-as",
            tx.save_as,
            Some("CmdOrCtrl+Shift+S"),
        )?)
        .separator()
        .item(&export)
        .item(&item(app, "import-markdown", tx.import_markdown, None)?)
        .item(&item(
            app,
            "import-plantuml",
            tx.import_plantuml_class,
            None,
        )?)
        .item(&item(
            app,
            "import-plantuml-usecase",
            tx.import_plantuml_usecase,
            None,
        )?)
        .item(&item(
            app,
            "import-plantuml-state",
            tx.import_plantuml_state,
            None,
        )?)
        .item(&item(
            app,
            "import-mermaid-activity",
            tx.import_mermaid_activity,
            None,
        )?)
        .item(&item(
            app,
            "import-plantuml-sequence",
            tx.import_plantuml_sequence,
            None,
        )?)
        .item(&item(
            app,
            "import-mermaid-class",
            tx.import_mermaid_class,
            None,
        )?)
        .item(&item(
            app,
            "import-mermaid-state",
            tx.import_mermaid_state,
            None,
        )?)
        .item(&item(
            app,
            "import-mermaid-sequence",
            tx.import_mermaid_sequence,
            None,
        )?)
        .item(&item(app, "import-sql", tx.import_sql, None)?)
        .item(&item(app, "import-mermaid-er", tx.import_mermaid_er, None)?)
        .item(&item(
            app,
            "import-plantuml-er",
            tx.import_plantuml_er,
            None,
        )?)
        .separator()
        .item(&PredefinedMenuItem::quit(app, Some(tx.quit))?)
        .build()?;

    // Fortryd/Gentag håndteres af editoren (Ctrl/Cmd+Z, Ctrl+Y, Ctrl/Cmd+Shift+Z),
    // så menupunkterne har ingen accelerator og stjæler ikke tasterne fra tekstfelter.
    let edit = SubmenuBuilder::new(app, tx.edit)
        .item(&item(app, "undo", tx.undo, None)?)
        .item(&item(app, "redo", tx.redo, None)?)
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .build()?;

    let view = SubmenuBuilder::new(app, tx.view)
        .item(&item(app, "fit", tx.fit, None)?)
        .build()?;

    let mut menu = MenuBuilder::new(app);
    #[cfg(target_os = "macos")]
    {
        // Egen Om-dialog (version, copyright og tredjepartslicenser) i stedet for systemets.
        let app_menu = SubmenuBuilder::new(app, "Schemawerk")
            .item(&item(app, "about", tx.about, None)?)
            .separator()
            .item(&item(
                app,
                "preferences",
                tx.preferences,
                Some("CmdOrCtrl+,"),
            )?)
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

/// Frontend melder brugerfladens sprog (fra Indstillinger), så menuen følger det.
#[tauri::command]
fn set_menu_language<R: Runtime>(app: AppHandle<R>, language: String) -> Result<(), String> {
    if cfg!(target_os = "macos") {
        let menu = build_menu(&app, &language).map_err(|e| e.to_string())?;
        app.set_menu(menu).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            // Kun macOS får den native menulinje; på Linux og Windows ville den ligge
            // som en gammeldags GTK/Win32-menu oven over appens egen værktøjslinje.
            if cfg!(target_os = "macos") {
                // Systemets sprog indtil frontend melder brugerens valg (set_menu_language).
                let language = std::env::var("LANG").unwrap_or_default();
                let menu = build_menu(app.handle(), &language)?;
                app.set_menu(menu)?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![set_menu_language])
        .on_menu_event(|app, event| {
            if let Some(command) = event.id().as_ref().strip_prefix(PREFIX) {
                let _ = app.emit(MENU_EVENT, command.to_string());
            }
        })
        .run(tauri::generate_context!())
        .expect("Schemawerk could not start");
}
