use crate::{
    engine,
    store::{self, Database, Result},
};
use serde_json::{json, Value};
use std::{collections::HashMap, time::Duration};
use tao::{
    dpi::{LogicalSize, PhysicalSize},
    event::{Event as TaoEvent, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy},
    platform::windows::{IconExtWindows, WindowBuilderExtWindows, WindowExtWindows},
    window::{Fullscreen, Icon, Window, WindowBuilder},
};
use wry::{
    dpi::{LogicalPosition, LogicalSize as ViewSize},
    Rect, WebContext, WebView, WebViewBuilder, WebViewBuilderExtWindows, WebViewExtWindows,
};

pub enum Event {
    Command(Value),
    Notify(Value),
    Checked(crate::update::CheckResult),
    Capture,
    Exit(i32),
}
pub type Proxy = EventLoopProxy<Event>;
pub fn emit(p: &Proxy, value: Value) {
    let _ = p.send_event(Event::Notify(value));
}
fn send(shell: &WebView, data: &Value) {
    let _ = shell.evaluate_script(&format!("window.aceReceive({data})"));
}
fn window_icons(window: &Window, scale: f64) {
    // tauri_winres::set_icon embeds the multi-resolution ICO as resource 32512.
    let load = |base: f64| {
        let px = (base * scale).round() as u32;
        Icon::from_resource(32512, Some(PhysicalSize::new(px, px)))
    };
    if let Ok(icon) = load(16.) {
        window.set_window_icon(Some(icon));
    }
    if let Ok(icon) = load(32.) {
        window.set_taskbar_icon(Some(icon));
    }
}
fn html() -> String {
    use base64::Engine;
    include_str!("../ui/index.html")
        .replace("/*SHORTCUTS*/", include_str!("../ui/shortcuts.js"))
        .replace("/*STYLE*/", include_str!("../ui/style.css"))
        .replace("/*MODEL*/", include_str!("../ui/model.js"))
        .replace("/*SEARCH*/", include_str!("../ui/search.js"))
        .replace("/*FEATURES*/", include_str!("../ui/features.js"))
        .replace("/*WORKSPACE*/", include_str!("../ui/workspace.js"))
        .replace("/*DESIGN*/", include_str!("../ui/design.css"))
        .replace("/*UPDATES*/", include_str!("../ui/updates.js"))
        .replace("/*APP*/", include_str!("../ui/app.js"))
        .replace("<!--MARK-->", include_str!("../assets/mark.svg"))
        .replace("{{VERSION}}", env!("CARGO_PKG_VERSION"))
        .replace(
            "{{ALPES}}",
            &base64::engine::general_purpose::STANDARD.encode(include_bytes!(
                "../../../ace-website/app/public/images/alpes.webp"
            )),
        )
        .replace(
            "{{NUIT}}",
            &base64::engine::general_purpose::STANDARD.encode(include_bytes!(
                "../../../ace-website/app/public/images/alpes-night.webp"
            )),
        )
}

