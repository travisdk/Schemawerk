// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Skjul konsolvinduet på Windows i release-builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::menu::{Menu, MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::{AppHandle, Emitter, Runtime};

mod i18n;
mod printing;
#[cfg(target_os = "linux")]
mod window_icon;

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

/// Et eksempel i menuen: [id, navn, diagramtype] (sendt fra frontend, så menuen
/// følger eksempelregistreringen og brugerens sprog).
type MenuExample = Vec<String>;

/// Hjælp → Eksempler, med en undermenu pr. diagramtype i den rækkefølge frontend sender.
fn help_menu<R: Runtime>(
    app: &AppHandle<R>,
    tx: &i18n::MenuTexts,
    examples: &[MenuExample],
) -> tauri::Result<tauri::menu::Submenu<R>> {
    let mut groups: Vec<(String, Vec<(String, String)>)> = Vec::new();
    for example in examples {
        let [id, label, group] = [0, 1, 2].map(|i| example.get(i).cloned().unwrap_or_default());
        match groups.iter_mut().find(|(name, _)| *name == group) {
            Some((_, items)) => items.push((id, label)),
            None => groups.push((group, vec![(id, label)])),
        }
    }
    let mut menu = SubmenuBuilder::new(app, tx.examples);
    for (group, items) in &groups {
        let mut sub = SubmenuBuilder::new(app, group);
        for (id, label) in items {
            sub = sub.item(&item(app, &format!("example-{id}"), label, None)?);
        }
        menu = menu.item(&sub.build()?);
    }
    SubmenuBuilder::new(app, tx.help)
        .item(&menu.build()?)
        .build()
}

/// Native menu. CmdOrCtrl giver Cmd på macOS og Ctrl på Windows/Linux.
fn build_menu<R: Runtime>(
    app: &AppHandle<R>,
    language: &str,
    examples: &[MenuExample],
) -> tauri::Result<Menu<R>> {
    let tx = i18n::menu_texts(language);
    let export = SubmenuBuilder::new(app, tx.export)
        .item(&item(app, "export-svg", tx.export_svg, None)?)
        .item(&item(app, "export-png", tx.export_png, None)?)
        .item(&item(app, "export-pdf", tx.export_pdf, None)?)
        .item(&item(app, "export-text", tx.export_text, None)?)
        .item(&item(app, "export-mermaid", tx.export_mermaid, None)?)
        .item(&item(app, "export-sql", tx.export_sql, None)?)
        .separator()
        .item(&item(app, "export-freemind", tx.export_freemind, None)?)
        .item(&item(app, "export-opml", tx.export_opml, None)?)
        .item(&item(app, "export-mermaid-mindmap", tx.export_mermaid_mindmap, None)?)
        .item(&item(app, "export-plantuml-mindmap", tx.export_plantuml_mindmap, None)?)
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
        .item(&item(app, "new-architecture", tx.new_architecture, None)?)
        .item(&item(app, "new-c4", tx.new_c4, None)?)
        .item(&item(app, "new-flowchart", tx.new_flowchart, None)?)
        .item(&item(app, "new-freeform", tx.new_freeform, None)?)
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
        .item(&item(app, "print", tx.print, Some("CmdOrCtrl+P"))?)
        .item(&item(app, "import-markdown", tx.import_markdown, None)?)
        .item(&item(app, "import-freemind", tx.import_freemind, None)?)
        .item(&item(app, "import-opml", tx.import_opml, None)?)
        .item(&item(app, "import-mermaid-mindmap", tx.import_mermaid_mindmap, None)?)
        .item(&item(app, "import-plantuml-mindmap", tx.import_plantuml_mindmap, None)?)
        .item(&item(app, "import-xmind", tx.import_xmind, None)?)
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
        .item(&item(
            app,
            "import-mermaid-architecture",
            tx.import_mermaid_architecture,
            None,
        )?)
        .item(&item(
            app,
            "import-mermaid-flowchart",
            tx.import_mermaid_flowchart,
            None,
        )?)
        .item(&item(
            app,
            "import-plantuml-flowchart",
            tx.import_plantuml_flowchart,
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
        .item(&item(app, "insert-image", tx.insert_image, None)?)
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
    if !examples.is_empty() {
        menu = menu.item(&help_menu(app, tx, examples)?);
    }
    menu.build()
}

/// Frontend melder brugerfladens sprog (fra Indstillinger) og eksemplerne, så menuen følger dem.
#[tauri::command]
fn set_menu_language<R: Runtime>(
    app: AppHandle<R>,
    language: String,
    examples: Option<Vec<MenuExample>>,
) -> Result<(), String> {
    if cfg!(target_os = "macos") {
        let examples = examples.unwrap_or_default();
        let menu = build_menu(&app, &language, &examples).map_err(|e| e.to_string())?;
        app.set_menu(menu).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            #[cfg(target_os = "linux")]
            window_icon::apply(app);
            // Kun macOS får den native menulinje; på Linux og Windows ville den ligge
            // som en gammeldags GTK/Win32-menu oven over appens egen værktøjslinje.
            if cfg!(target_os = "macos") {
                // Systemets sprog indtil frontend melder brugerens valg (set_menu_language).
                let language = std::env::var("LANG").unwrap_or_default();
                let menu = build_menu(app.handle(), &language, &[])?;
                app.set_menu(menu)?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            set_menu_language,
            printing::print_webview,
            printing::open_pdf
        ])
        .on_menu_event(|app, event| {
            if let Some(command) = event.id().as_ref().strip_prefix(PREFIX) {
                let _ = app.emit(MENU_EVENT, command.to_string());
            }
        })
        .run(tauri::generate_context!())
        .expect("Schemawerk could not start");
}
