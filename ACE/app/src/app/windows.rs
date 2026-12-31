use super::*;
use crate::window_state::Windows;
use std::collections::BTreeMap;
use tao::{dpi::PhysicalPosition, event_loop::EventLoopWindowTarget};
type Target = EventLoopWindowTarget<(u64, Event)>;

#[cfg(test)]
mod tests;

pub(super) struct Desktop {
    pub open: BTreeMap<u64, Browser>,
    pub locked: bool,
    cleaning: bool,
    verifying: Option<(u64, bool)>,
    session: crate::profiles::Session,
    db: Database,
    state: Windows,
    bus: Bus,
    context: WebContext,
    initial: Value,
    policy: crate::desktop::Policy,
    next: u64,
    pending: HashMap<u64, (u64, Value)>,
    updater: crate::update::Updater,
    update: Value,
    monitors: Vec<(i32, i32, u32, u32)>,
}
impl Desktop {
    pub fn new(
        session: crate::profiles::Session,
        db: Database,
        state: Value,
        mut initial: Value,
        bus: Bus,
        automatic: bool,
    ) -> Result<Self> {
        initial["extensions"] = json!(state["extensions"] == true);
        let policy = crate::desktop::Policy {
            block: std::rc::Rc::new(std::cell::Cell::new(state["block_ads"] != false)),
            passwords: state["passwords"] == true,
            autofill: state["autofill"] != false,
            exceptions: std::rc::Rc::new(std::cell::RefCell::new(
                serde_json::from_value(state["filterExceptions"].clone()).unwrap_or_default(),
            )),
            transfers: Default::default(),
        };
        policy.transfers.1.set(state["oneSort"] == true);
        let gated = store::root()?.join("hello.lock").try_exists()?;
        initial["gate"] = json!(gated);
        let state = Windows::load(state);
        Ok(Self {
            next: state.count() + 1,
            locked: gated,
            verifying: None,
            cleaning: false,
            session,
            db,
            state,
            bus,
            initial,
            policy,
            open: BTreeMap::new(),
            pending: HashMap::new(),
            context: WebContext::new(Some(store::root()?.join("WebView2"))),
            updater: crate::update::Updater::new(automatic),
            update: Value::Null,
            monitors: vec![],
        })
    }
    pub fn open_initial(&mut self, target: &Target) -> Result<()> {
        self.create(1, false, target)?;
        if self.initial["capture"] != true {
            for id in 2..self.next {
                self.create(id, false, target)?;
            }
        }
        self.check_monitors();
        Ok(())
    }
    fn create(&mut self, id: u64, new: bool, target: &Target) -> Result<()> {
        let mut initial = self.initial.clone();
        initial["state"] = self.state.state(id);
        initial["windowId"] = json!(id);
        initial["blankWindow"] = json!(new);
        if id != 1 {
            for key in ["url", "view", "first", "interrupted"] {
                initial[key] = Value::Null;
            }
        }
        let browser = Browser::create(
            target,
            &mut self.context,
            Proxy::new(self.bus.clone(), id),
            initial,
            self.policy.clone(),
        )?;
        self.open.insert(id, browser);
        Ok(())
    }
    fn create_from(&mut self, source: u64, target: &Target) -> Result<u64> {
        let id = self.next;
        self.next += 1;
        self.state.add(id, source);
        if let Err(err) = self.create(id, true, target) {
            self.state.remove(id);
            return Err(err);
        }
        Ok(id)
    }
    pub fn check_monitors(&mut self) {
        let Some(first) = self.open.values().next() else {
            return;
        };
        let monitors: Vec<_> = first
            .window
            .available_monitors()
            .map(|m| {
                let p = m.position();
                let s = m.size();
                (p.x, p.y, s.width, s.height)
            })
            .collect();
        if monitors.is_empty() {
            return;
        }
        let changed = monitors != self.monitors;
        self.monitors = monitors;
        let mut moved = false;
        for (&id, b) in &self.open {
            if b.window.is_minimized() || b.window.fullscreen().is_some() {
                continue;
            }
            let Ok(p) = b.window.outer_position() else {
                continue;
            };
            let w = b.window.outer_size().width as i32;
            if changed && !reachable(p.x, p.y, w, &self.monitors) {
                let (x, y, ..) = self.monitors[0];
                b.window
                    .set_outer_position(PhysicalPosition::new(x + 16, y + 16));
            } else if !b.window.is_maximized() && b.ready && self.initial["capture"] != true {
                let size = b.window.inner_size();
                moved |= self
                    .state
                    .bounds(id, [p.x, p.y, size.width as i32, size.height as i32]);
            }
        }
        if moved {
            if let Err(e) = self.state.persist(&self.db) {
                self.error(*self.open.keys().next().unwrap(), &e.to_string());
            }
        }
    }
    fn broadcast(&self, msg: &Value) {
        for b in self.open.values().filter(|b| b.ready) {
            send(&b.shell, msg);
        }
    }
    fn list(&self) {
        let ids: Vec<_> = self
            .open
            .iter()
            .filter(|(_, b)| b.ready)
            .map(|(id, _)| id)
            .collect();
        self.broadcast(&json!({"event":"windows","ids":ids}));
    }
    pub fn error(&self, id: u64, message: &str) {
        if let Some(b) = self.open.get(&id) {
            send(&b.shell, &json!({"event":"error","message":message}));
        }
    }
    fn status(&mut self, msg: Value) {
        self.update = msg;
        self.broadcast(&self.update);
    }
    fn finish_update(&mut self, restart: bool) -> Result<()> {
        if !self.updater.can_install(restart) {
            if restart {
                return Err("Aucune mise à jour prête.".into());
            }
            return Ok(());
        }
        if restart {
            if let Some(name) = crate::profiles::busy_profile()? {
                return Err(format!("Ferme le profil « {name} » avant de redémarrer ACE.").into());
            }
        }
        if let Err(err) = self.updater.launch(restart) {
            self.status(
                json!({"event":"update","status":"error","journal":crate::update::snapshot()}),
            );
            return Err(err);
        }
        Ok(())
    }
    pub fn close(&mut self, id: u64, all: bool, flow: &mut ControlFlow) {
        if !self.open.contains_key(&id) {
            return;
        }
        if self.locked && !self.open[&id].ready {
            self.exit_clean(flow);
            return;
        }
        self.check_monitors();
        if !all && self.open.len() > 1 {
            let mut next = self.state.clone();
            next.remove(id);
            if let Err(e) = next.persist(&self.db) {
                self.error(id, &e.to_string());
                return;
            }
            self.state = next;
            self.open.remove(&id);
            self.pending
                .retain(|&dest, (from, _)| dest != id && *from != id);
            self.list();
            return;
        }
        if self.cleaning {
            return;
        }
        if self.state.state(id)["clearOnExit"] == true {
            let b = &self.open[&id];
            match crate::services::cleanup(
                b.manager.as_ref().unwrap_or(&b.shell),
                b.proxy.clone(),
                true,
            ) {
                Ok(()) => {
                    self.cleaning = true;
                    return;
                }
                Err(e) => {
                    self.error(id, &e.to_string());
                    return;
                }
            }
        }
        self.exit_clean(flow);
    }
    fn exit_clean(&mut self, flow: &mut ControlFlow) {
        if let Err(e) = self.finish_update(false) {
            crate::update::notify_failure("Préparation", e.as_ref())
        }
        self.session.finish();
        *flow = ControlFlow::Exit;
    }
    fn transfer(&mut self, source: u64, dest: u64, msg: &Value) -> Result<()> {
        let id = msg["tab"]["id"].as_u64().ok_or("Onglet inconnu")?;
        if source == dest || msg["tab"]["private"] == true || msg["tab"]["pdf"] == true {
            return Err("Déplacement indisponible".into());
        }
        let to = self
            .open
            .get(&dest)
            .filter(|b| b.ready && !b.views.contains_key(&id))
            .ok_or("La fenêtre choisie n’est plus disponible.")?;
        let handle = to.window.hwnd();
        let from = self.open.get_mut(&source).ok_or("Fenêtre fermée")?;
        // Only normal web views have a route. Reparent first, so a failed
        // SetParent leaves both the original tab and its callbacks intact.
        let route = from
            .routes
            .get(&id)
            .ok_or("Seuls les onglets standards peuvent être déplacés.")?;
        let view = from.views.get(&id).ok_or("Onglet fermé")?;
        view.reparent(handle)?;
        let (out_revision, in_revision) = match self.state.transfer(source, dest, id, &self.db) {
            Ok(pair) => pair,
            Err(err) => {
                view.reparent(from.window.hwnd())?;
                return Err(err);
            }
        };
        route.store(dest, Ordering::Relaxed);
        let view = from.views.remove(&id).unwrap();
        let route = from.routes.remove(&id).unwrap();
        let to = self.open.get_mut(&dest).unwrap();
        to.views.insert(id, view);
        to.routes.insert(id, route);
        send(
            &to.shell,
            &json!({"event":"tab-in","tab":msg["tab"],"revision":in_revision}),
        );
        send(
            &self.open[&source].shell,
            &json!({"event":"tab-out","id":id,"revision":out_revision}),
        );
        let target = &self.open[&dest].window;
        target.set_minimized(false);
        target.set_focus();
        Ok(())
    }
    fn mini(&mut self, id: u64, target: &Target) -> Result<()> {
        if self.locked || self.cleaning {
            return Ok(());
        }
        let dest = self.create_from(id, target)?;
        let b = self.open.get_mut(&dest).unwrap();
        b.initial["mini"] = json!(true);
        b.window
            .set_min_inner_size(Some(LogicalSize::new(380., 320.)));
        b.window.set_inner_size(LogicalSize::new(520., 620.));
        b.window.set_always_on_top(true);
        b.window.set_focus();
        Ok(())
    }
    fn command(
        &mut self,
        id: u64,
        msg: Value,
        target: &Target,
        flow: &mut ControlFlow,
    ) -> Result<()> {
        if !self.open.contains_key(&id) {
            return Ok(());
        }
        let action = msg["action"].as_str().unwrap_or_default();
        if self.locked && action == "ready" {
            send(
                &self.open[&id].shell,
                &json!({"event":"lock","locked":true}),
            );
            return Ok(());
        }
        if self.cleaning
            || self.locked && !matches!(action, "unlock" | "quit" | "quit-all" | "minimize")
        {
            return Ok(());
        }
        match action {
            "screens" => {
                let b = &self.open[&id];
                let current = b.window.current_monitor();
                let items:Vec<_>=b.window.available_monitors().map(|m|{
                    let size=m.size();
                    json!({"width":size.width,"height":size.height,"scale":m.scale_factor(),"current":current.as_ref()==Some(&m)})
                }).collect();
                send(&b.shell, &json!({"event":"screens","items":items}));
            }
            "place" => {
                let w = &self.open[&id].window;
                if let (Some(index), Some(side @ 0..=2)) =
                    (msg["screen"].as_u64(), msg["side"].as_u64())
                {
                    if let Some(m) = w.available_monitors().nth(index as usize) {
                        let p = m.position();
                        let size = m.size();
                        let (x, y, width, height) = placement(size.width, size.height, side);
                        w.set_maximized(false);
                        w.set_outer_position(PhysicalPosition::new(p.x + x, p.y + y));
                        w.set_inner_size(tao::dpi::PhysicalSize::new(width, height));
                    }
                }
            }
            "mini" => self.mini(id, target)?,
            "lock" => {
                if self.open.values().any(|b| !b.ready) {
                    return Err("Une fenêtre démarre encore.".into());
                }
                self.locked = true;
                for b in self.open.values() {
                    for view in b.views.values() {
                        let _ = view.set_visible(false);
                    }
                    b.window.set_title("ACE");
                    let _ = b.shell.focus();
                }
                self.broadcast(&json!({"event":"lock","locked":true}));
            }
            "unlock" | "profile-gate"
                if self.verifying.is_none() && (action == "profile-gate" || self.locked) =>
            {
                self.verifying = Some((id, action == "profile-gate"));
                let b = &self.open[&id];
                if crate::services::unlock(
                    ::windows::Win32::Foundation::HWND(b.window.hwnd() as _),
                    b.proxy.clone(),
                )
                .is_err()
                {
                    self.verifying = None;
                    self.error(id, "Windows Hello indisponible")
                }
            }
            "ready" => {
                let b = self.open.get_mut(&id).unwrap();
                if b.ready {
                    return Ok(());
                }
                b.ready = true;
                b.initial["state"] = self.state.state(id);
                b.command(msg)?;
                if !self.update.is_null() {
                    send(&b.shell, &self.update)
                }
                self.list();
                if let Some((from, req)) = self.pending.remove(&id) {
                    if let Err(e) = self.transfer(from, id, &req) {
                        self.error(from, &e.to_string())
                    }
                }
            }
            "restore-group" => {
                if let Some(groups) = msg["groups"].as_array() {
                    for group in groups.iter().take(16) {
                        let Some(tabs) = group.as_array() else {
                            continue;
                        };
                        if tabs.is_empty() {
                            continue;
                        }
                        let dest = self.create_from(id, target)?;
                        self.open.get_mut(&dest).unwrap().initial["savedTabs"] = group.clone();
                        self.open.get_mut(&dest).unwrap().initial["after"] = msg["after"].clone();
                        self.open.get_mut(&dest).unwrap().initial["project"] =
                            msg["project"].clone();
                    }
                }
            }
            "new-window" => {
                self.create_from(id, target)?;
            }
            "list-tabs" => {
                self.broadcast(
                    &json!({"event":"request-tabs","source":id,"request":msg["request"]}),
                );
            }
            "tab-list" | "activate-tab" => {
                let dest = msg["target"].as_u64().ok_or("Fenêtre inconnue")?;
                let Some(b) = self.open.get(&dest).filter(|b| b.ready) else {
                    return Ok(());
                };
                if msg["action"] == "tab-list" {
                    send(
                        &b.shell,
                        &json!({"event":"tab-list","source":id,"request":msg["request"],"tabs":msg["tabs"]}),
                    );
                } else {
                    b.window.set_minimized(false);
                    b.window.set_focus();
                    send(&b.shell, &json!({"event":"activate-tab","id":msg["id"]}));
                }
            }
            "move-tab" => {
                if let Some(dest) = msg["target"].as_u64() {
                    self.transfer(id, dest, &msg)?;
                } else {
                    let dest = self.create_from(id, target)?;
                    self.pending.insert(dest, (id, msg));
                }
            }
            "quit" => self.close(id, false, flow),
            "quit-all" => self.close(id, true, flow),
            "save" => {
                let patch = match self.state.save(id, &msg, &self.db) {
                    Ok(patch) => patch,
                    Err(err) => {
                        // The shell already advanced its diff baseline. Rebase only
                        // rejected fields, so the next save includes those edits again.
                        let previous = self.state.state(id);
                        let mut baseline = json!({});
                        for key in msg["changed"]
                            .as_array()
                            .into_iter()
                            .flatten()
                            .filter_map(Value::as_str)
                        {
                            baseline[key] = previous[key].clone();
                        }
                        send(
                            &self.open[&id].shell,
                            &json!({"event":"save-error","baseline":baseline,"message":err.to_string()}),
                        );
                        return Ok(());
                    }
                };
                if patch.as_object().is_some_and(|o| !o.is_empty()) {
                    self.broadcast(&json!({"event":"shared","patch":patch,"source":id}));
                }
            }
            "policy" => {
                self.policy.passwords = msg["passwords"] == true;
                self.policy.autofill = msg["autofill"] != false;
                *self.policy.exceptions.borrow_mut() =
                    serde_json::from_value(msg["exceptions"].clone()).unwrap_or_default();
                for b in self.open.values_mut() {
                    b.command(msg.clone())?;
                }
            }
            "wallpaper" => {
                self.open.get_mut(&id).unwrap().command(msg.clone())?;
                self.initial["wallpaper"] = msg["image"].clone();
                self.broadcast(&json!({"event":"background","image":msg["image"]}));
            }
            "update-mode" => {
                let enabled = msg["enable"] == true;
                let resuming = enabled && self.updater.discarding();
                self.updater.set_automatic(enabled);
                if !enabled {
                    self.status(json!({"event":"update","status":"idle"}));
                } else if resuming {
                    self.status(json!({"event":"update","status":"checking"}));
                }
            }
            "update-check" if self.initial["updates"] == true => {
                if self
                    .updater
                    .start(&self.open[&id].proxy, msg["manual"] == true)
                {
                    self.status(json!({"event":"update","status":"checking"}));
                }
            }
            "update-restart" => {
                self.check_monitors();
                self.finish_update(true)?;
                self.session.finish();
                *flow = ControlFlow::Exit;
            }
            _ => self.open.get_mut(&id).unwrap().command(msg)?,
        }
        Ok(())
    }
    pub fn handle(
        &mut self,
        id: u64,
        event: Event,
        target: &Target,
        flow: &mut ControlFlow,
        screenshot: Option<&str>,
    ) -> Result<()> {
        match event {
            Event::Command(msg) => {
                let tab = msg["id"].clone();
                if let Err(err) = self.command(id, msg, target, flow) {
                    if let Some(b) = self.open.get(&id) {
                        send(
                            &b.shell,
                            &json!({"event":"error","message":err.to_string(),"id":tab}),
                        );
                    }
                }
            }
            Event::Checked(result) => {
                let note = self.updater.checked(result);
                self.status(note);
            }
            Event::Notify(v) if v["event"] == "mini-request" => {
                if let Some(&id) = self.open.keys().next() {
                    self.mini(id, target)?;
                }
            }
            Event::Notify(v) if v["event"] == "hello" => {
                let Some((source, gate)) = self.verifying.take() else {
                    return Ok(());
                };
                if source != id || v["ok"] != true {
                    self.error(id, "Vérification annulée ou indisponible.")
                } else if gate && !self.locked {
                    let path = store::root()?.join("hello.lock");
                    let enabled = !path.try_exists()?;
                    if enabled {
                        std::fs::write(&path, b"ACE Hello")?
                    } else {
                        std::fs::remove_file(path)?
                    }
                    self.initial["gate"] = json!(enabled);
                    self.broadcast(&json!({"event":"profile-gate","enabled":enabled}));
                } else if !gate && self.locked {
                    self.locked = false;
                    for b in self.open.values() {
                        send(&b.shell, &json!({"event":"lock","locked":false}));
                    }
                }
            }
            Event::Notify(v) if v["event"] == "purged" && v["exit"] == true && self.cleaning => {
                self.cleaning = false;
                if v["ok"] == true {
                    self.state.clear_visits(&self.db)?;
                    self.exit_clean(flow)
                } else {
                    self.error(
                        id,
                        "Le nettoyage a échoué. Réessaie ou désactive le nettoyage à la fermeture.",
                    )
                }
            }
            Event::Notify(value) if value["event"] == "update" => {
                if !self.updater.discarding() {
                    self.status(value)
                }
            }
            Event::Notify(value) => {
                if value["event"] == "filters" && value["count"].is_number() {
                    for browser in self.open.values() {
                        for view in browser.views.values() {
                            crate::desktop::refresh_filter(view)?;
                        }
                    }
                }
                if let Some(b) = self.open.get(&id) {
                    send(&b.shell, &value)
                }
            }
            Event::Capture => {
                if let (Some(path), Some(b)) = (screenshot, self.open.get(&id)) {
                    let view = b.views.values().next().unwrap_or(&b.shell);
                    if engine::screenshot(view, path, b.proxy.clone()).is_err() {
                        *flow = ControlFlow::ExitWithCode(1);
                    }
                }
            }
            Event::Exit(code) => {
                if code == 0 {
                    self.session.finish();
                }
                *flow = ControlFlow::ExitWithCode(code);
            }
        }
        Ok(())
    }
}

fn placement(width: u32, height: u32, side: u64) -> (i32, i32, u32, u32) {
    let w = if side == 1 { width * 4 / 5 } else { width / 2 };
    let h = height * 9 / 10;
    let left = match side {
        0 => 0,
        1 => (width - w) / 2,
        _ => width - w,
    };
    (left as i32, ((height - h) / 2) as i32, w, h)
}

fn reachable(left: i32, top: i32, width: i32, monitors: &[(i32, i32, u32, u32)]) -> bool {
    monitors.iter().any(|&(x, y, w, h)| {
        left.saturating_add(width) > x + 64
            && left < x + w as i32 - 64
            && top.saturating_add(32) > y
            && top < y + h as i32 - 16
    })
}
