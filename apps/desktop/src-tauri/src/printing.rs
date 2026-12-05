// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//! Udskrift og åbning af PDF-filer.
//!
//! Linux: Tauris egen `print()` åbner udskriftsdialogen uden sideopsætning, så papirstørrelsen
//! ville følge printerens standard. Derfor åbnes GTK-dialogen her med den valgte størrelse.
//! Windows bruger `window.print()` i WebView2 (følger `@page`), og macOS tilbyder PDF'en i stedet.

use std::path::Path;
use std::process::Command;

/// Åbner systemets udskriftsdialog for webview'et og venter, til udskriften er færdig eller opgivet,
/// så frontend ved hvornår udskriftssiderne må fjernes igen.
#[tauri::command]
pub async fn print_webview(
    window: tauri::WebviewWindow,
    width_mm: f64,
    height_mm: f64,
) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        let (done, result) = std::sync::mpsc::channel();
        window
            .with_webview(move |webview| linux::print(&webview.inner(), width_mm, height_mm, done))
            .map_err(|e| e.to_string())?;
        tauri::async_runtime::spawn_blocking(move || result.recv())
            .await
            .map_err(|e| e.to_string())?
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (window, width_mm, height_mm);
        Err("not supported on this platform".into())
    }
}

#[cfg(target_os = "linux")]
mod linux {
    use gtk::prelude::*;
    use gtk::{PageOrientation, PageSetup, PaperSize, Unit};
    use std::cell::RefCell;
    use std::rc::Rc;
    use std::sync::mpsc::Sender;
    use webkit2gtk::{PrintOperation, PrintOperationExt, PrintOperationResponse, WebView};

    /// Kendte størrelser (PWG-navne), så printeren vælger den rigtige papirbakke.
    const NAMED: [(&str, f64, f64); 5] = [
        ("iso_a3", 297.0, 420.0),
        ("iso_a4", 210.0, 297.0),
        ("iso_a5", 148.0, 210.0),
        ("na_letter", 215.9, 279.4),
        ("na_legal", 215.9, 355.6),
    ];

    fn page_setup(width: f64, height: f64) -> PageSetup {
        let (short, long) = (width.min(height), width.max(height));
        let named = NAMED
            .iter()
            .find(|(_, w, h)| (w - short).abs() < 0.5 && (h - long).abs() < 0.5);
        let paper = match named {
            Some((name, _, _)) => PaperSize::new(Some(name)),
            None => PaperSize::new_custom("schemawerk", "Schemawerk", short, long, Unit::Mm),
        };
        let setup = PageSetup::new();
        setup.set_paper_size(&paper);
        // Altid stående: med liggende retning udskriver WebKitGTK blanke sider efter dialogen
        // (set i 2.52). Liggende sider drejes derfor i frontend.
        setup.set_orientation(PageOrientation::Portrait);
        // Margenerne ligger allerede i siderne.
        setup.set_top_margin(0.0, Unit::Mm);
        setup.set_bottom_margin(0.0, Unit::Mm);
        setup.set_left_margin(0.0, Unit::Mm);
        setup.set_right_margin(0.0, Unit::Mm);
        setup
    }

    pub fn print(webview: &WebView, width: f64, height: f64, done: Sender<Result<(), String>>) {
        let operation = PrintOperation::new(webview);
        operation.set_page_setup(&page_setup(width, height));
        // Operationen holdes i live, til den melder færdig.
        let alive = Rc::new(RefCell::new(Some(operation.clone())));
        let failure = Rc::new(RefCell::new(None::<String>));
        let failed = failure.clone();
        operation.connect_failed(move |_, error| {
            *failed.borrow_mut() = Some(error.to_string());
        });
        let finished = done.clone();
        operation.connect_finished(move |_| {
            let result = failure.borrow_mut().take().map_or(Ok(()), Err);
            let _ = finished.send(result);
            alive.borrow_mut().take();
        });
        let parent = webview
            .toplevel()
            .and_then(|w| w.downcast::<gtk::Window>().ok());
        if operation.run_dialog(parent.as_ref()) == PrintOperationResponse::Cancel {
            let _ = done.send(Ok(()));
        }
    }
}

/// Åbner en netop gemt PDF i systemets standardprogram. Kun eksisterende .pdf-filer.
#[tauri::command]
pub fn open_pdf(path: String) -> Result<(), String> {
    let file = Path::new(&path);
    let is_pdf = file
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("pdf"));
    if !file.is_absolute() || !is_pdf || !file.is_file() {
        return Err("not a PDF file".into());
    }
    let program = if cfg!(target_os = "windows") {
        "explorer"
    } else if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    let mut child = Command::new(program)
        .arg(file)
        .spawn()
        .map_err(|e| e.to_string())?;
    // Vent i baggrunden, så der ikke efterlades en zombie-proces.
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}
