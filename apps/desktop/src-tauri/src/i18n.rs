// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//! Tekster i den native menu (kun macOS). Resten af brugerfladen oversættes i
//! frontend (se `createTranslator` i @schemawerk/core).
//!
//! Et nyt sprog tilføjes som endnu en `MenuTexts`-konstant og et match-led i
//! `menu_texts`; ukendte sprog falder tilbage til engelsk.

pub struct MenuTexts {
    pub file: &'static str,
    pub new: &'static str,
    pub new_mindmap: &'static str,
    pub new_uml_class: &'static str,
    pub new_uml_usecase: &'static str,
    pub new_uml_state: &'static str,
    pub new_uml_activity: &'static str,
    pub new_uml_sequence: &'static str,
    pub open: &'static str,
    pub save: &'static str,
    pub save_as: &'static str,
    pub export: &'static str,
    pub export_svg: &'static str,
    pub export_png: &'static str,
    pub export_text: &'static str,
    pub export_mermaid: &'static str,
    pub import_markdown: &'static str,
    pub import_plantuml_class: &'static str,
    pub import_plantuml_usecase: &'static str,
    pub import_plantuml_state: &'static str,
    pub import_mermaid_activity: &'static str,
    pub import_plantuml_sequence: &'static str,
    pub import_mermaid_class: &'static str,
    pub import_mermaid_state: &'static str,
    pub import_mermaid_sequence: &'static str,
    pub quit: &'static str,
    pub edit: &'static str,
    pub undo: &'static str,
    pub redo: &'static str,
    pub view: &'static str,
    pub fit: &'static str,
    // Bruges kun i macOS-appmenuen.
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    pub about: &'static str,
    // Bruges kun i macOS-appmenuen.
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    pub preferences: &'static str,
}

pub const EN: MenuTexts = MenuTexts {
    file: "File",
    new: "New",
    new_mindmap: "New mind map",
    new_uml_class: "New UML class diagram",
    new_uml_usecase: "New UML use case diagram",
    new_uml_state: "New UML state diagram",
    new_uml_activity: "New UML activity diagram",
    new_uml_sequence: "New UML sequence diagram",
    open: "Open…",
    save: "Save",
    save_as: "Save As…",
    export: "Export",
    export_svg: "SVG Image…",
    export_png: "PNG Image…",
    export_text: "Text (Markdown / PlantUML / Mermaid)…",
    export_mermaid: "Mermaid…",
    import_markdown: "Import Markdown Outline…",
    import_plantuml_class: "Import PlantUML (class)…",
    import_plantuml_usecase: "Import PlantUML (use case)…",
    import_plantuml_state: "Import PlantUML (state)…",
    import_mermaid_activity: "Import Mermaid (activity)…",
    import_plantuml_sequence: "Import PlantUML (sequence)…",
    import_mermaid_class: "Import Mermaid (class)…",
    import_mermaid_state: "Import Mermaid (state)…",
    import_mermaid_sequence: "Import Mermaid (sequence)…",
    quit: "Quit",
    edit: "Edit",
    undo: "Undo",
    redo: "Redo",
    view: "View",
    fit: "Fit to Screen",
    about: "About Schemawerk",
    preferences: "Settings…",
};

pub const DA: MenuTexts = MenuTexts {
    file: "Fil",
    new: "Ny",
    new_mindmap: "Nyt mind map",
    new_uml_class: "Nyt UML-klassediagram",
    new_uml_usecase: "Nyt UML-use case-diagram",
    new_uml_state: "Nyt UML-tilstandsdiagram",
    new_uml_activity: "Nyt UML-aktivitetsdiagram",
    new_uml_sequence: "Nyt UML-sekvensdiagram",
    open: "Åbn…",
    save: "Gem",
    save_as: "Gem som…",
    export: "Eksportér",
    export_svg: "SVG-billede…",
    export_png: "PNG-billede…",
    export_text: "Tekst (Markdown / PlantUML / Mermaid)…",
    export_mermaid: "Mermaid…",
    import_markdown: "Importér Markdown-outline…",
    import_plantuml_class: "Importér PlantUML (klasse)…",
    import_plantuml_usecase: "Importér PlantUML (use case)…",
    import_plantuml_state: "Importér PlantUML (tilstand)…",
    import_mermaid_activity: "Importér Mermaid (aktivitet)…",
    import_plantuml_sequence: "Importér PlantUML (sekvens)…",
    import_mermaid_class: "Importér Mermaid (klasse)…",
    import_mermaid_state: "Importér Mermaid (tilstand)…",
    import_mermaid_sequence: "Importér Mermaid (sekvens)…",
    quit: "Afslut",
    edit: "Rediger",
    undo: "Fortryd",
    redo: "Gentag",
    view: "Vis",
    fit: "Tilpas til skærm",
    about: "Om Schemawerk",
    preferences: "Indstillinger…",
};

/// Menuteksterne for et BCP 47-sprog (fx "en-US"); falder tilbage til engelsk.
pub fn menu_texts(locale: &str) -> &'static MenuTexts {
    // Sprogdelen af fx "da_DK.UTF-8" eller "en-US".
    match locale.split(['-', '_', '.']).next().unwrap_or("") {
        "da" => &DA,
        _ => &EN,
    }
}
