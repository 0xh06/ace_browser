use crate::{
    engine,
    store::{self, Database, Result},
};
use serde_json::{json, Value};
use std::{collections::HashMap, time::Duration};
use tao::{
    dpi::LogicalSize,
    event::{Event as TaoEvent, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy},
    window::{Fullscreen, Icon, Window, WindowBuilder},
};
use wry::{
    dpi::{LogicalPosition, LogicalSize as ViewSize},
    Rect, WebContext, WebView, WebViewBuilder, WebViewBuilderExtWindows,
};

pub enum Event {
    Command(Value),
    Notify(Value),
    Checked(std::result::Result<Option<crate::update::Ready>, ()>),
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
fn html() -> String {
    use base64::Engine;
    include_str!("../ui/index.html")
        .replace("/*SHORTCUTS*/", include_str!("../ui/shortcuts.js"))
        .replace("/*STYLE*/", include_str!("../ui/style.css"))
        .replace("/*MODEL*/", include_str!("../ui/model.js"))
        .replace("/*SEARCH*/", include_str!("../ui/search.js"))
        .replace("/*FEATURES*/", include_str!("../ui/features.js"))
        .replace("/*DESIGN*/", include_str!("../ui/design.css"))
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
    views: HashMap<u64, WebView>,
    shell: WebView,
    window: Window,
    db: Database,
    proxy: Proxy,
    initial: Value,
    policy: crate::desktop::Policy,
    automatic: bool,
    checking: bool,
    discard_check: bool,
    ready: Option<crate::update::Ready>,
}
impl Browser {
    fn finish_update(&mut self, restart: bool) {
        if (restart || self.automatic)
            && self
                .ready
                .take()
                .is_some_and(|u| u.launch(restart).is_err())
        {
            crate::update::notify_failure();
        }
    }
    fn command(&mut self, msg: Value) -> Result<()> {
        let id = msg["id"].as_u64().unwrap_or_default();
        let url = msg["url"].as_str().unwrap_or_default();
        match msg["action"].as_str().unwrap_or_default() {
            "ready" => send(&self.shell, &self.initial),
            "update-mode" => {
                self.automatic = msg["enable"] == true;
                if !self.automatic {
                    self.discard_check = self.checking;
                    self.ready = None;
                    send(&self.shell, &json!({"event":"update","status":"idle"}));
                }
            }
            "update-check"
                if self.initial["updates"] == true
                    && !self.checking
                    && self.ready.is_none()
                    && (self.automatic || msg["manual"] == true) =>
            {
                self.checking = true;
                self.discard_check = false;
                send(&self.shell, &json!({"event":"update","status":"checking"}));
                crate::update::start(self.proxy.clone());
            }
            "update-restart" if self.ready.is_some() => {
                self.finish_update(true);
                let _ = self.proxy.send_event(Event::Exit(0));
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
            "clear-passwords" => crate::desktop::clear_passwords(&self.shell, self.proxy.clone())?,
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
                        view.set_bounds(Rect {
                            position: LogicalPosition::new(n("x"), n("y")).into(),
                            size: ViewSize::new(n("w").max(1.), n("h").max(1.)).into(),
                        })?;
                        view.set_visible(true)?;
                    } else {
                        view.set_visible(false)?;
                    }
                }
            }
            "title" => self
                .window
                .set_title(msg["title"].as_str().unwrap_or("ACE")),
            "fullscreen" => self
                .window
                .set_fullscreen(if self.window.fullscreen().is_none() {
                    Some(Fullscreen::Borderless(None))
                } else {
                    None
                }),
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
    let db = Database::open()?;
    let state = db.load()?;
    let automatic = state["auto_updates"] != false;
    let initial = json!({"event":"init","state":state,"url":url,"view":view,"capture":screenshot.is_some(),"braveApi":crate::search::configured(),"updates":screenshot.is_none() && crate::update::available()});
    let events = EventLoopBuilder::<Event>::with_user_event().build();
    let proxy = events.create_proxy();
    let icon = image::load_from_memory(include_bytes!("../assets/icon.png"))?.into_rgba8();
    let window = WindowBuilder::new()
        .with_transparent(true)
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
    let p = proxy.clone();
    let mut context = WebContext::new(Some(store::root()?.join("WebView2")));
    let bootstrap = std::cell::Cell::new(true);
    let shell = WebViewBuilder::new_with_web_context(&mut context)
        .with_transparent(true)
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
    let mut browser = Browser {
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
        automatic,
        checking: false,
        discard_check: false,
        ready: None,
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
            TaoEvent::UserEvent(Event::Checked(result))=>{
                browser.checking=false;
                let status=if browser.discard_check {
                    json!({"status":"idle"})
                }else{
                    match result {
                        Ok(Some(ready))=>{
                            let status=json!({"status":"ready","version":ready.version});
                            browser.ready=Some(ready);
                            status
                        }
                        Ok(None)=>json!({"status":"current"}),
                        Err(())=>json!({"status":"error"}),
                    }
                };
                send(&browser.shell,&json!({"event":"update","status":status["status"],"version":status["version"]}));
            }
            TaoEvent::UserEvent(Event::Notify(value)) => {
                if !browser.discard_check || value["event"]!="update" { send(&browser.shell, &value); }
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
                if code==0 { browser.finish_update(false); }
                *flow = ControlFlow::ExitWithCode(code);
            }
            TaoEvent::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                browser.finish_update(false);
                *flow = ControlFlow::Exit;
            }
            _ => {}
        }
    })
}
