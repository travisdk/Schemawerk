// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//! Vinduets ikon på Linux. Tauri giver kun vinduet ét billede; GTK får her alle
//! størrelser og vælger selv, så titellinjen får den forenklede udgave og
//! vinduesskifteren den fulde.

use gtk::gdk_pixbuf::Pixbuf;
use gtk::prelude::GtkWindowExt;
use tauri::{Manager, Runtime};

const SIZES: [&[u8]; 7] = [
    include_bytes!("../icons/16x16.png"),
    include_bytes!("../icons/24x24.png"),
    include_bytes!("../icons/32x32.png"),
    include_bytes!("../icons/48x48.png"),
    include_bytes!("../icons/64x64.png"),
    include_bytes!("../icons/128x128.png"),
    include_bytes!("../icons/128x128@2x.png"),
];

/// Et vindue uden ikonliste beholder Tauris eget ikon, så fejl her må gerne ignoreres.
pub fn apply<R: Runtime>(app: &tauri::App<R>) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let Ok(gtk_window) = window.gtk_window() else {
        return;
    };
    let icons: Vec<Pixbuf> = SIZES
        .iter()
        .filter_map(|png| Pixbuf::from_read(std::io::Cursor::new(*png)).ok())
        .collect();
    gtk_window.set_icon_list(&icons);
}