struct Browser {
    session: crate::profiles::Session,
    manager: Option<WebView>,
    extensions: bool,
    views: HashMap<u64, WebView>,
    shell: WebView,
    window: Window,
    db: Database,
    proxy: Proxy,
    initial: Value,
    policy: crate::desktop::Policy,
    updater: crate::update::Updater,
}
impl Browser {
    fn finish_update(&mut self, restart: bool) -> bool {
        if !self.updater.can_install(restart) {
            return false;
        }
        // Automatic installs wait outside ACE for the last window to exit.
        // An explicit restart, however, must not leave the user waiting.
        if restart {
            let problem = match crate::profiles::busy_profile() {
                Ok(None) => None,
                Ok(Some(name)) => Some(format!(
                    "Le profil « {name} » est ouvert. Ferme sa fenêtre avant de mettre à jour."
                )),
                Err(e) => Some(format!("Impossible de vérifier les profils ACE. {e}")),
            };
            if let Some(message) = problem {
                send(&self.shell, &json!({"event":"error","message":message}));
                return false;
            }
        }
        if let Err(err) = self.updater.launch(restart) {
            send(
                &self.shell,
                &json!({"event":"update","status":"error","journal":crate::update::snapshot()}),
            );
            crate::update::notify_failure("Préparation", err.as_ref());
            return false;
        }
        true
    }
    fn command(&mut self, msg: Value) -> Result<()> {
        let id = msg["id"].as_u64().unwrap_or_default();
        let url = msg["url"].as_str().unwrap_or_default();
        match msg["action"].as_str().unwrap_or_default() {
            "ready" => send(&self.shell, &self.initial),
            "minimize" => self.window.set_minimized(true),
            "maximize" if self.window.fullscreen().is_none() => {
                self.window.set_maximized(!self.window.is_maximized());
            }
            "show-executable" => {
                let explorer = std::path::PathBuf::from(
                    std::env::var_os("SystemRoot").ok_or("Windows absent")?,
                )
                .join("explorer.exe");
                std::process::Command::new(explorer)
                    .arg("/select,")
                    .arg(std::env::current_exe()?)
                    .spawn()?;
            }
            "wallpaper" => {
                use base64::Engine;
                use std::io::Write;
                let image = msg["image"]
                    .as_str()
                    .and_then(|s| s.strip_prefix("data:image/jpeg;base64,"))
                    .filter(|s| s.len() <= 4_000_000)
                    .ok_or("Image invalide")?;
                let data = base64::engine::general_purpose::STANDARD.decode(image)?;
                if !data.starts_with(&[0xff, 0xd8, 0xff]) {
                    return Err("Image invalide".into());
                }
                let dir = store::root()?;
                let mut file = tempfile::NamedTempFile::new_in(&dir)?;
                file.write_all(&data)?;
                file.persist(dir.join("wallpaper.jpg"))?;
            }
            "launch-profile" => {
                crate::profiles::launch(msg["key"].as_str().ok_or("Profil inconnu")?)?
            }
            "site-icon" => {
                if let Some(view) = self.views.get(&id) {
                    // Quality enhancement is optional on older WebView2 runtimes.
                    let _ = engine::site_icon(view, id, url, self.proxy.clone());
                }
            }
            "picture" => {
                if let Some(view) = self.views.get(&id) {
                    let p = self.proxy.clone();
                    view.evaluate_script_with_callback(r#"(()=>{
                        if(document.pictureInPictureElement){document.exitPictureInPicture().catch(()=>{});return true;}
                        const v=[...document.querySelectorAll("video")].find(v=>!v.paused&&v.readyState>0&&!v.disablePictureInPicture);
                        if(!v||!document.pictureInPictureEnabled)return false;
                        v.requestPictureInPicture().catch(()=>{
                            const b=document.createElement("button");
                            b.textContent="Ouvrir en vidéo flottante";
                            b.style.cssText="position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#222;color:white;border-radius:16px;padding:12px;cursor:pointer";
                            b.onclick=()=>{v.requestPictureInPicture().catch(()=>{});b.remove()};
                            document.body.appendChild(b);setTimeout(()=>b.remove(),7000);
                        });
                        return true;
                    })()"#,move|raw|emit(&p,json!({"event":"picture","ok":raw=="true"})))?;
                }
            }
            "permission" => {
                if let Some(view) = self.views.get(&id) {
                    crate::integrations::permission(view, &msg, self.proxy.clone())?;
                }
            }
            "extensions" | "add-extension" | "remove-extension" if self.extensions => {
                crate::integrations::extensions(
                    self.manager.as_ref().ok_or("WebView2 indisponible")?,
                    &msg,
                    self.proxy.clone(),
                )?;
            }
            "update-mode" => {
                let enabled = msg["enable"] == true;
                self.updater.set_automatic(enabled);
                if !enabled {
                    send(&self.shell, &json!({"event":"update","status":"idle"}));
                }
            }
            "update-check" if self.initial["updates"] == true => {
                if self.updater.start(&self.proxy, msg["manual"] == true) {
                    send(&self.shell, &json!({"event":"update","status":"checking"}));
                }
            }
            "update-restart" => {
                if self.finish_update(true) {
                    let _ = self.proxy.send_event(Event::Exit(0));
                }
            }
            "suggest" | "search" => {
                crate::search::start(self.proxy.clone(), &msg, msg["action"] == "suggest")
            }
            "save" => self.db.save(&msg["state"])?,
            "sync" | "sync-choose" | "sync-off" => {
                if crate::sharing::command(&msg, self.proxy.clone()).is_err() {
                    send(
                        &self.shell,
                        &json!({"event":"sync-error","generation":msg["generation"]}),
                    );
                }
            }
            "assistant" => {
                if let Some(view) = self.views.get(&id) {
                    crate::assistant::run(view, self.proxy.clone(), &msg)?;
                }
            }
            "policy" => {
                self.policy.block.set(msg["block"] != false);
                self.policy.passwords = msg["passwords"] == true;
                for view in self.views.values() {
                    let _ = crate::desktop::preferences(view, &self.policy);
                }
            }
            "mica" => {
                let ok =
                    crate::desktop::mica(&self.window, msg["enabled"] == true, msg["dark"] == true);
                send(&self.shell, &json!({"event":"mica","available":ok}));
            }
            "memory" => crate::desktop::memory(&self.shell, &self.views, self.proxy.clone())?,
            "sleep" => {
                if let Some(view) = self.views.get(&id) {
                    crate::engine::sleep(view, id, self.proxy.clone())?;
                }
            }
            "thumbnail" => {
                if let Some(view) = self.views.get(&id) {
                    let _ = crate::desktop::thumbnail(view, id, self.proxy.clone());
                }
            }
            "clear-passwords" => crate::desktop::clear_passwords(
                self.manager.as_ref().unwrap_or(&self.shell),
                self.proxy.clone(),
            )?,
            "open-pdf" => {
                if let Some(path) = rfd::FileDialog::new()
                    .add_filter("PDF", &["pdf"])
                    .pick_file()
                {
                    if !path
                        .extension()
                        .is_some_and(|e| e.eq_ignore_ascii_case("pdf"))
                    {
                        return Err("Sélectionne un fichier PDF".into());
                    }
                    let src =
                        url::Url::from_file_path(&path).map_err(|_| "Chemin PDF incorrect")?;
                    let view = engine::create(
                        &self.window,
                        &self.shell,
                        id,
                        src.as_str(),
                        self.proxy.clone(),
                        engine::Options {
                            private: true,
                            diagnostic: false,
                            policy: &self.policy,
                            pdf: true,
                        },
                    )?;
                    self.views.insert(id, view);
                    send(
                        &self.shell,
                        &json!({"event":"pdf","id":id,"name":path.file_name().unwrap_or_default().to_string_lossy()}),
                    );
                }
            }
            "open" => {
                if !engine::allowed(url) {
                    return Err("Adresse non prise en charge".into());
                }
                if let Some(view) = self.views.get(&id) {
                    view.load_url(url)?;
                } else {
                    let view = engine::create(
                        &self.window,
                        &self.shell,
                        id,
                        url,
                        self.proxy.clone(),
                        engine::Options {
                            private: msg["private"] == true,
                            diagnostic: self.initial["view"] == "diagnostic"
                                && self.initial["capture"] == true,
                            policy: &self.policy,
                            pdf: false,
                        },
                    )?;
                    self.views.insert(id, view);
                }
            }
            "drop" => {
                self.views.remove(&id);
            }
            "layout" => {
                for (&key, view) in &self.views {
                    let rect = msg["panes"]
                        .as_array()
                        .and_then(|panes| panes.iter().find(|r| r["id"] == key));
                    if let Some(r) = rect {
                        let n = |s: &str| r[s].as_f64().unwrap_or_default().round();
                        let bounds = if r["fullscreen"] == true {
                            // Avoid rounding the monitor size twice at fractional Windows DPI.
                            Rect {
                                position: LogicalPosition::new(0., 0.).into(),
                                size: self.window.inner_size().into(),
                            }
                        } else {
                            Rect {
                                position: LogicalPosition::new(n("x"), n("y")).into(),
                                size: ViewSize::new(n("w").max(1.), n("h").max(1.)).into(),
                            }
                        };
                        view.set_bounds(bounds)?;
                        view.set_visible(true)?;
                    } else {
                        view.set_visible(false)?;
                    }
                }
            }
            "title" => self
                .window
                .set_title(msg["title"].as_str().unwrap_or("ACE")),
            "fullscreen" => {
                let enabled = msg["enabled"] == true;
                if self.window.fullscreen().is_some() != enabled {
                    self.window
                        .set_fullscreen(enabled.then_some(Fullscreen::Borderless(None)));
                }
            }
            "shell" => self.shell.focus()?,
            "quit" => {
                let _ = self.proxy.send_event(Event::Exit(0));
            }
            action => {
                if let Some(v) = self.views.get(&id) {
                    engine::control(v, action, msg["scale"].as_f64().unwrap_or(1.))?;
                }
            }
        }
        Ok(())
    }
}

