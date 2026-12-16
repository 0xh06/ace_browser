// ace — a rebuilt browser: window, tabs, pages, history and bookmarks.
mod app;
mod mechanics;
mod page;
mod self_test;
mod store;

use app::App;
use eframe::egui;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut screenshot: Option<String> = None;
    let mut initial: Option<String> = None;
    let mut fetch_mode: Option<String> = None;
    let mut self_test: Option<String> = None;
    let mut view: Option<String> = None;
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--screenshot" if i + 1 < args.len() => {
                screenshot = Some(args[i + 1].clone());
                i += 2;
            }
            "--url" if i + 1 < args.len() => {
                initial = Some(args[i + 1].clone());
                i += 2;
            }
            "--view" if i + 1 < args.len() => {
                view = Some(args[i + 1].clone());
                i += 2;
            }
            "--fetch" if i + 1 < args.len() => {
                fetch_mode = Some(args[i + 1].clone());
                i += 2;
            }
            "--self-test" => {
                self_test = Some(
                    if i + 1 < args.len() && !args[i + 1].starts_with("--") {
                        args[i + 1].clone()
                    } else {
                        "self-test.json".to_string()
                    },
                );
                i += if i + 1 < args.len() && !args[i + 1].starts_with("--") {
                    2
                } else {
                    1
                };
            }
            "--help" | "-h" => {
                println!("ace — a rebuilt browser");
                println!();
                println!("Usage: ace [--screenshot <file.png>] [--url <address>]");
                println!();
                println!("  --screenshot <file.png>  Draw the window for a while, save a picture of it and exit.");
                    println!("  --url <address>          Open this page when the window starts (also with --screenshot).");
                println!("  --view <name>            Start on history, bookmarks or settings (also with --screenshot).");
                println!("  --self-test <file.json>  Check the rebuild rules and write a JSON report, then exit.");
                println!();
                return;
            }
            _ => i += 1,
        }
    }

    if let Some(path) = self_test {
        let report = self_test::run();
        let text = serde_json::to_string_pretty(&report).expect("self-test JSON");
        if let Some(dir) = std::path::Path::new(&path).parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        std::fs::write(&path, &text).expect("write self-test report");
        println!("wrote {path}");
        if report["failed"].as_u64().unwrap_or(1) != 0 {
            std::process::exit(1);
        }
        return;
    }

    if let Some(url) = fetch_mode {
        match page::fetch(&url, false) {
            Ok(doc) => {
                println!("Title: {}", doc.title);
                println!("Final URL: {}", doc.final_url);
                println!("Blocks: {}", doc.blocks.len());
                for (n, block) in doc.blocks.iter().take(40).enumerate() {
                    match block {
                        page::Block::Heading { level, spans } => {
                            let text: String = spans.iter().map(|s| s.text.as_str()).collect();
                            println!("H{}: {}", level, text);
                        }
                        page::Block::Para(spans) => {
                            let text: String = spans.iter().map(|s| s.text.as_str()).collect();
                            println!("P: {}", text);
                        }
                        page::Block::ListItem(spans) => {
                            let text: String = spans.iter().map(|s| s.text.as_str()).collect();
                            println!("LI: {}", text);
                        }
                        page::Block::Code(text) => println!("CODE: {}", text),
                        page::Block::Quote(spans) => {
                            let text: String = spans.iter().map(|s| s.text.as_str()).collect();
                            println!("QUOTE: {}", text);
                        }
                        page::Block::Image { alt, src } => {
                            println!("IMG: {} ({})", alt, src.as_deref().unwrap_or(""));
                        }
                        page::Block::Table { rows, .. } => println!("TABLE: {} rows", rows.len()),
                        page::Block::Line => println!("---"),
                    }
                    let _ = n;
                }
                return;
            }
            Err(err) => {
                eprintln!("fetch failed: {err}");
                std::process::exit(1);
            }
        }
    }

    let mut viewport = egui::ViewportBuilder::default()
        .with_inner_size(if screenshot.is_some() {
            [1600.0, 1000.0]
        } else {
            [1280.0, 820.0]
        })
        .with_min_inner_size([760.0, 480.0])
        .with_title("ace");
    if screenshot.is_some() {
        // A picture-taking window: it must not steal focus, and on Windows it
        // stays behind the other windows while still drawing itself.
        viewport = viewport.with_active(false);
        #[cfg(target_os = "windows")]
        {
            viewport = viewport.with_window_level(egui::viewport::WindowLevel::AlwaysOnBottom);
        }
    }

    let options = eframe::NativeOptions {
        viewport,
        #[cfg(target_os = "macos")]
        event_loop_builder: Some(Box::new(|builder| {
            builder.with_activate_ignoring_other_apps(false);
        })),
        ..Default::default()
    };

    let app = App::new(screenshot, initial, view.as_deref());
    if let Err(err) = eframe::run_native("ace", options, Box::new(move |_cc| Ok(Box::new(app)))) {
        eprintln!("window error: {err}");
        std::process::exit(1);
    }
}