#![windows_subsystem = "windows"]

// ACE pour Windows
mod app;
mod assistant;
mod desktop;
mod engine;
mod hub;
mod integrations;
mod links;
mod mechanics;
mod page;
mod profiles;
mod relay;
mod search;
mod self_test;
mod services;
mod sharing;
mod store;
mod update;
mod window_state;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.first().is_some_and(|arg| arg == "--apply-ace-update") {
        if let Err(err) = update::apply() {
            update::notify_failure("Installation", err.as_ref());
            std::process::exit(1);
        }
        return;
    }
    if args.first().is_some_and(|s| s == "--web-link") {
        if let [_, raw] = args.as_slice() {
            if let Some(url) = links::safe(raw) {
                if let Err(err) = links::open(url) {
                    update::notice(&format!("Impossible d’ouvrir le lien. {err}"), true);
                }
            }
        }
        return;
    }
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
                self_test = Some(if i + 1 < args.len() && !args[i + 1].starts_with("--") {
                    args[i + 1].clone()
                } else {
                    "self-test.json".to_string()
                });
                i += if i + 1 < args.len() && !args[i + 1].starts_with("--") {
                    2
                } else {
                    1
                };
            }
            "--help" | "-h" => {
                println!("ACE — navigateur Windows");
                println!();
                println!("Usage: ace [--screenshot <file.png>] [--url <address>]");
                println!();
                println!("  --screenshot <file.png>  Draw the window for a while, save a picture of it and exit.");
                println!("  --url <address>          Open this page when the window starts (also with --screenshot).");
                println!("  --view <name>            Start on history, bookmarks or settings (also with --screenshot).");
                println!(
                    "  --self-test <file.json>  Check ACE and write a JSON report, then exit."
                );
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
        match page::fetch(&url) {
            Ok(doc) => {
                println!("Title: {}", doc.title);
                println!("Final URL: {}", doc.final_url);
                println!("Blocks: {}", doc.blocks.len());
                if let Some(results) = doc.search {
                    for hit in results {
                        println!("{} — {}\n{}", hit.title, hit.url, hit.snippet);
                    }
                }
                if let Some(binary) = doc.binary {
                    println!("{} · {} octets", binary.content_type, binary.len);
                }
                for block in doc.blocks.iter().take(40) {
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
                        page::Block::Image { alt } => println!("IMG: {}", alt),
                        page::Block::Line => println!("---"),
                    }
                }
                return;
            }
            Err(err) => {
                eprintln!("fetch failed: {err}");
                std::process::exit(1);
            }
        }
    }

    if let Err(e) = app::run(initial, view, screenshot) {
        eprintln!("ACE — {e}");
        let message = windows::core::HSTRING::from(format!(
            "Impossible de démarrer ACE. Vérifie WebView2 et le dossier du profil.\n{e}"
        ));
        unsafe {
            windows::Win32::UI::WindowsAndMessaging::MessageBoxW(
                None,
                &message,
                windows::core::w!("ACE"),
                windows::Win32::UI::WindowsAndMessaging::MB_ICONERROR,
            );
        }
        std::process::exit(1);
    }
}
