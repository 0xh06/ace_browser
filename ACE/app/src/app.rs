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
mod windows;
use std::sync::{
    atomic::{AtomicU64, Ordering},
    Arc,
};
type Bus = EventLoopProxy<(u64, Event)>;
#[derive(Clone)]
pub struct Proxy {
    bus: Bus,
    owner: Arc<AtomicU64>,
}
impl Proxy {
    fn new(bus: Bus, id: u64) -> Self {
        Self {
            bus,
            owner: Arc::new(AtomicU64::new(id)),
        }
    }
    pub(crate) fn send_event(&self, event: Event) -> bool {
        self.bus
            .send_event((self.owner.load(Ordering::Relaxed), event))
            .is_ok()
    }
}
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
fn html() -> &'static str {
    include_str!(concat!(env!("OUT_DIR"), "/shell.html"))
}

struct Browser {
    routes: HashMap<u64, Arc<AtomicU64>>,
    ready: bool,
    manager: Option<WebView>,
    extensions: bool,
    views: HashMap<u64, WebView>,
    shell: WebView,
    window: Window,
    proxy: Proxy,
    initial: Value,
    policy: crate::desktop::Policy,
}
impl Drop for Browser {
    fn drop(&mut self) {
        for id in self.views.keys() {
            self.policy.transfers.forget(*id);
        }
    }
}
impl Browser {
    fn command(&mut self, msg: Value) -> Result<()> {
        let id = msg["id"].as_u64().unwrap_or_default();
        let url = msg["url"].as_str().unwrap_or_default();
        match msg["action"].as_str().unwrap_or_default() {
            "ready" => send(&self.shell, &self.initial),
            "optional" => {
                let script = match msg["name"].as_str() {
                    Some("editor") => include_str!("../ui/editor.js"),
                    Some("cloud") => include_str!("../ui/cloud-panel.js"),
                    _ => return Ok(()),
                };
                self.shell.evaluate_script(script)?;
            }
            "minimize" => self.window.set_minimized(true),
            "maximize" if self.window.fullscreen().is_none() => {
                self.window.set_maximized(!self.window.is_maximized());
            }
            "default-browser" => {
                let path = std::path::PathBuf::from(
                    std::env::var_os("SystemRoot").ok_or("Windows absent")?,
                )
                .join("explorer.exe");
                std::process::Command::new(path)
                    .arg("ms-settings:defaultapps?registeredAppUser=ACE")
                    .spawn()?;
            }
            "isolated" => crate::profiles::isolated(msg["kind"].as_str().unwrap_or_default())?,
            "board-release" => {
                if let Ok(path) = crate::services::board_file(&msg) {
                    std::fs::remove_file(path)?;
                }
            }
            "board-pdf" => crate::services::attach_pdf(self.proxy.clone())?,
            "power" => send(
                &self.shell,
                &json!({"event":"power","battery":crate::services::power()}),
            ),
            "cookies" | "temporary" if self.routes.contains_key(&id) => {
                if let Some(view) = self.views.get(&id) {
                    if msg["action"] == "cookies" {
                        crate::services::cookies(view, &msg, self.proxy.clone())?
                    } else {
                        crate::services::temporary(view, &msg)?;
                        send(&self.shell, &json!({"event":"armed"}))
                    }
                }
            }
            "backup" | "recover" => crate::services::backup(&msg, self.proxy.clone())?,
            "empty-cache" => crate::services::cleanup(
                self.manager.as_ref().unwrap_or(&self.shell),
                self.proxy.clone(),
                false,
            )?,
            "chat" | "document" => crate::assistant::desk(&msg, self.proxy.clone())?,
            "gaming" => send(
                &self.shell,
                &json!({"event":"gaming","on":crate::hub::gaming()}),
            ),
            "filter-update" | "filter-strong" | "filter-clear" | "filter-info" | "weather" => {
                crate::hub::network(msg, self.proxy.clone())
            }
            "device-list" | "device-read" | "device-publish" | "device-delete" | "flow-send"
            | "flow-list" | "flow-delete" => crate::sharing::flow(msg, self.proxy.clone()),
            "vault-add" | "vault-list" | "vault-remove" => {
                let request = msg["request"].clone();
                if crate::hub::vault(
                    ::windows::Win32::Foundation::HWND(self.window.hwnd() as _),
                    msg,
                    self.proxy.clone(),
                )
                .is_err()
                {
                    send(
                        &self.shell,
                        &json!({"event":"vault","request":request,"items":null}),
                    );
                }
            }
            "highlight" | "highlights" if self.routes.contains_key(&id) => {
                if let Some(view) = self.views.get(&id) {
                    let p = self.proxy.clone();
                    let args = json!({"url":url,"capture":msg["action"]=="highlight","quotes":msg["quotes"]});
                    let script = format!(
                        "({})({args})",
                        include_str!("../ui/highlights.js")
                            .trim()
                            .trim_end_matches(';')
                    );
                    view.evaluate_script_with_callback(&script,move|raw|{
                        if args["capture"]==true {
                            let quote:Value=serde_json::from_str(&raw).unwrap_or_default();
                            emit(&p,json!({"event":"highlight","id":id,"url":args["url"],"quote":quote}));
                        }
                    })?;
                }
            }
            "link-policy" => {
                if let Some(view) = self.views.get(&id) {
                    let script = include_str!("../ui/link-policy.js")
                        .replace("/*CLEAN*/", include_str!("../ui/clean.js"))
                        .replace(
                            "ACE_POLICY_ENABLED",
                            if msg["enabled"] == true {
                                "true"
                            } else {
                                "false"
                            },
                        );
                    view.evaluate_script(&script)?;
                }
            }
            "one-text" => crate::assistant::compose(self.proxy.clone(), &msg),
            "one-export" => {
                if let Some(text) = msg["text"].as_str().filter(|x| x.len() <= 128000) {
                    if let Some(path) = rfd::FileDialog::new()
                        .add_filter("Markdown", &["md"])
                        .set_file_name("ACE.md")
                        .save_file()
                    {
                        if path
                            .extension()
                            .is_some_and(|e| e.eq_ignore_ascii_case("md"))
                        {
                            std::fs::write(path, text)?;
                        }
                    }
                }
            }
            "reader" | "archive" | "one-watch" => {
                let event = if msg["action"] == "one-watch" {
                    if !self.routes.contains_key(&id) {
                        return Ok(());
                    }
                    "one-watch"
                } else if msg["action"] == "archive" {
                    "archive"
                } else {
                    "reader"
                };
                if let Some(view) = self.views.get(&id) {
                    let p = self.proxy.clone();
                    let expected = url.to_owned();
                    view.evaluate_script_with_callback(include_str!("../ui/reader.js"),move|result|{
                        let data:Value=serde_json::from_str(&result).unwrap_or_default();
                        if data["url"]==expected {emit(&p,json!({"event":event,"id":id,"url":expected,"text":data["text"]}));}
                    })?;
                }
            }
            "capture-page" => {
                if let Some(view) = self.views.get(&id) {
                    if let Some(path) = rfd::FileDialog::new()
                        .add_filter("PNG", &["png"])
                        .set_file_name("Capture ACE.png")
                        .save_file()
                    {
                        if !path
                            .extension()
                            .is_some_and(|s| s.eq_ignore_ascii_case("png"))
                        {
                            return Err("Choisis un fichier .png".into());
                        }
                        engine::capture(view, &path, self.proxy.clone())?;
                    }
                }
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
            "relay" => crate::relay::relay(msg, self.proxy.clone()),
            "vision" => crate::assistant::vision(&msg, self.proxy.clone())?,
            "sound-mix" => {
                if let Some(view) = self.views.get(&id) {
                    let volume = msg["volume"].as_u64().unwrap_or(100).min(100);
                    let bass = msg["bass"].as_i64().unwrap_or(0).clamp(-10, 10);
                    let high = msg["high"].as_i64().unwrap_or(0).clamp(-10, 10);
                    let script = include_str!("../ui/sound.js")
                        .replace("VOLUME_ARG", &volume.to_string())
                        .replace("BASS_ARG", &bass.to_string())
                        .replace("HIGH_ARG", &high.to_string());
                    let p = self.proxy.clone();
                    view.evaluate_script_with_callback(&script, move |raw| {
                        emit(&p, json!({"event":"sound","ok":raw=="true"}))
                    })?;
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
            "suggest" | "search" => {
                crate::search::start(self.proxy.clone(), &msg, msg["action"] == "suggest")
            }
            "sync" | "sync-choose" | "sync-off" | "account-create" | "account-link" => {
                if crate::sharing::command(&msg, self.proxy.clone()).is_err() {
                    send(
                        &self.shell,
                        &json!({"event":"sync-error","generation":msg["generation"]}),
                    );
                }
            }
            "assistant" => crate::assistant::run(
                &self.views,
                |key| self.routes.contains_key(&key),
                self.proxy.clone(),
                &msg,
            )?,
            "model-install" => crate::assistant::install(self.proxy.clone(), &msg),
            "apply-translation" | "restore-page" => {
                if let Some(view) = self.views.get(&id) {
                    crate::assistant::apply(view, self.proxy.clone(), &msg)?;
                }
            }
            "policy" => {
                self.policy.block.set(msg["block"] != false);
                self.policy.transfers.1.set(msg["organize"] == true);
                self.policy.passwords = msg["passwords"] == true;
                self.policy.autofill = msg["autofill"] != false;
                for view in self.views.values() {
                    let _ = crate::desktop::preferences(view, &self.policy);
                }
            }
            "mica" => {
                let ok =
                    crate::desktop::mica(&self.window, msg["enabled"] == true, msg["dark"] == true);
                send(&self.shell, &json!({"event":"mica","available":ok}));
            }
            "transfer" if self.views.contains_key(&id) => {
                self.policy.transfers.control(id, &msg)?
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
            "open-pdf" | "board-open" => {
                let file = if msg["action"] == "board-open" {
                    Some(crate::services::board_file(&msg)?)
                } else {
                    rfd::FileDialog::new()
                        .add_filter("PDF", &["pdf"])
                        .pick_file()
                };
                if let Some(path) = file {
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
                    let tab = Proxy::new(
                        self.proxy.bus.clone(),
                        self.proxy.owner.load(Ordering::Relaxed),
                    );
                    let view = engine::create(
                        &self.window,
                        &self.shell,
                        id,
                        url,
                        tab.clone(),
                        engine::Options {
                            private: msg["private"] == true,
                            diagnostic: cfg!(test)
                                || self.initial["view"] == "diagnostic"
                                    && self.initial["capture"] == true,
                            policy: &self.policy,
                            pdf: false,
                        },
                    )?;
                    if msg["private"] != true {
                        self.routes.insert(id, tab.owner);
                    }
                    self.views.insert(id, view);
                }
            }
            "detach" => {
                if let Some(view) = self.views.get(&id) {
                    view.set_visible(false)?;
                    let _ = engine::control(view, "mute", 1.);
                    let _ = view.evaluate_script(
                        "document.querySelectorAll('video,audio').forEach(el=>el.pause())",
                    );
                }
            }
            "drop" => {
                self.policy.transfers.forget(id);
                self.routes.remove(&id);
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
            action => {
                if let Some(v) = self.views.get(&id) {
                    engine::control(v, action, msg["scale"].as_f64().unwrap_or(1.))?;
                }
            }
        }
        Ok(())
    }
}

impl Browser {
    fn create(
        events: &tao::event_loop::EventLoopWindowTarget<(u64, Event)>,
        context: &mut WebContext,
        proxy: Proxy,
        initial: Value,
        policy: crate::desktop::Policy,
    ) -> Result<Self> {
        let state = &initial["state"];
        let extensions = initial["extensions"] == true;
        let icon = Icon::from_resource(32512, Some(PhysicalSize::new(32, 32))).ok();
        let mut builder = WindowBuilder::new()
            .with_visible(!cfg!(test))
            .with_decorations(false)
            .with_undecorated_shadow(true)
            .with_title("ACE")
            .with_inner_size(LogicalSize::new(1280., 820.))
            .with_min_inner_size(LogicalSize::new(760., 540.))
            .with_focused(initial["capture"] != true)
            .with_window_icon(icon);
        if initial["capture"] != true {
            if let Ok([x, y, w, h]) = serde_json::from_value::<[i32; 4]>(state["bounds"].clone()) {
                if (400..=16384).contains(&w) && (300..=16384).contains(&h) {
                    builder = builder
                        .with_position(tao::dpi::PhysicalPosition::new(x, y))
                        .with_inner_size(PhysicalSize::new(w as u32, h as u32));
                }
            }
        }
        let window = builder.build(events)?;
        window_icons(&window, window.scale_factor());
        let p = proxy.clone();
        let bootstrap = std::cell::Cell::new(true);
        let builder = WebViewBuilder::new_with_web_context(context);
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
                (url == "about:blank" || url.starts_with("data:text/html"))
                    && bootstrap.replace(false)
            })
            .with_new_window_req_handler(|_, _| wry::NewWindowResponse::Deny)
            .with_ipc_handler(move |req| {
                if let Ok(v) = serde_json::from_str(req.body()) {
                    let _ = p.send_event(Event::Command(v));
                }
            })
            .with_custom_protocol("acewall".into(), |_, request| {
                let bytes: &'static [u8] = match request.uri().path() {
                    "/alpes.webp" => {
                        include_bytes!("../../../ace-website/app/public/images/alpes.webp")
                    }
                    "/alpes-night.webp" => {
                        include_bytes!("../../../ace-website/app/public/images/alpes-night.webp")
                    }
                    _ => {
                        return wry::http::Response::builder()
                            .status(404)
                            .body(std::borrow::Cow::Borrowed(&[][..]))
                            .unwrap()
                    }
                };
                wry::http::Response::builder()
                    .header("Content-Type", "image/webp")
                    .body(std::borrow::Cow::Borrowed(bytes))
                    .unwrap()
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

        Ok(Self {
            routes: HashMap::new(),
            ready: false,
            manager,
            extensions,
            views: HashMap::new(),
            shell,
            window,
            proxy,
            policy,
            initial,
        })
    }
}

pub fn run(url: Option<String>, view: Option<String>, screenshot: Option<String>) -> Result<()> {
    let session = crate::profiles::Session::open()?;
    crate::hub::load_filters();
    let db = Database::open()?;
    let state = db.load()?;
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
        "url": url,
        "view": view,
        "capture": screenshot.is_some(),
        "braveApi": crate::search::configured(),
        "updates": screenshot.is_none() && crate::update::available() && crate::profiles::current().is_empty(),
        "installMode": crate::update::install_mode(),
        "webviewVersion": wry::webview_version().ok(),
        "executable": if screenshot.is_none() { std::env::current_exe().ok() } else { None },
        "updateJournal": if screenshot.is_some() { json!([]) } else { crate::update::snapshot() },
        "profiles": crate::profiles::info()?,
        "first": state.is_null() && url.is_none() && view.is_none() && screenshot.is_none(),
        "interrupted": session.interrupted,
    });
    let events = EventLoopBuilder::<(u64, Event)>::with_user_event().build();

    let mut windows = windows::Desktop::new(
        session,
        db,
        state,
        initial,
        events.create_proxy(),
        automatic,
    )?;
    windows.open_initial(&events)?;
    let proxy = Proxy::new(events.create_proxy(), 1);
    if screenshot.is_none()
        && crate::profiles::current().is_empty()
        && std::env::var_os("ACE_PROFILE").is_none()
    {
        crate::services::mini_shortcut(proxy.clone());
    }
    if screenshot.is_some() {
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(2800));
            let _ = proxy.send_event(Event::Capture);
            std::thread::sleep(Duration::from_secs(15));
            let _ = proxy.send_event(Event::Exit(1));
        });
    }

    let inbox = store::root()?.join("web-links");
    let mut monitor_check = std::time::Instant::now();
    events.run(move |event, target, flow| {
        if monitor_check.elapsed() >= Duration::from_secs(3) {
            windows.check_monitors();
            if let Some(b) = windows
                .open
                .values()
                .find(|b| !windows.locked && b.ready && b.initial["capture"] != true)
            {
                for url in crate::links::pending(&inbox) {
                    b.window.set_minimized(false);
                    b.window.set_focus();
                    send(&b.shell, &json!({"event":"external-link","url":url}));
                }
            }
            monitor_check = std::time::Instant::now();
        }
        *flow = ControlFlow::WaitUntil(monitor_check + Duration::from_secs(3));
        match event {
            TaoEvent::UserEvent((id, event)) => {
                if let Err(e) = windows.handle(id, event, target, flow, screenshot.as_deref()) {
                    windows.error(id, &e.to_string());
                }
            }
            TaoEvent::WindowEvent {
                window_id, event, ..
            } => {
                if let Some((&id, b)) = windows
                    .open
                    .iter()
                    .find(|(_, b)| b.window.id() == window_id)
                {
                    match event {
                        WindowEvent::ScaleFactorChanged { scale_factor, .. } => {
                            window_icons(&b.window, scale_factor)
                        }
                        WindowEvent::Resized(_) => send(
                            &b.shell,
                            &json!({"event":"window-state","maximized":b.window.is_maximized()}),
                        ),
                        WindowEvent::CloseRequested => windows.close(id, false, flow),
                        _ => {}
                    }
                }
            }
            _ => {}
        }
    })
}