pub fn run(url: Option<String>, view: Option<String>, screenshot: Option<String>) -> Result<()> {
    let session = crate::profiles::Session::open()?;
    let db = Database::open()?;
    let state = db.load()?;
    let extensions = state["extensions"] == true;
    let automatic = state["auto_updates"] != false;
    use base64::Engine;
    let path = store::root()?.join("wallpaper.jpg");
    let wallpaper = if path.metadata().is_ok_and(|m| m.len() <= 3_000_000) {
        std::fs::read(path).ok().map(|data| {
            format!(
                "data:image/jpeg;base64,{}",
                base64::engine::general_purpose::STANDARD.encode(data)
            )
        })
    } else {
        None
    };
    let initial = json!({
        "event": "init",
        "wallpaper": wallpaper,
        "state": state,
        "url": url,
        "view": view,
        "capture": screenshot.is_some(),
        "braveApi": crate::search::configured(),
        "updates": screenshot.is_none() && crate::update::available() && crate::profiles::current().is_empty(),
        "installMode": crate::update::install_mode(),
        "updateJournal": if screenshot.is_some() { json!([]) } else { crate::update::snapshot() },
        "profiles": crate::profiles::info()?,
        "extensions": extensions,
        "first": state.is_null() && url.is_none() && view.is_none() && screenshot.is_none(),
        "interrupted": session.interrupted,
    });
    let events = EventLoopBuilder::<Event>::with_user_event().build();
    let proxy = events.create_proxy();
    let icon = image::load_from_memory(include_bytes!("../assets/icon.png"))?.into_rgba8();
    let window = WindowBuilder::new()
        .with_decorations(false)
        .with_undecorated_shadow(true)
        .with_title("ACE")
        .with_inner_size(LogicalSize::new(1280., 820.))
        .with_min_inner_size(LogicalSize::new(760., 540.))
        .with_focused(screenshot.is_none())
        .with_window_icon(Some(Icon::from_rgba(
            icon.to_vec(),
            icon.width(),
            icon.height(),
        )?))
        .build(&events)?;
    window_icons(&window, window.scale_factor());
    let p = proxy.clone();
    let mut context = WebContext::new(Some(store::root()?.join("WebView2")));
    let bootstrap = std::cell::Cell::new(true);
    let builder = WebViewBuilder::new_with_web_context(&mut context);
    // Extension code belongs to the browsing profile, never the privileged interface.
    let builder = if extensions {
        builder
            .with_browser_extensions_enabled(true)
            .with_profile_name("ACEInterface")
    } else {
        builder
    };
    let shell = builder
        .with_background_color(if state["theme"] == "light" {
            (225, 226, 231, 255)
        } else {
            (18, 19, 24, 255)
        })
        .with_browser_accelerator_keys(false)
        .with_hotkeys_zoom(false)
        .with_navigation_handler(move |url| {
            (url == "about:blank" || url.starts_with("data:text/html")) && bootstrap.replace(false)
        })
        .with_new_window_req_handler(|_, _| wry::NewWindowResponse::Deny)
        .with_ipc_handler(move |req| {
            if let Ok(v) = serde_json::from_str(req.body()) {
                let _ = p.send_event(Event::Command(v));
            }
        })
        .with_html(html())
        .build(&window)?;
    let manager = if extensions {
        Some(
            WebViewBuilder::new()
                .with_environment(shell.environment())
                .with_visible(false)
                .with_focused(false)
                .with_url("about:blank")
                .build_as_child(&window)?,
        )
    } else {
        None
    };
    let mut browser = Browser {
        session,
        manager,
        extensions,
        views: HashMap::new(),
        shell,
        window,
        db,
        proxy: proxy.clone(),
        policy: crate::desktop::Policy {
            block: std::rc::Rc::new(std::cell::Cell::new(state["block_ads"] != false)),
            passwords: state["passwords"] == true,
        },
        initial,
        updater: crate::update::Updater::new(automatic),
    };
    if screenshot.is_some() {
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(2800));
            let _ = proxy.send_event(Event::Capture);
            std::thread::sleep(Duration::from_secs(15));
            let _ = proxy.send_event(Event::Exit(1));
        });
    }
    events.run(move |event, _, flow| {
        *flow = ControlFlow::Wait;
        match event {
            TaoEvent::UserEvent(Event::Command(msg)) => {
                let id = msg["id"].clone();
                if let Err(err) = browser.command(msg) {
                    send(
                        &browser.shell,
                        &json!({"event":"error","message":err.to_string(),"id":id}),
                    );
                }
            }
            TaoEvent::UserEvent(Event::Checked(result)) => {
                send(&browser.shell, &browser.updater.checked(result));
            }
            TaoEvent::UserEvent(Event::Notify(value)) => {
                if !browser.updater.discarding() || value["event"] != "update" {
                    send(&browser.shell, &value);
                }
            }
            TaoEvent::UserEvent(Event::Capture) => {
                if let Some(path) = screenshot.as_deref() {
                    let view = browser.views.values().next().unwrap_or(&browser.shell);
                    if engine::screenshot(view, path, browser.proxy.clone()).is_err() {
                        *flow = ControlFlow::ExitWithCode(1);
                    }
                }
            }
            TaoEvent::UserEvent(Event::Exit(code)) => {
                if code == 0 {
                    browser.session.finish();
                    browser.finish_update(false);
                }
                *flow = ControlFlow::ExitWithCode(code);
            }
            TaoEvent::WindowEvent {
                event: WindowEvent::ScaleFactorChanged { scale_factor, .. },
                ..
            } => window_icons(&browser.window, scale_factor),
            TaoEvent::WindowEvent {
                event: WindowEvent::Resized(_),
                ..
            } => {
                send(
                    &browser.shell,
                    &json!({"event":"window-state","maximized":browser.window.is_maximized()}),
                );
            }
            TaoEvent::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                browser.session.finish();
                browser.finish_update(false);
                *flow = ControlFlow::Exit;
            }
            _ => {}
        }
    })
}
