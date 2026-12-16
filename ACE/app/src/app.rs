// The browser window: tabs, the address bar, pages, history and bookmarks.
use crate::mechanics as m;
use crate::page::{self, Block, PageDoc, Span};
use crate::store::{self, Store};
use eframe::egui;
use eframe::egui::Color32;
use image::GenericImageView;
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::sync::mpsc::{Receiver, Sender};

pub(crate) const QUICK_LINKS: [(&str, &str); 6] = [
    ("Wikipedia", "https://www.wikipedia.org/"),
    ("GitHub", "https://github.com/"),
    ("YouTube", "https://www.youtube.com/"),
    ("Google", "https://www.google.com/"),
    ("Reddit", "https://www.reddit.com/"),
    ("MDN", "https://developer.mozilla.org/"),
];

#[derive(Clone, Copy, PartialEq, Eq)]
enum View {
    Browser,
    NewTab,
    History,
    Bookmarks,
    Settings,
}

struct Tab {
    id: u64,
    draft: String,
    stack: Vec<String>,
    index: usize,
    view: View,
    doc: Option<PageDoc>,
    loading: bool,
    error: Option<String>,
    request: u64,
    private: bool,
}

enum Action {
    Nothing,
    Navigate(String),
    NavigateNewTab(String),
    CloseTab(usize),
    ActivateTab(usize),
    ReopenClosed,
    ToggleBookmark,
    Reload,
    Stop,
    Back,
    Forward,
    Home,
    NewTab,
    NewPrivateTab,
    FocusAddress,
    Menu,
    CloseAbout,
    ShowHistory,
    ShowBookmarks,
    ShowSettings,
    SetZoom(f32),
    ToggleVerticalTabs,
    ClearHistory,
    RemoveBookmark(usize),
    About,
    FullScreen(bool),
    SetDark(bool),
}

enum LoadMsg {
    Done {
        tab: u64,
        request: u64,
        result: Result<PageDoc, String>,
    },
    Image {
        url: String,
        result: Result<egui::ColorImage, String>,
    },
}

enum ImageState {
    Loading,
    Ready(egui::TextureHandle, egui::Vec2),
    Failed,
}

#[derive(Clone, Copy)]
struct Palette {
    bg: Color32,
    panel: Color32,
    panel_alt: Color32,
    card: Color32,
    text: Color32,
    muted: Color32,
    border: Color32,
    accent: Color32,
    accent_soft: Color32,
    link: Color32,
    code_bg: Color32,
    hover: Color32,
    find_bg: Color32,
    find_current_bg: Color32,
}

impl Palette {
    fn dark() -> Self {
            Self {
                bg: Color32::from_rgb(24, 24, 28),
                panel: Color32::from_rgb(32, 32, 38),
                panel_alt: Color32::from_rgb(44, 44, 53),
                card: Color32::from_rgb(40, 40, 48),
                text: Color32::from_rgb(232, 232, 238),
                muted: Color32::from_rgb(154, 154, 170),
                border: Color32::from_rgb(58, 58, 70),
                accent: Color32::from_rgb(124, 92, 255),
                accent_soft: Color32::from_rgb(52, 40, 92),
                link: Color32::from_rgb(122, 162, 255),
                code_bg: Color32::from_rgb(30, 30, 36),
                hover: Color32::from_rgb(50, 50, 62),
                find_bg: Color32::from_rgb(96, 78, 20),
                find_current_bg: Color32::from_rgb(150, 118, 30),
            }
        }

        fn light() -> Self {
            Self {
                bg: Color32::from_rgb(255, 255, 255),
                panel: Color32::from_rgb(243, 243, 246),
                panel_alt: Color32::from_rgb(228, 228, 236),
                card: Color32::from_rgb(250, 250, 252),
                text: Color32::from_rgb(24, 24, 30),
                muted: Color32::from_rgb(105, 105, 120),
                border: Color32::from_rgb(210, 210, 220),
                accent: Color32::from_rgb(110, 80, 240),
                accent_soft: Color32::from_rgb(232, 224, 255),
                link: Color32::from_rgb(35, 90, 190),
                code_bg: Color32::from_rgb(240, 240, 244),
                hover: Color32::from_rgb(232, 232, 240),
                find_bg: Color32::from_rgb(255, 236, 170),
                find_current_bg: Color32::from_rgb(255, 205, 90),
            }
        }

    fn visuals(self) -> egui::Visuals {
        let mut v = if self.bg.r() < 128 {
            egui::Visuals::dark()
        } else {
            egui::Visuals::light()
        };
        v.panel_fill = self.panel;
        v.window_fill = self.panel;
        v.extreme_bg_color = self.bg;
        v.override_text_color = Some(self.text);
        v.widgets.noninteractive.bg_fill = self.panel;
        v.widgets.inactive.bg_fill = self.card;
        v.widgets.hovered.bg_fill = self.hover;
        v.widgets.active.bg_fill = self.accent_soft;
        let radius = egui::CornerRadius::same(6);
        v.widgets.inactive.corner_radius = radius;
        v.widgets.hovered.corner_radius = radius;
        v.widgets.active.corner_radius = radius;
        v.widgets.open.corner_radius = radius;
        v.widgets.inactive.weak_bg_fill = self.card;
        v.widgets.hovered.weak_bg_fill = self.hover;
        v.widgets.active.weak_bg_fill = self.accent_soft;
        v.widgets.inactive.bg_stroke = egui::Stroke::new(1.0_f32, self.border);
        v.widgets.hovered.bg_stroke = egui::Stroke::new(1.0_f32, self.accent);
        v.selection.bg_fill = self.accent_soft;
        v.selection.stroke = egui::Stroke::new(1.0_f32, self.accent);
        v
    }
}

pub struct App {
    tabs: Vec<Tab>,
    active: usize,
    next_id: u64,
    closed: Vec<Tab>,
    store: Store,
    status: String,
    menu_open: bool,
    menu_anchor: Option<egui::Pos2>,
    about_open: bool,
    focus_address: bool,
        zoom: f32,
        vertical_tabs: bool,
        tx: Sender<LoadMsg>,
    rx: Receiver<LoadMsg>,
    pending: RefCell<Option<Action>>,
    frames: u32,
    screenshot: Option<String>,
    screenshot_sent: bool,
        screenshot_after: u32,
    find: Option<FindBar>,
    images: RefCell<HashMap<String, ImageState>>,
    hovered_link: RefCell<Option<String>>,
    suggest_pick: Option<usize>,
    suggest_open: bool,
            history_query: String,
            bookmark_query: String,
        }

struct FindBar {
    query: String,
    hits: Vec<(usize, usize)>,
    current: usize,
}

enum FindAction {
    Next,
    Prev,
    Close,
}

/// Update one tab's session stack: a new navigation pushes (and cuts the
/// forward branch), a reload replaces the current entry, and the stack is
/// capped at `max` with the current position kept valid.
pub(crate) fn push_history(
    stack: &mut Vec<String>,
    index: &mut usize,
    url: &str,
    push: bool,
    max: usize,
) {
    if max == 0 { stack.clear(); *index = 0; return; }
    if stack.is_empty() { stack.push(url.to_string()); *index = 0; }
    else {
        *index = (*index).min(stack.len() - 1);
        if push {
            let keep = (*index).saturating_add(1).min(stack.len());
            stack.truncate(keep);
            if stack.last().map(|s| s.as_str()) != Some(url) { stack.push(url.to_string()); *index = stack.len()-1; }
        } else if let Some(entry) = stack.get_mut(*index) { if entry != url { *entry = url.to_string(); } }
    }
    if stack.len() > max { let excess=stack.len()-max; stack.drain(0..excess); *index=(*index).saturating_sub(excess).min(stack.len().saturating_sub(1)); }
}

fn address_suggestions(store: &Store, query: &str, limit: usize) -> Vec<(String, String)> {
    let query = query.trim().to_lowercase();
    if query.is_empty() || limit == 0 {
        return Vec::new();
    }
    let mut seen = HashSet::new();
    let matches = |title: &str, url: &str| {
        title.to_lowercase().contains(&query) || url.to_lowercase().contains(&query)
    };
    let mut suggestions = Vec::new();
    for bookmark in &store.bookmarks {
        if matches(&bookmark.title, &bookmark.url) && seen.insert(bookmark.url.clone()) {
            suggestions.push((bookmark.title.clone(), bookmark.url.clone()));
            if suggestions.len() == limit {
                return suggestions;
            }
        }
    }
    for entry in &store.history {
        if matches(&entry.title, &entry.url) && seen.insert(entry.url.clone()) {
            suggestions.push((entry.title.clone(), entry.url.clone()));
            if suggestions.len() == limit {
                break;
            }
        }
    }
    suggestions
}

impl App {
    pub fn new(
        screenshot: Option<String>,
        initial: Option<String>,
        view: Option<&str>,
    ) -> Self {
            let store = store::load();
            let vertical_tabs = store.vertical_tabs;
            let (tx, rx) = std::sync::mpsc::channel();
        let screenshot_after = if screenshot.is_some() && initial.is_some() { 600 } else { 120 };
        let mut app = Self {
            tabs: vec![Tab {
                id: 1,
                draft: String::new(),
                stack: Vec::new(),
                index: 0,
                view: View::NewTab,
                doc: None,
                loading: false,
                error: None,
                request: 0,
                private: false,
            }],
            active: 0,
            next_id: 2,
            closed: Vec::new(),
            status: "Ready".to_string(),
            menu_open: false,
            menu_anchor: None,
            about_open: false,
            focus_address: false,
                        zoom: 1.0,
                        vertical_tabs,
                        tx,
            rx,
            pending: RefCell::new(None),
            frames: 0,
            screenshot,
            screenshot_sent: false,
            screenshot_after,
            find: None,
            images: RefCell::new(HashMap::new()),
            hovered_link: RefCell::new(None),
            suggest_pick: None,
            suggest_open: false,
                        store,
                        history_query: String::new(),
                        bookmark_query: String::new(),
                    };
        if let Some(url) = initial {
                    app.start_load(0, url, false);
                }
                if let Some(name) = view {
                    let target = match name {
                        "history" => Some(View::History),
                        "bookmarks" => Some(View::Bookmarks),
                        "settings" => Some(View::Settings),
                        _ => None,
                    };
                    if let Some(target) = target {
                        app.tabs[0].view = target;
                        app.tabs[0].doc = None;
                        app.tabs[0].loading = false;
                        app.tabs[0].error = None;
                        app.set_draft_for_active();
                    }
                }
                app
                        }

                    fn palette(&self) -> Palette {
        if self.store.dark {
            Palette::dark()
        } else {
            Palette::light()
        }
    }

    fn act(&self, action: Action) {
        *self.pending.borrow_mut() = Some(action);
    }

    fn current_url(&self) -> String {
        let tab = &self.tabs[self.active];
        match tab.view {
            View::Browser => tab
                .doc
                .as_ref()
                .map(|d| d.url.clone())
                .or_else(|| tab.stack.get(tab.index).cloned())
                .unwrap_or_default(),
            _ => String::new(),
        }
    }

    fn set_draft_for_active(&mut self) {
        let tab = &mut self.tabs[self.active];
        tab.draft = match tab.view {
            View::Browser => tab
                .doc
                .as_ref()
                .map(|d| d.url.clone())
                .or_else(|| tab.stack.get(tab.index).cloned())
                .unwrap_or_default(),
            _ => String::new(),
        };
    }

    fn new_tab(&mut self, private: bool, url: Option<String>) {
        let id = self.next_id;
        self.next_id += 1;
        let tab = Tab {
            id,
            draft: String::new(),
            stack: Vec::new(),
            index: 0,
            view: View::NewTab,
            doc: None,
            loading: false,
            error: None,
            request: 0,
            private,
        };
        self.tabs.push(tab);
        self.active = self.tabs.len() - 1;
        if let Some(url) = url {
            self.start_load(self.active, url, true);
        }
    }

    fn start_load(&mut self, index: usize, url: String, push: bool) {
            let tab = &mut self.tabs[index];
            push_history(
                &mut tab.stack,
                &mut tab.index,
                &url,
                push,
                m::SESSION_HISTORY_MAX_ENTRIES,
            );
            let url = tab.stack[tab.index].clone();
            tab.draft = url.clone();
            tab.view = View::Browser;
            tab.loading = true;
            tab.error = None;
            tab.request += 1;
            let request = tab.request;
            let id = tab.id;
            let private = tab.private;
            let tx = self.tx.clone();
            std::thread::spawn(move || {
                let result = page::fetch(&url, private);
                let _ = tx.send(LoadMsg::Done {
                    tab: id,
                    request,
                    result,
                });
            });
        }

        fn load_entry(&mut self, index: usize, position: usize) {
            let Some(tab) = self.tabs.get_mut(index) else { return; };
            let Some(url) = tab.stack.get(position).cloned() else { return; };
            tab.index = position;
            tab.draft = url.clone();
            tab.view = View::Browser;
            tab.loading = true;
            tab.error = None;
            tab.request += 1;
            let request = tab.request;
            let id = tab.id;
            let private = tab.private;
            let tx = self.tx.clone();
            std::thread::spawn(move || {
                let result = page::fetch(&url, private);
                let _ = tx.send(LoadMsg::Done {
                    tab: id,
                    request,
                    result,
                });
            });
        }

        fn reload(&mut self) {
            let index = self.active;
            let url = match self.tabs[index].view {
                View::Browser => self.tabs[index]
                    .doc
                    .as_ref()
                    .map(|d| d.url.clone())
                    .or_else(|| self.tabs[index].stack.get(self.tabs[index].index).cloned())
                    .unwrap_or_default(),
                _ => String::new(),
            };
            if url.is_empty() {
                self.new_tab(false, None);
                return;
            }
            let status_url = url.clone();
            self.start_load(index, url, false);
            self.status = format!("Reloading {}", page::short_url(&status_url));
        }

        fn go_back(&mut self) {
            let index = self.active;
            if self.tabs[index].index > 0 {
                self.load_entry(index, self.tabs[index].index - 1);
            }
        }

        fn go_forward(&mut self) {
            let index = self.active;
            let position = self.tabs[index].index + 1;
            if position < self.tabs[index].stack.len() {
                self.load_entry(index, position);
            }
        }

    fn close_tab(&mut self, index: usize) {
        if self.tabs.len() == 1 {
            self.new_tab(false, None);
            self.status = "New tab".to_string();
            return;
        }
        let tab = self.tabs.remove(index);
        self.closed.push(tab);
        if self.active > index {
            self.active -= 1;
        } else if self.active >= self.tabs.len() {
            self.active = self.tabs.len() - 1;
        }
        self.set_draft_for_active();
    }

    fn reopen_closed(&mut self) {
        if let Some(tab) = self.closed.pop() {
            self.tabs.push(tab);
            self.active = self.tabs.len() - 1;
            self.status = "Closed tab reopened".to_string();
        }
    }

    fn toggle_bookmark(&mut self) {
        let index = self.active;
        let (url, title) = match &self.tabs[index].doc {
            Some(doc) if !doc.url.is_empty() && !doc.url.starts_with("about:") => {
                (doc.url.clone(), if doc.title.is_empty() { page::short_url(&doc.url) } else { doc.title.clone() })
            }
            _ => return,
        };
        if self.store.bookmark(&url) {
            self.store.remove_bookmark(&url);
            self.status = "Bookmark removed".to_string();
        } else {
            self.store.add_bookmark(url.clone(), title.clone());
            self.status = format!("Bookmarked {title}");
        }
        store::save(&self.store);
    }

    fn request_image(&self, url: String, private: bool) {
        let should_load = {
            let mut images = self.images.borrow_mut();
            if images.contains_key(&url)
                || images.values().filter(|state| matches!(state, ImageState::Loading)).count() >= 6
            {
                false
            } else {
                if images.len() >= 300 {
                    images.clear();
                }
                images.insert(url.clone(), ImageState::Loading);
                true
            }
        };
        if !should_load {
            return;
        }
        let tx = self.tx.clone();
        std::thread::spawn(move || {
            let result = page::fetch_bytes(&url, private)
                .and_then(|bytes| image::load_from_memory(&bytes).map_err(|e| e.to_string()))
                .map(|image| {
                    let (width, height) = image.dimensions();
                    let image = if width > 1600 {
                        let height = ((height as f32 * 1600.0 / width as f32).round() as u32).max(1);
                        image.resize(1600, height, image::imageops::FilterType::Triangle)
                    } else {
                        image
                    };
                    let rgba = image.to_rgba8();
                    egui::ColorImage::from_rgba_unmultiplied(
                        [rgba.width() as usize, rgba.height() as usize],
                        rgba.as_raw(),
                    )
                });
            let _ = tx.send(LoadMsg::Image { url, result });
        });
    }

    fn favicon(&self, doc_url: &str) -> Option<egui::TextureId> {
        let mut url = url::Url::parse(doc_url).ok()?;
        if !matches!(url.scheme(), "http" | "https") || url.host_str().is_none() {
            return None;
        }
        url.set_path("/favicon.ico");
        url.set_query(None);
        url.set_fragment(None);
        let key = url.to_string();
        let private = self.tabs.iter()
            .find(|tab| tab.doc.as_ref().is_some_and(|doc| doc.final_url == doc_url))
            .map(|tab| tab.private)
            .unwrap_or(self.tabs[self.active].private);
        self.request_image(key.clone(), private);
        let images = self.images.borrow();
        match images.get(&key) {
            Some(ImageState::Ready(texture, _)) => Some(texture.id()),
            _ => None,
        }
    }

    fn drain_loads(&mut self, ctx: &egui::Context) {
        while let Ok(msg) = self.rx.try_recv() {
            match msg {
                LoadMsg::Done { tab, request, result } => {
                    let Some(index) = self.tabs.iter().position(|t| t.id == tab) else {
                        continue;
                    };
                    let tab = &mut self.tabs[index];
                    if tab.request != request {
                        continue;
                    }
                    tab.loading = false;
                    match result {
                        Ok(doc) => {
                            tab.error = None;
                            tab.doc = Some(doc.clone());
                            if self.tabs[index].private {
                                self.status = format!("Private: {}", page::short_url(&doc.url));
                            } else {
                                self.store.remember(doc.url.clone(), doc.title.clone());
                                store::save(&self.store);
                                self.status = format!("Loaded {}", page::short_url(&doc.url));
                            }
                        }
                        Err(err) => {
                            tab.doc = None;
                            tab.error = Some(err);
                        }
                    }
                }
                LoadMsg::Image { url, result } => {
                    let state = match result {
                        Ok(image) => {
                            let size = egui::vec2(image.width() as f32, image.height() as f32);
                            let texture = ctx.load_texture(url.clone(), image, Default::default());
                            ImageState::Ready(texture, size)
                        }
                        Err(_) => ImageState::Failed,
                    };
                    self.images.borrow_mut().insert(url, state);
                }
            }
        }
    }

    fn perform(&mut self, action: Action) {
        if !matches!(action, Action::Menu) {
            self.menu_open = false;
        }
        match action {
            Action::Nothing => {}
            Action::Menu => {
                self.menu_open = !self.menu_open;
            }
            Action::CloseAbout => self.about_open = false,
            Action::Navigate(text) => {
                let input = text.trim();
                if input.is_empty() {
                    return;
                }
                if input == "about:newtab" {
                    self.tabs[self.active].view = View::NewTab;
                    self.tabs[self.active].doc = None;
                    self.tabs[self.active].error = None;
                    self.tabs[self.active].loading = false;
                    self.set_draft_for_active();
                    return;
                }
                match resolve_target(input) {
                    Ok(url) => {
                        self.start_load(self.active, url, true);
                    }
                    Err(query) => {
                        let url = search_url(&query);
                        self.start_load(self.active, url, true);
                    }
                }
            }
            Action::NavigateNewTab(text) => {
                let url = match resolve_target(text.trim()) {
                    Ok(url) => url,
                    Err(query) => search_url(&query),
                };
                self.new_tab(false, Some(url));
            }
            Action::CloseTab(index) => self.close_tab(index),
            Action::ActivateTab(index) => {
                if index < self.tabs.len() {
                    self.active = index;
                    self.set_draft_for_active();
                }
            }
            Action::ReopenClosed => self.reopen_closed(),
            Action::ToggleBookmark => self.toggle_bookmark(),
            Action::Reload => self.reload(),
            Action::Stop => {
                let tab = &mut self.tabs[self.active];
                if tab.loading {
                    tab.loading = false;
                    tab.request += 1;
                    self.status = "Stopped".to_string();
                }
            }
            Action::Back => self.go_back(),
            Action::Forward => self.go_forward(),
            Action::Home => {
                let index = self.active;
                self.tabs[index].view = View::NewTab;
                self.tabs[index].doc = None;
                self.tabs[index].error = None;
                self.tabs[index].loading = false;
                self.set_draft_for_active();
            }
            Action::NewTab => self.new_tab(false, None),
            Action::NewPrivateTab => self.new_tab(true, None),
            Action::FocusAddress => {
                // The address bar is a widget inside the toolbar; ask it for focus.
                self.status = "Type an address or a search".to_string();
                self.focus_address = true;
            }
            Action::ShowHistory => {
                let index = self.active;
                self.tabs[index].view = View::History;
                self.set_draft_for_active();
            }
            Action::ShowBookmarks => {
                            let index = self.active;
                            self.tabs[index].view = View::Bookmarks;
                            self.set_draft_for_active();
                        }
                        Action::ShowSettings => {
                            let index = self.active;
                            self.tabs[index].view = View::Settings;
                            self.set_draft_for_active();
                        }
                        Action::SetZoom(zoom) => {
                                                    self.zoom = m::zoom_apply(zoom, 0).clamp(m::ZOOM_MIN as f32, m::ZOOM_MAX as f32);
                                                    self.status = format!("Zoom {}%", (self.zoom * 100.0).round() as i32);
                                                }
                        Action::ToggleVerticalTabs => {
                            self.store.vertical_tabs = !self.store.vertical_tabs;
                            store::save(&self.store);
                            self.status = if self.store.vertical_tabs {
                                "Vertical tabs on".to_string()
                            } else {
                                "Vertical tabs off".to_string()
                            };
                        }
            Action::ClearHistory => {
                self.store.history.clear();
                store::save(&self.store);
                self.status = "History cleared".to_string();
            }
            Action::RemoveBookmark(index) => {
                if let Some(bm) = self.store.bookmarks.get(index) {
                    let url = bm.url.clone();
                    self.store.remove_bookmark(&url);
                    store::save(&self.store);
                    self.status = "Bookmark removed".to_string();
                }
            }
            Action::About => self.about_open = true,
            Action::FullScreen(on) => {
                self.status = if on { "Full screen".to_string() } else { "Windowed".to_string() };
            }
            Action::SetDark(dark) => {
                self.store.dark = dark;
                store::save(&self.store);
                self.status = if dark { "Dark appearance".to_string() } else { "Light appearance".to_string() };
            }
        }
    }

    // Painting -----------------------------------------------------

    fn draw_tabs_vertical(&mut self, ui: &mut egui::Ui) {
        let p = self.palette();
        let row_h = 40.0;
        let mut close_rects: Vec<egui::Rect> = Vec::new();
        let mut tab_rects: Vec<egui::Rect> = Vec::new();

        let (rect, plus) = ui.allocate_exact_size(egui::vec2(ui.available_width(), 32.0), egui::Sense::click());
        if plus.hovered() {
            ui.painter().rect(rect, 6.0, p.panel_alt, egui::Stroke::NONE, egui::StrokeKind::Inside);
        }
        let center = rect.min + egui::vec2(18.0, rect.height() * 0.5);
        let color = if plus.hovered() { p.text } else { p.muted };
        ui.painter().line_segment(
            [center + egui::vec2(-6.0, 0.0), center + egui::vec2(6.0, 0.0)],
            egui::Stroke::new(1.6_f32, color),
        );
        ui.painter().line_segment(
            [center + egui::vec2(0.0, -6.0), center + egui::vec2(0.0, 6.0)],
            egui::Stroke::new(1.6_f32, color),
        );
        ui.painter().text(
            rect.min + egui::vec2(36.0, rect.height() * 0.5),
            egui::Align2::LEFT_CENTER,
            "New tab",
            egui::FontId::proportional(13.0),
            color,
        );
        if plus.clicked() {
            self.act(Action::NewTab);
        }

        ui.add_space(4.0);
        egui::ScrollArea::vertical()
            .auto_shrink([false, false])
            .show(ui, |ui| {
                for i in 0..self.tabs.len() {
                    let (rect, resp) = ui.allocate_exact_size(
                        egui::vec2(ui.available_width(), row_h - 6.0),
                        egui::Sense::click(),
                    );
                    let active = i == self.active;
                    let hovered = resp.hovered();
                    let fill = if active || hovered { p.panel_alt } else { p.panel };
                    ui.painter().rect(rect, 6.0, fill, egui::Stroke::NONE, egui::StrokeKind::Inside);
                    if active {
                        ui.painter().rect(
                            egui::Rect::from_min_size(rect.min + egui::vec2(0.0, 7.0), egui::vec2(3.0, rect.height() - 14.0)),
                            1.5,
                            p.accent,
                            egui::Stroke::NONE,
                            egui::StrokeKind::Inside,
                        );
                    }
                    let letter = tab_title(&self.tabs[i])
                        .chars()
                        .next()
                        .unwrap_or(' ')
                        .to_ascii_uppercase();
                    let circle = rect.min + egui::vec2(18.0, rect.height() * 0.5);
                    if self.tabs[i].loading {
                        ui.put(
                            egui::Rect::from_center_size(circle, egui::vec2(16.0, 16.0)),
                            egui::Spinner::new().size(12.0).color(p.accent),
                        );
                    } else {
                        let doc_url = self.tabs[i].doc.as_ref().map(|doc| doc.final_url.clone());
                        if let Some(favicon) = doc_url.as_deref().and_then(|url| self.favicon(url)) {
                            let image_rect = egui::Rect::from_center_size(circle, egui::vec2(16.0, 16.0));
                            ui.painter().image(favicon, image_rect, egui::Rect::from_min_max(
                                egui::pos2(0.0, 0.0), egui::pos2(1.0, 1.0),
                            ), Color32::WHITE);
                        } else {
                            ui.painter().circle(circle, 11.0, p.accent_soft, egui::Stroke::NONE);
                            ui.painter().text(
                                circle,
                                egui::Align2::CENTER_CENTER,
                                letter,
                                egui::FontId::proportional(12.0),
                                p.accent,
                            );
                        }
                    }
                    ui.painter().text(
                        rect.left_center() + egui::vec2(36.0, 0.0),
                        egui::Align2::LEFT_CENTER,
                        truncate(&tab_title(&self.tabs[i]), (((rect.width() - 64.0) / 7.0) as usize).max(4)),
                        egui::FontId::proportional(13.0),
                        p.text,
                    );
                    let close_rect = egui::Rect::from_center_size(
                        rect.right_center() - egui::vec2(14.0, 0.0),
                        egui::vec2(18.0, 18.0),
                    );
                    close_rects.push(close_rect);
                    tab_rects.push(rect);
                    let pointer = ui.ctx().pointer_hover_pos();
                    let close_hovered = pointer.map_or(false, |pos| close_rect.contains(pos));
                    if active || close_hovered || hovered {
                        draw_x(ui.painter(), close_rect.center(), p.muted);
                    }
                }
            });

        let pointer = ui.ctx().pointer_hover_pos();
        if ui.input(|i| i.pointer.any_click()) {
            if let Some(pos) = pointer {
                for i in 0..self.tabs.len() {
                    if close_rects.get(i).map_or(false, |r| r.contains(pos)) {
                        self.act(Action::CloseTab(i));
                        break;
                    }
                    if tab_rects.get(i).map_or(false, |r| r.contains(pos)) {
                        self.act(Action::ActivateTab(i));
                        break;
                    }
                }
            }
        }
    }

    fn draw_tabs(&mut self, ui: &mut egui::Ui) {
        let p = self.palette();
        let tab_h = 34.0;
        let count = self.tabs.len().max(1);
        let avail = (ui.available_width() - 40.0).max(80.0);
        let tab_w = (avail / count as f32).min(250.0);

        let mut close_rects: Vec<egui::Rect> = Vec::new();
        let mut tab_rects: Vec<egui::Rect> = Vec::new();

        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = 2.0;
            for i in 0..self.tabs.len() {
                let (rect, resp) = ui.allocate_exact_size(egui::vec2(tab_w, tab_h - 4.0), egui::Sense::click());
                let label = truncate(&tab_title(&self.tabs[i]), (((tab_w - 44.0) / 7.0) as usize).max(4));
                let hovered = resp.hovered();
                let active = i == self.active;
                let fill = if active {
                    p.bg
                } else if hovered {
                    p.panel_alt
                } else {
                    p.panel
                };
                ui.painter().rect(rect, 6.0, fill, egui::Stroke::NONE, egui::StrokeKind::Inside);
                if active {
                    ui.painter().rect(
                        egui::Rect::from_min_max(
                            egui::pos2(rect.min.x + 8.0, rect.max.y - 2.0),
                            egui::pos2(rect.max.x - 8.0, rect.max.y),
                        ),
                        1.0,
                        p.accent,
                        egui::Stroke::NONE,
                        egui::StrokeKind::Inside,
                    );
                }

                let close_rect = egui::Rect::from_center_size(
                    rect.right_center() - egui::vec2(14.0, 0.0),
                    egui::vec2(18.0, 18.0),
                );
                let icon_center = rect.left_center() + egui::vec2(14.0, 0.0);
                if self.tabs[i].loading {
                    ui.put(
                        egui::Rect::from_center_size(icon_center, egui::vec2(16.0, 16.0)),
                        egui::Spinner::new().size(12.0).color(p.accent),
                    );
                } else {
                    let doc_url = self.tabs[i].doc.as_ref().map(|doc| doc.final_url.clone());
                    if let Some(favicon) = doc_url.as_deref().and_then(|url| self.favicon(url)) {
                        let image_rect = egui::Rect::from_center_size(icon_center, egui::vec2(16.0, 16.0));
                        ui.painter().image(favicon, image_rect, egui::Rect::from_min_max(
                            egui::pos2(0.0, 0.0), egui::pos2(1.0, 1.0),
                        ), Color32::WHITE);
                    } else {
                        let letter = tab_title(&self.tabs[i]).chars().next().unwrap_or(' ').to_ascii_uppercase();
                        ui.painter().circle(icon_center, 8.0, p.accent_soft, egui::Stroke::NONE);
                        ui.painter().text(
                            icon_center,
                            egui::Align2::CENTER_CENTER,
                            letter,
                            egui::FontId::proportional(9.0),
                            p.accent,
                        );
                    }
                }
                let mut label_clip = rect;
                label_clip.max.x = close_rect.min.x - 2.0;
                ui.painter().with_clip_rect(label_clip).text(
                    rect.left_center() + egui::vec2(28.0, 0.0),
                    egui::Align2::LEFT_CENTER,
                    label,
                    egui::FontId::proportional(13.0),
                    p.text,
                );

                close_rects.push(close_rect);
                tab_rects.push(rect);
                let pointer = ui.ctx().pointer_hover_pos();
                let close_hovered = pointer.map_or(false, |pos| close_rect.contains(pos));
                if active || close_hovered || hovered {
                    draw_x(ui.painter(), close_rect.center(), p.muted);
                }
            }
            // New-tab button
            let (rect, plus) = ui.allocate_exact_size(egui::vec2(28.0, tab_h - 8.0), egui::Sense::click());
            if plus.hovered() {
                ui.painter()
                    .rect(rect, 6.0, p.panel_alt, egui::Stroke::NONE, egui::StrokeKind::Inside);
            }
            let center = rect.center();
            let color = if plus.hovered() { p.text } else { p.muted };
            ui.painter().line_segment([center + egui::vec2(-6.0, 0.0), center + egui::vec2(6.0, 0.0)], egui::Stroke::new(1.6_f32, color));
            ui.painter().line_segment([center + egui::vec2(0.0, -6.0), center + egui::vec2(0.0, 6.0)], egui::Stroke::new(1.6_f32, color));
            if plus.clicked() {
                self.act(Action::NewTab);
            }
        });

        let pointer = ui.ctx().pointer_hover_pos();
                if ui.input(|i| i.pointer.any_click()) {
                    if let Some(pos) = pointer {
                        for i in 0..self.tabs.len() {
                            if close_rects.get(i).map_or(false, |r| r.contains(pos)) {
                                self.act(Action::CloseTab(i));
                                break;
                            }
                            if tab_rects.get(i).map_or(false, |r| r.contains(pos)) {
                                self.act(Action::ActivateTab(i));
                                break;
                            }
                        }
                    }
                }
            }

    fn draw_toolbar(&mut self, ui: &mut egui::Ui) {
        let p = self.palette();
        let toolbar_loading = self.tabs[self.active].loading;
        let can_back = self.tabs[self.active].index > 0;
        let can_forward = self.tabs[self.active].index + 1 < self.tabs[self.active].stack.len();
        let on_page = self.tabs[self.active].view == View::Browser && self.tabs[self.active].doc.is_some();
        let bookmarked = self.tabs[self.active]
            .doc
            .as_ref()
            .map(|d| self.store.bookmark(&d.url))
            .unwrap_or(false);

        let toolbar_row = ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = 4.0;
            self.icon_button(ui, Icon::Back, 32.0, can_back, Action::Back);
            self.icon_button(ui, Icon::Forward, 32.0, can_forward, Action::Forward);
            self.icon_button(
                ui,
                if toolbar_loading { Icon::Stop } else { Icon::Reload },
                32.0,
                true,
                if toolbar_loading { Action::Stop } else { Action::Reload },
            );
            self.icon_button(ui, Icon::Home, 32.0, true, Action::Home);

            let address_width = (ui.available_width() - 84.0).max(120.0);
            ui.allocate_ui(egui::vec2(address_width, 36.0), |ui| {
                let mut draft = self.tabs[self.active].draft.clone();
                let previous_draft = draft.clone();
                let previous_suggestions = address_suggestions(&self.store, &draft, 6);
                let was_open = self.suggest_open;
                let was_focused = ui.ctx().memory(|memory| memory.has_focus(egui::Id::new("address_bar")));
                let mut dismissed = false;
                if was_open {
                    if ui.input_mut(|i| i.consume_key(egui::Modifiers::NONE, egui::Key::ArrowDown))
                        && !previous_suggestions.is_empty()
                    {
                        self.suggest_pick = Some(self.suggest_pick
                            .map_or(0, |pick| (pick + 1).min(previous_suggestions.len() - 1)));
                    }
                    if ui.input_mut(|i| i.consume_key(egui::Modifiers::NONE, egui::Key::ArrowUp))
                        && !previous_suggestions.is_empty()
                    {
                        self.suggest_pick = Some(self.suggest_pick
                            .map_or(previous_suggestions.len() - 1, |pick| pick.saturating_sub(1)));
                    }
                    if ui.input_mut(|i| i.consume_key(egui::Modifiers::NONE, egui::Key::Escape)) {
                        self.suggest_pick = None;
                        dismissed = true;
                    }
                }
                let address_icon = if self.tabs[self.active].view == View::Browser {
                    self.tabs[self.active].doc.as_ref().and_then(|doc| {
                        match url::Url::parse(&doc.final_url).ok()?.scheme() {
                            "https" => Some((Icon::Lock, p.muted)),
                            "http" => Some((Icon::Info, Color32::from_rgb(208, 155, 67))),
                            _ => None,
                        }
                    })
                } else {
                    None
                };
                let field = text_field(
                    ui,
                    egui::vec2(address_width, 34.0),
                    &mut draft,
                    egui::Id::new("address_bar"),
                    if self.tabs[self.active].view == View::NewTab {
                        "Search or enter address"
                    } else {
                        ""
                    },
                    14.0,
                    address_icon,
                    &p,
                );
                let edited = draft != previous_draft;
                if edited {
                    self.suggest_pick = None;
                }
                let suggestions = address_suggestions(&self.store, &draft, 6);
                let matches_popup = field.has_focus
                    && !draft.trim().is_empty()
                    && draft != self.current_url()
                    && !suggestions.is_empty();
                self.suggest_open = !dismissed
                    && matches_popup
                    && (edited || !was_focused || was_open);
                if !self.suggest_open {
                    self.suggest_pick = None;
                }
                if field.submitted {
                    let target = self.suggest_pick
                        .and_then(|pick| suggestions.get(pick))
                        .map(|(_, url)| url.clone())
                        .unwrap_or_else(|| draft.clone());
                    self.suggest_open = false;
                    self.act(Action::Navigate(target));
                }
                if self.suggest_open {
                    let popup_pos = egui::pos2(field.rect.left(), field.rect.bottom() + 4.0);
                    egui::Area::new(egui::Id::new("address_suggestions"))
                        .order(egui::Order::Foreground)
                        .fixed_pos(popup_pos)
                        .show(ui.ctx(), |ui| {
                            ui.set_min_width(field.rect.width());
                            ui.set_max_width(field.rect.width());
                            egui::Frame::NONE
                                .fill(p.panel)
                                .stroke(egui::Stroke::new(1.0_f32, p.border))
                                .corner_radius(8.0)
                                .inner_margin(8.0)
                                .show(ui, |ui| {
                                    ui.set_min_width(field.rect.width() - 16.0);
                                    ui.set_max_width(field.rect.width() - 16.0);
                                    for (index, (title, url)) in suggestions.iter().enumerate() {
                                        let (rect, response) = ui.allocate_exact_size(
                                            egui::vec2(ui.available_width(), 42.0),
                                            egui::Sense::click(),
                                        );
                                        if response.hovered() || self.suggest_pick == Some(index) {
                                            ui.painter().rect(
                                                rect,
                                                4.0,
                                                p.hover,
                                                egui::Stroke::NONE,
                                                egui::StrokeKind::Inside,
                                            );
                                        }
                                        ui.painter().text(
                                            rect.min + egui::vec2(8.0, 5.0),
                                            egui::Align2::LEFT_TOP,
                                            truncate(title, 100),
                                            egui::FontId::proportional(13.0),
                                            p.text,
                                        );
                                        ui.painter().text(
                                            rect.min + egui::vec2(8.0, 23.0),
                                            egui::Align2::LEFT_TOP,
                                            truncate(url, 120),
                                            egui::FontId::proportional(11.0),
                                            p.muted,
                                        );
                                        if response.clicked() {
                                            self.suggest_open = false;
                                            self.suggest_pick = None;
                                            self.act(Action::Navigate(url.clone()));
                                        }
                                    }
                                });
                        });
                }
                self.tabs[self.active].draft = draft.clone();
                if self.focus_address {
                    self.focus_address = false;
                    ui.memory_mut(|m| m.request_focus(egui::Id::new("address_bar")));
                    self.suggest_open = !draft.trim().is_empty()
                        && draft != self.current_url()
                        && !address_suggestions(&self.store, &draft, 6).is_empty();
                }
            });

            ui.add_space(4.0);
            self.star_button(ui, on_page, bookmarked);
            let (rect, menu) = ui.allocate_exact_size(egui::vec2(32.0, 32.0), egui::Sense::click());
            if menu.hovered() {
                ui.painter()
                    .rect(rect, 6.0, p.panel_alt, egui::Stroke::NONE, egui::StrokeKind::Inside);
            }
            draw_icon(ui.painter(), Icon::Menu, rect.center(), 13.0, p.text);
            if menu.clicked() {
                self.menu_anchor = Some(rect.min);
                self.act(Action::Menu);
            }
        });
        if toolbar_loading {
            let rect = toolbar_row.response.rect;
            let width = rect.width();
            let segment_width = (width * 0.18).min(140.0);
            let phase = (ui.input(|i| i.time) as f32 * 0.55) % 1.0;
            let left = rect.left() + phase * (width - segment_width);
            let segment = egui::Rect::from_min_size(
                egui::pos2(left, rect.bottom() - 2.0),
                egui::vec2(segment_width, 2.0),
            );
            ui.painter().with_clip_rect(rect).rect_filled(segment, 0.0, p.accent);
            ui.ctx().request_repaint();
        }
    }

    fn star_button(&mut self, ui: &mut egui::Ui, enabled: bool, bookmarked: bool) {
        let p = self.palette();
        let (rect, resp) = ui.allocate_exact_size(egui::vec2(32.0, 32.0), egui::Sense::click());
        if resp.hovered() && enabled {
            ui.painter()
                .rect(rect, 6.0, p.panel_alt, egui::Stroke::NONE, egui::StrokeKind::Inside);
        }
        if enabled {
            let color = if bookmarked { p.accent } else { p.muted };
            draw_icon(
                ui.painter(),
                if bookmarked { Icon::StarFilled } else { Icon::Star },
                rect.center(),
                14.0,
                color,
            );
        }
        if resp.clicked() && enabled {
            self.act(Action::ToggleBookmark);
        }
    }

    fn draw_status(&self, ui: &mut egui::Ui) {
        let p = self.palette();
        ui.horizontal(|ui| {
            let status = self.hovered_link.borrow().clone().unwrap_or_else(|| self.status.clone());
            ui.label(egui::RichText::new(status).size(11.5).color(p.muted));
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                let tab = &self.tabs[self.active];
                if tab.private {
                    ui.label(egui::RichText::new("Private").size(11.0).color(p.accent));
                }
                ui.label(egui::RichText::new(format!("{}%", (self.zoom * 100.0).round() as i32)).size(11.0).color(p.muted));
            });
        });
    }

    fn icon_button(&mut self, ui: &mut egui::Ui, icon: Icon, size: f32, enabled: bool, action: Action) {
        let p = self.palette();
        let (rect, resp) = ui.allocate_exact_size(egui::vec2(size, size), egui::Sense::click());
        if resp.hovered() && enabled {
            ui.painter()
                .rect(rect, 6.0, p.panel_alt, egui::Stroke::NONE, egui::StrokeKind::Inside);
        }
        let color = if enabled { p.text } else { p.muted.gamma_multiply(0.45) };
        draw_icon(ui.painter(), icon, rect.center(), 13.0, color);
        if resp.clicked() && enabled && !matches!(action, Action::Nothing) {
            self.act(action);
        }
    }

    fn draw_menu(&mut self, ctx: &egui::Context) {
        let p = self.palette();
        let Some(anchor) = self.menu_anchor else {
            return;
        };
        let pos = anchor + egui::vec2(0.0, 4.0);
        let shown = egui::Window::new("")
            .title_bar(false)
            .resizable(false)
            .collapsible(false)
            .fixed_pos(pos)
            .order(egui::Order::Foreground)
            .show(ctx, |ui| {
                ui.set_min_width(220.0);
                ui.spacing_mut().item_spacing.y = 1.0;
                let frame = egui::Frame::NONE
                    .fill(p.panel)
                    .stroke(egui::Stroke::new(1.0_f32, p.border))
                    .corner_radius(8.0);
                frame.show(ui, |ui| {
                    let items: Vec<(&str, Action)> = vec![
                        ("New tab", Action::NewTab),
                        ("New private tab", Action::NewPrivateTab),
                        ("", Action::Nothing),
                        ("Bookmarks", Action::ShowBookmarks),
                                                ("History", Action::ShowHistory),
                                                ("Settings", Action::ShowSettings),
                                                ("", Action::Nothing),
                        ("About ace", Action::About),
                    ];
                    for (label, action) in items {
                        if label.is_empty() {
                            ui.add_space(3.0);
                            hline(ui.painter(), ui.available_rect_before_wrap(), p.border);
                            ui.add_space(3.0);
                            continue;
                        }
                        let resp = ui.selectable_label(false, egui::RichText::new(label).size(13.0).color(p.text));
                        if resp.clicked() {
                            self.act(action);
                        }
                    }
                    ui.add_space(2.0);
                    ui.label(egui::RichText::new("Appearance").size(11.0).color(p.muted));
                    ui.horizontal(|ui| {
                        if ui.selectable_label(!self.store.dark, "Light").clicked() {
                            self.act(Action::SetDark(false));
                        }
                        if ui.selectable_label(self.store.dark, "Dark").clicked() {
                            self.act(Action::SetDark(true));
                        }
                    });
                    ui.add_space(2.0);
                    if ui.selectable_label(false, "Full screen").clicked() {
                        self.act(Action::FullScreen(true));
                    }
                });
            });
        if let Some(shown) = shown {
            let rect = shown.response.rect;
            let clicked = ctx.input(|i| i.pointer.any_click());
            let inside = ctx
                .input(|i| i.pointer.latest_pos())
                .map_or(false, |pos| rect.contains(pos));
            if clicked && !inside {
                self.menu_open = false;
            }
        }
    }

    fn draw_about(&self, ui: &mut egui::Ui) {
        let p = self.palette();
        ui.label(egui::RichText::new("ace").size(22.0).strong().color(p.text));
        ui.add_space(4.0);
        ui.label(egui::RichText::new("A rebuilt browser, written in Rust with egui.").size(13.0).color(p.text));
        ui.add_space(8.0);
        ui.label(egui::RichText::new(format!("ACE {} beta", env!("CARGO_PKG_VERSION"))).size(12.0).color(p.muted));
        ui.label(egui::RichText::new("Built with Rust and egui.").size(12.0).color(p.muted));
        ui.add_space(8.0);
        ui.label(egui::RichText::new("Tabs, history, bookmarks, search and private tabs").size(12.0).color(p.muted));
        ui.label(egui::RichText::new("are kept on this computer.").size(12.0).color(p.muted));
        ui.add_space(10.0);
        if ui.button("Close").clicked() {
            self.act(Action::CloseAbout);
        }
    }

    fn draw_settings(&mut self, ui: &mut egui::Ui) {
        let p = self.palette();
        egui::ScrollArea::vertical()
            .auto_shrink([false, false])
            .show(ui, |ui| {
                ui.add_space(14.0);
                ui.label(egui::RichText::new("Settings").size(22.0).strong().color(p.text));
                ui.label(egui::RichText::new("These choices are kept on this computer.").size(12.5).color(p.muted));
                ui.add_space(16.0);

                settings_card(ui, &p, "Appearance", |ui| {
                    ui.horizontal(|ui| {
                        if ui.selectable_label(!self.store.dark, "Light").clicked() {
                            self.act(Action::SetDark(false));
                        }
                        if ui.selectable_label(self.store.dark, "Dark").clicked() {
                            self.act(Action::SetDark(true));
                        }
                    });
                });

                settings_card(ui, &p, "Zoom", |ui| {
                    ui.horizontal(|ui| {
                        if ui.add_sized([30.0, 26.0], egui::Button::new("−")).clicked() {
                            self.act(Action::SetZoom(m::zoom_apply(self.zoom, -1)));
                        }
                        ui.add_sized(
                            [52.0, 26.0],
                            egui::Label::new(
                                egui::RichText::new(format!("{}%", (self.zoom * 100.0).round() as i32)).size(14.0),
                            ),
                        );
                        if ui.add_sized([30.0, 26.0], egui::Button::new("+")).clicked() {
                            self.act(Action::SetZoom(m::zoom_apply(self.zoom, 1)));
                        }
                        ui.add_space(6.0);
                        if ui.button("Reset").clicked() {
                            self.act(Action::SetZoom(m::ZOOM_DEFAULT as f32));
                        }
                    });
                });

                settings_card(ui, &p, "Tabs", |ui| {
                    let mut vertical = self.store.vertical_tabs;
                    if ui.checkbox(&mut vertical, "Vertical tabs on the left").changed() {
                        self.act(Action::ToggleVerticalTabs);
                    }
                });

                settings_card(ui, &p, "Saved on this computer", |ui| {
                    ui.label(
                        egui::RichText::new(format!(
                            "{} history entries and {} bookmarks",
                            self.store.history.len(),
                            self.store.bookmarks.len()
                        ))
                        .size(12.5)
                        .color(p.muted),
                    );
                    ui.label(
                        egui::RichText::new(format!(
                            "History view: {} days · page limit: {} blocks / {} bytes · session history: {}",
                            m::HISTORY_FEED_DAYS,
                            m::PAGE_MAX_BLOCKS,
                            m::PAGE_MAX_BYTES,
                            m::SESSION_HISTORY_MAX_ENTRIES
                        ))
                        .size(11.5)
                        .color(p.muted),
                    );
                    ui.add_space(8.0);
                    ui.horizontal(|ui| {
                        if ui.button("Clear history").clicked() {
                            self.store.clear_history();
                            store::save(&self.store);
                            self.status = "History cleared".to_string();
                        }
                        if ui.button("Clear bookmarks").clicked() {
                            self.store.clear_bookmarks();
                            store::save(&self.store);
                            self.status = "Bookmarks cleared".to_string();
                        }
                    });
                });

                ui.add_space(4.0);
                if ui.button("Back to the page").clicked() {
                    self.act(Action::Home);
                }
            });
    }

    fn draw_content(&mut self, ui: &mut egui::Ui) {
        let index = self.active;
        match self.tabs[index].view {
            View::NewTab => self.draw_new_tab(ui),
            View::History => centered_column(ui, 820.0, |ui| self.draw_history(ui)),
            View::Bookmarks => centered_column(ui, 820.0, |ui| self.draw_bookmarks(ui)),
            View::Settings => centered_column(ui, 640.0, |ui| self.draw_settings(ui)),
                        View::Browser => {
                if self.tabs[index].loading {
                    self.draw_loading(ui);
                } else if let Some(err) = self.tabs[index].error.clone() {
                    self.draw_error(ui, &err);
                } else if let Some(doc) = self.tabs[index].doc.as_ref() {
                    let mut close_find = false;
                    let p = self.palette();
                    if let Some(f) = self.find.as_mut() {
                        f.hits = Self::compute_hits(doc, &f.query);
                        if f.hits.is_empty() {
                            f.current = 0;
                        } else if f.current >= f.hits.len() {
                            f.current = 0;
                        }
                        if let Some(action) = Self::draw_find_bar_ui(ui, p, f, doc) {
                            match action {
                                FindAction::Next => {
                                    let n = f.hits.len() as isize;
                                    f.current = ((f.current as isize + 1).rem_euclid(n)) as usize;
                                }
                                FindAction::Prev => {
                                    let n = f.hits.len() as isize;
                                    f.current = ((f.current as isize - 1).rem_euclid(n)) as usize;
                                }
                                FindAction::Close => close_find = true,
                            }
                        }
                    }
                    if close_find {
                        self.find = None;
                    }
                    let hits: Vec<(usize, usize)> =
                        self.find.as_ref().map(|f| f.hits.clone()).unwrap_or_default();
                    let current = self.find.as_ref().map(|f| f.current).unwrap_or(0);
                    let find_on = self.find.is_some();
                    self.draw_page(ui, doc, &hits, current, find_on);
                } else {
                    self.draw_new_tab(ui);
                }
            }
        }
    }

    fn draw_new_tab(&mut self, ui: &mut egui::Ui) {
        let p = self.palette();
        let width = ui.available_width();
        let height = ui.available_height();
        let mut draft = self.tabs[self.active].draft.clone();

        ui.vertical_centered(|ui| {
            ui.add_space((height * 0.18).min(120.0));
            let (rect, _) = ui.allocate_exact_size(egui::vec2(64.0, 64.0), egui::Sense::hover());
            ui.painter()
                .circle(rect.center(), 30.0, p.accent, egui::Stroke::NONE);
            ui.painter()
                .circle(rect.center(), 22.0, p.bg, egui::Stroke::NONE);
            ui.painter().text(
                rect.center(),
                egui::Align2::CENTER_CENTER,
                "A",
                egui::FontId::proportional(30.0),
                p.accent,
            );

            ui.add_space(10.0);
            ui.label(egui::RichText::new("ace").size(30.0).strong().color(p.text));
            ui.label(egui::RichText::new("A rebuilt browser, written in Rust.").size(14.0).color(p.muted));
            ui.add_space(22.0);

            let field_width = (width - 80.0).min(620.0).max(240.0);
            let submit = text_field(
                ui,
                egui::vec2(field_width, 46.0),
                &mut draft,
                egui::Id::new("newtab_search"),
                "Search or enter address",
                16.0,
                None,
                &p,
            );
            if submit.submitted {
                            let text = draft.clone();
                            self.act(Action::Navigate(text));
                        }

                        ui.add_space(14.0);
                        let link_w = 110.0;
                        let link_gap = 8.0;
                        let row_w = link_w * 3.0 + link_gap * 2.0;
                        ui.horizontal(|ui| {
                            ui.add_space(((ui.available_width() - row_w) * 0.5).max(0.0));
                            ui.spacing_mut().item_spacing.x = link_gap;
                            for (label, action) in [
                                ("History", Action::ShowHistory),
                                ("Bookmarks", Action::ShowBookmarks),
                                ("Settings", Action::ShowSettings),
                            ] {
                                if ui.add_sized([link_w, 30.0], egui::Button::new(label)).clicked() {
                                    self.act(action);
                                }
                            }
                        });
                        ui.add_space(12.0);
                        ui.label(egui::RichText::new("Quick links").size(12.0).color(p.muted));
            ui.add_space(8.0);

            let columns = 3;
            let gap = 10.0;
            let tile_w = ((field_width - gap * (columns - 1) as f32) / columns as f32).min(190.0);
            let tile_h = 78.0;
            let grid_w = tile_w * columns as f32 + gap * (columns - 1) as f32;
            let rows = 2;
            for row in 0..rows {
                ui.horizontal(|ui| {
                    ui.add_space(((ui.available_width() - grid_w) * 0.5).max(0.0));
                    ui.spacing_mut().item_spacing.x = gap;
                    for col in 0..columns {
                        let index = row * columns + col;
                        if index >= QUICK_LINKS.len() {
                            ui.allocate_exact_size(egui::vec2(tile_w, tile_h), egui::Sense::hover());
                            continue;
                        }
                        let (rect, resp) = ui.allocate_exact_size(egui::vec2(tile_w, tile_h), egui::Sense::click());
                        let fill = if resp.hovered() { p.panel_alt } else { p.card };
                        ui.painter().rect(rect, 10.0, fill, egui::Stroke::new(1.0_f32, p.border), egui::StrokeKind::Inside);
                        let (name, url) = QUICK_LINKS[index];
                        let center = rect.center() + egui::vec2(0.0, -14.0);
                        ui.painter().circle(center, 18.0, p.accent_soft, egui::Stroke::NONE);
                        ui.painter().text(
                            center,
                            egui::Align2::CENTER_CENTER,
                            name.chars().next().unwrap_or(' ').to_string(),
                            egui::FontId::proportional(15.0),
                            p.accent,
                        );
                        ui.painter().text(
                            rect.center() + egui::vec2(0.0, 14.0),
                            egui::Align2::CENTER_CENTER,
                            truncate(name, 16),
                            egui::FontId::proportional(13.0),
                            p.text,
                        );
                        let _ = url;
                        if resp.clicked() {
                            self.act(Action::NavigateNewTab(url.to_string()));
                        }
                    }
                });
                if row + 1 < rows {
                    ui.add_space(gap);
                }
            }
            ui.add_space(24.0);
            ui.label(
                egui::RichText::new("History, bookmarks and settings are saved on this computer.")
                    .size(11.5)
                    .color(p.muted),
            );
        });
        self.tabs[self.active].draft = draft;
    }

fn block_text(block: &Block) -> String {
    match block {
        Block::Heading { spans, .. }
        | Block::Para(spans)
        | Block::ListItem(spans)
        | Block::Quote(spans) => spans.iter().map(|s| s.text.as_str()).collect(),
        Block::Code(text) => text.clone(),
        Block::Image { alt, .. } => alt.clone(),
        Block::Table { rows, .. } => rows.iter()
            .flat_map(|row| row.iter())
            .flat_map(|cell| cell.iter())
            .map(|span| span.text.as_str())
            .collect::<Vec<_>>()
            .join(" "),
        Block::Line => String::new(),
    }
}

fn render_image_fallback(ui: &mut egui::Ui, alt: &str, p: &Palette) {
    let text = format!("Image: {}", truncate(alt, 60));
    let font = egui::FontId::proportional(12.0);
    let text_width = ui.fonts(|fonts| fonts.layout(text.clone(), font.clone(), p.muted, f32::MAX).size().x);
    let width = (text_width + 24.0).min(ui.available_width());
    let rect = ui.allocate_exact_size(egui::vec2(width, 28.0), egui::Sense::hover()).0;
    ui.painter().rect(
        rect,
        6.0,
        p.code_bg,
        egui::Stroke::new(1.0_f32, p.border),
        egui::StrokeKind::Inside,
    );
    ui.painter().text(
        rect.left_center() + egui::vec2(12.0, 0.0),
        egui::Align2::LEFT_CENTER,
        text,
        font,
        p.muted,
    );
    ui.add_space(6.0);
}

fn compute_hits(doc: &PageDoc, query: &str) -> Vec<(usize, usize)> {
    let q = query.to_lowercase();
    let mut out = Vec::new();
    if q.is_empty() {
        return out;
    }
    for (bi, block) in doc.blocks.iter().enumerate() {
        let text = Self::block_text(block).to_lowercase();
        let mut start = 0;
        while let Some(rel) = text[start..].find(&q) {
            let pos = start + rel;
            out.push((bi, pos));
            start = pos + q.len();
        }
    }
    out
}

fn draw_find_bar_ui(
    ui: &mut egui::Ui,
    p: Palette,
    f: &mut FindBar,
    doc: &PageDoc,
) -> Option<FindAction> {
    let mut query = f.query.clone();
    let mut action: Option<FindAction> = None;
    ui.horizontal(|ui| {
        ui.label(egui::RichText::new("Find").size(12.0).color(p.muted));
        let resp = ui.add(
            egui::TextEdit::singleline(&mut query)
                .id(egui::Id::new("find_input"))
                .hint_text("Find in page")
                .desired_width(320.0),
        );
        if resp.lost_focus() && ui.input(|i| i.key_pressed(egui::Key::Enter)) {
            action = Some(if ui.input(|i| i.modifiers.shift) {
                FindAction::Prev
            } else {
                FindAction::Next
            });
        }
        let count = f.hits.len();
        let current = f.current;
        ui.label(
            egui::RichText::new(if count == 0 {
                "No matches".to_string()
            } else {
                format!("{} / {}", current + 1, count)
            })
            .size(12.0)
            .color(p.muted),
        );
        if ui.button("↑").clicked() {
            action = Some(FindAction::Prev);
        }
        if ui.button("↓").clicked() {
            action = Some(FindAction::Next);
        }
        if ui.button("Close").clicked() {
            action = Some(FindAction::Close);
        }
    });
    if query != f.query {
        f.query = query;
        f.hits = Self::compute_hits(doc, &f.query);
                f.current = 0;
    }
    action
}

    fn find_step(&mut self, delta: isize) {
        if let Some(f) = self.find.as_mut() {
            if f.hits.is_empty() {
                return;
            }
            let n = f.hits.len() as isize;
            f.current = ((f.current as isize + delta).rem_euclid(n)) as usize;
        }
    }

    fn draw_page(
        &self,
        ui: &mut egui::Ui,
        doc: &PageDoc,
        hits: &[(usize, usize)],
        current: usize,
        find_on: bool,
    ) {
        let p = self.palette();
        let zoom = self.zoom;
        let _ = find_on;
        egui::ScrollArea::vertical()
            .auto_shrink([false, false])
            .show(ui, |ui| {
                ui.add_space(8.0);
                centered_column(ui, 840.0, |ui| {
                    // Header
                    ui.horizontal(|ui| {
                        let (rect, resp) = ui.allocate_exact_size(egui::vec2(30.0, 30.0), egui::Sense::hover());
                        let letter = doc
                            .title
                            .chars()
                            .next()
                            .unwrap_or(' ')
                            .to_ascii_uppercase()
                            .to_string();
                        if let Some(favicon) = self.favicon(&doc.final_url) {
                            let image_rect = egui::Rect::from_center_size(rect.center(), egui::vec2(22.0, 22.0));
                            ui.painter().image(favicon, image_rect, egui::Rect::from_min_max(
                                egui::pos2(0.0, 0.0), egui::pos2(1.0, 1.0),
                            ), Color32::WHITE);
                        } else {
                            ui.painter().circle(rect.center(), 14.0, p.accent_soft, egui::Stroke::NONE);
                            ui.painter().text(
                                rect.center(),
                                egui::Align2::CENTER_CENTER,
                                letter,
                                egui::FontId::proportional(15.0),
                                p.accent,
                            );
                        }
                        let _ = resp;
                        ui.add_space(8.0);
                        ui.vertical(|ui| {
                            ui.label(egui::RichText::new(truncate(&doc.title, 160)).size(16.0 * zoom).strong().color(p.text));
                            ui.label(
                                egui::RichText::new(page::short_url(&doc.final_url))
                                    .size(11.0 * zoom)
                                    .color(p.muted),
                            );
                        });
                    });
                    ui.add_space(6.0);
                    hline(ui.painter(), ui.available_rect_before_wrap(), p.border);
                    ui.add_space(10.0);

                    if let Some(results) = &doc.search {
                        for (i, result) in results.iter().enumerate() {
                            ui.add_space(4.0);
                            ui.label(
                                egui::RichText::new(format!("{}. {}", i + 1, result.title))
                                    .size(16.0 * zoom)
                                    .strong()
                                    .color(p.link),
                            );
                            let href = result.url.clone();
                            let resp = ui.add(
                                egui::Label::new(egui::RichText::new(&result.url)
                                    .size(11.5 * zoom)
                                    .color(p.muted))
                                    .sense(egui::Sense::click()),
                            );
                            if resp.clicked() {
                                self.act(Action::Navigate(href));
                            }
                            if !result.snippet.is_empty() {
                                ui.label(
                                    egui::RichText::new(&result.snippet)
                                        .size(13.0 * zoom)
                                        .color(p.text),
                                );
                            }
                            ui.add_space(8.0);
                        }
                    } else if let Some(binary) = &doc.binary {
                        ui.vertical_centered(|ui| {
                            ui.add_space(40.0);
                            ui.label(
                                egui::RichText::new("This file is not a web page")
                                    .size(18.0)
                                    .strong()
                                    .color(p.text),
                            );
                            ui.add_space(6.0);
                            ui.label(
                                egui::RichText::new(format!(
                                    "{} — {} bytes",
                                    if binary.content_type.is_empty() {
                                        "binary file".to_string()
                                    } else {
                                        binary.content_type.clone()
                                    },
                                    binary.len
                                ))
                                .size(13.0)
                                .color(p.muted),
                            );
                            ui.add_space(16.0);
                            ui.label(
                                egui::RichText::new(page::short_url(&doc.url))
                                    .size(11.5)
                                    .color(p.link),
                            );
                        });
                    } else {
                        for (bi, block) in doc.blocks.iter().enumerate() {
                            self.render_block(ui, block, zoom);
                            if let Some(pos) = hits.iter().position(|(b, _)| *b == bi) {
                                let r = ui.min_rect();
                                let on = pos == current % hits.len().max(1);
                                ui.painter().rect(
                                    r,
                                    3.0,
                                    if on { p.find_current_bg } else { p.find_bg },
                                    egui::Stroke::NONE,
                                    egui::StrokeKind::Inside,
                                );
                            }
                        }
                        ui.add_space(18.0);
                        hline(ui.painter(), ui.available_rect_before_wrap(), p.border);
                        ui.label(
                            egui::RichText::new("End of page")
                                .size(11.0)
                                .color(p.muted),
                        );
                    }
                });
            });
    }

    fn render_block(&self, ui: &mut egui::Ui, block: &Block, zoom: f32) {
        let p = self.palette();
        match block {
            Block::Heading { level, spans } => {
                let size = match level {
                    1 => 22.0,
                    2 => 19.0,
                    3 => 17.0,
                    _ => 15.5,
                } * zoom;
                ui.add_space(12.0);
                self.render_spans(ui, spans, size, p.text, p.link, true);
                ui.add_space(4.0);
            }
            Block::Para(spans) => {
                ui.add_space(2.0);
                self.render_spans(ui, spans, 14.5 * zoom, p.text, p.link, false);
                ui.add_space(7.0);
            }
            Block::ListItem(spans) => {
                ui.horizontal(|ui| {
                    ui.spacing_mut().item_spacing.x = 6.0;
                    ui.label(egui::RichText::new("•").size(14.0 * zoom).color(p.accent));
                    self.render_spans(ui, spans, 14.5 * zoom, p.text, p.link, false);
                });
                ui.add_space(3.0);
            }
            Block::Code(text) => {
                ui.add_space(4.0);
                let body = format!("{}\n", text.trim_end());
                let font = egui::FontId::monospace((13.0 * zoom).max(9.0));
                let galley = ui.fonts(|fonts| fonts.layout(body.clone(), font.clone(), p.text, f32::MAX));
                let size = egui::vec2(galley.size().x + 20.0, galley.size().y + 14.0);
                let rect = ui.allocate_exact_size(size, egui::Sense::hover()).0;
                ui.painter()
                    .rect(rect, 6.0, p.code_bg, egui::Stroke::NONE, egui::StrokeKind::Inside);
                ui.painter().text(
                    rect.min + egui::vec2(10.0, 7.0),
                    egui::Align2::LEFT_TOP,
                    body,
                    font,
                    p.text,
                );
                ui.add_space(6.0);
            }
            Block::Quote(spans) => {
                ui.add_space(4.0);
                ui.horizontal(|ui| {
                    ui.spacing_mut().item_spacing.x = 8.0;
                    ui.painter()
                        .rect(egui::Rect::from_min_size(ui.next_widget_position(), egui::vec2(3.0, 18.0)), 1.0, p.accent, egui::Stroke::NONE, egui::StrokeKind::Inside);
                    ui.vertical(|ui| {
                        self.render_spans(ui, spans, 14.0 * zoom, p.muted, p.link, false);
                    });
                });
                ui.add_space(6.0);
            }
            Block::Image { alt, src } => {
                if let Some(url) = src {
                    self.request_image(url.clone(), self.tabs[self.active].private);
                    let ready = {
                        let images = self.images.borrow();
                        match images.get(url) {
                            Some(ImageState::Ready(texture, size)) => Some((texture.clone(), *size)),
                            _ => None,
                        }
                    };
                    if let Some((texture, size)) = ready {
                        let width = (size.x * zoom).min(ui.available_width());
                        let height = width * size.y / size.x;
                        if width < 4.0 || height < 4.0 {
                            return;
                        }
                        ui.add_space(6.0);
                        ui.add(egui::Image::new((texture.id(), egui::vec2(width, height))));
                        ui.add_space(6.0);
                        return;
                    }
                    let loading = self.images.borrow().get(url)
                        .map_or(true, |state| matches!(state, ImageState::Loading));
                    if !loading {
                        Self::render_image_fallback(ui, alt, &p);
                        return;
                    }
                    let rect = ui.allocate_exact_size(
                        egui::vec2(ui.available_width(), 80.0),
                        egui::Sense::hover(),
                    ).0;
                    ui.painter().rect(rect, 6.0, p.code_bg, egui::Stroke::new(1.0_f32, p.border), egui::StrokeKind::Inside);
                    ui.painter().text(
                        rect.center(),
                        egui::Align2::CENTER_CENTER,
                        "Loading image…",
                        egui::FontId::proportional(13.0),
                        p.muted,
                    );
                    ui.add_space(6.0);
                } else {
                    Self::render_image_fallback(ui, alt, &p);
                }
            }
            Block::Table { rows, header } => {
                if rows.is_empty() {
                    return;
                }
                let columns = rows.iter().map(Vec::len).max().unwrap_or(0).max(1);
                let column_width = (ui.available_width() / columns as f32).max(90.0);
                ui.add_space(4.0);
                egui::Frame::NONE
                    .fill(p.card)
                    .stroke(egui::Stroke::new(1.0_f32, p.border))
                    .corner_radius(8.0)
                    .inner_margin(8.0)
                    .show(ui, |ui| {
                        egui::ScrollArea::horizontal()
                            .id_salt(block as *const Block)
                            .auto_shrink([false, true])
                            .show(ui, |ui| {
                                for (row_index, row) in rows.iter().enumerate() {
                                    let bg = ui.painter().add(egui::Shape::Noop);
                                    let row_layout = ui.horizontal_top(|ui| {
                                        for column in 0..columns {
                                            ui.allocate_ui_with_layout(
                                                egui::vec2(column_width, 0.0),
                                                egui::Layout::top_down(egui::Align::Min),
                                                |ui| {
                                                    ui.set_width(column_width - 8.0);
                                                    if let Some(cell) = row.get(column) {
                                                        self.render_spans(
                                                            ui,
                                                            cell,
                                                            12.5 * zoom,
                                                            p.text,
                                                            p.link,
                                                            *header && row_index == 0,
                                                        );
                                                    }
                                                },
                                            );
                                        }
                                    });
                                    let stripe = if *header && row_index == 0 {
                                        Some(p.panel_alt)
                                    } else if row_index % 2 == 1 {
                                        Some(p.hover)
                                    } else {
                                        None
                                    };
                                    if let Some(stripe) = stripe {
                                        ui.painter().set(
                                            bg,
                                            egui::Shape::rect_filled(
                                                row_layout.response.rect.expand2(egui::vec2(4.0, 2.0)),
                                                4.0,
                                                stripe,
                                            ),
                                        );
                                    }
                                    if row_index + 1 < rows.len() {
                                        ui.add_space(2.0);
                                    }
                                }
                            });
                    });
                ui.add_space(8.0);
            }
            Block::Line => ui.add_space(6.0),
        }
    }

    fn render_spans(
        &self,
        ui: &mut egui::Ui,
        spans: &[Span],
        size: f32,
        color: Color32,
        link: Color32,
        bold: bool,
    ) {
        if spans.is_empty() {
            return;
        }
        ui.horizontal_wrapped(|ui| {
            ui.spacing_mut().item_spacing = egui::vec2(0.0, 0.0);
            for span in spans {
                if let Some(href) = &span.href {
                    let href = href.clone();
                    let text = span.text.clone();
                    let resp = ui.add(
                        egui::Label::new(rich(text, size, link, bold).underline())
                            .sense(egui::Sense::click()),
                    );
                    if resp.hovered() {
                        ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand);
                        *self.hovered_link.borrow_mut() = Some(href.clone());
                    }
                    if resp.clicked() {
                        if ui.input(|i| i.modifiers.command) || resp.middle_clicked() {
                            self.act(Action::NavigateNewTab(href));
                        } else {
                            self.act(Action::Navigate(href));
                        }
                    }
                } else {
                    ui.label(rich(span.text.clone(), size, color, bold));
                }
            }
        });
    }

    fn draw_loading(&self, ui: &mut egui::Ui) {
        let p = self.palette();
        ui.vertical_centered(|ui| {
            ui.add_space(120.0);
            ui.label(egui::RichText::new("Loading…").size(16.0).color(p.muted));
            ui.add_space(10.0);
            let (rect, _) = ui.allocate_exact_size(egui::vec2(180.0, 4.0), egui::Sense::hover());
            let t = ui.input(|i| i.time) as f32;
            let x0 = ((t * 0.8) % 1.6) * rect.width();
            ui.painter()
                .rect(rect, 2.0, p.panel_alt, egui::Stroke::NONE, egui::StrokeKind::Inside);
            ui.painter().rect(
                egui::Rect::from_min_size(
                    rect.min + egui::vec2(x0, 0.0),
                    egui::vec2((rect.width() * 0.4).max(20.0), 4.0),
                ),
                2.0,
                p.accent,
                egui::Stroke::NONE,
                egui::StrokeKind::Inside,
            );
            ui.add_space(10.0);
            ui.label(
                egui::RichText::new(page::short_url(&self.current_url()))
                    .size(11.5)
                    .color(p.muted),
            );
        });
    }

    fn draw_error(&self, ui: &mut egui::Ui, error: &str) {
        let p = self.palette();
        ui.vertical_centered(|ui| {
            ui.add_space(100.0);
            ui.label(egui::RichText::new("This page could not be opened").size(19.0).strong().color(p.text));
            ui.add_space(8.0);
            ui.label(egui::RichText::new(error).size(13.5).color(p.muted));
            ui.add_space(14.0);
            ui.horizontal(|ui| {
                if ui.button("Try again").clicked() {
                    self.act(Action::Reload);
                }
                if ui.button("Go to a new tab").clicked() {
                    self.act(Action::Home);
                }
            });
        });
    }

    fn draw_history(&mut self, ui: &mut egui::Ui) {
            let p = self.palette();
            ui.vertical_centered(|ui| {
                ui.add_space(20.0);
                ui.label(egui::RichText::new("History").size(22.0).strong().color(p.text));
                ui.add_space(2.0);
                ui.label(
                    egui::RichText::new("Pages you have opened in this browser.")
                        .size(12.5)
                        .color(p.muted),
                );
                ui.add_space(10.0);
            });

            let field_width = (ui.available_width() - 136.0).max(220.0);
            ui.horizontal(|ui| {
                let mut query = self.history_query.clone();
                let _ = text_field(
                    ui,
                    egui::vec2(field_width, 32.0),
                    &mut query,
                    egui::Id::new("history_search"),
                    "Search history",
                    13.0,
                    None,
                    &p,
                );
                self.history_query = query;
                if ui
                    .add_sized([124.0, 32.0], egui::Button::new("Clear history"))
                    .clicked()
                {
                    self.act(Action::ClearHistory);
                }
            });
            ui.add_space(6.0);

            let cutoff = store::Store::history_cutoff(m::HISTORY_FEED_DAYS, store::now_unix());
            let query = self.history_query.to_lowercase();
            let items: Vec<(String, String, u64)> = self
                .store
                .history
                .iter()
                .filter(|e| e.time >= cutoff)
                .filter(|e| {
                    query.is_empty()
                        || e.url.to_lowercase().contains(&query)
                        || e.title.to_lowercase().contains(&query)
                })
                .map(|e| (e.url.clone(), e.title.clone(), e.time))
                .collect();

            if items.is_empty() {
                ui.vertical_centered(|ui| {
                    ui.add_space(18.0);
                    let message = if self.history_query.is_empty() {
                        "Nothing here yet."
                    } else {
                        "No history entry matches that search."
                    };
                    ui.label(egui::RichText::new(message).size(14.0).color(p.muted));
                });
                return;
            }

            egui::ScrollArea::vertical()
                .auto_shrink([false, false])
                .show(ui, |ui| {
                    let width = ui.available_width();
                    let mut last_day: Option<i64> = None;
                    for (url, title, time) in items {
                        let day = store::day_index(time);
                        if last_day != Some(day) {
                            ui.add_space(8.0);
                            ui.label(
                                egui::RichText::new(history_day_label(time, day))
                                    .size(12.0)
                                    .strong()
                                    .color(p.accent),
                            );
                            ui.add_space(2.0);
                            hline(ui.painter(), ui.available_rect_before_wrap(), p.border);
                            ui.add_space(4.0);
                            last_day = Some(day);
                        }
                        let (rect, resp) =
                            ui.allocate_exact_size(egui::vec2(width, 44.0), egui::Sense::click());
                        if resp.hovered() {
                            ui.painter()
                                .rect(rect, 6.0, p.panel_alt, egui::Stroke::NONE, egui::StrokeKind::Inside);
                        }
                        ui.painter().text(
                            rect.min + egui::vec2(12.0, 8.0),
                            egui::Align2::LEFT_TOP,
                            truncate(&row_text(&title, &page::short_url(&url)), 120),
                            egui::FontId::proportional(14.0),
                            p.text,
                        );
                        ui.painter().text(
                            rect.min + egui::vec2(12.0, 26.0),
                            egui::Align2::LEFT_TOP,
                            truncate(
                                                            &format!(
                                                                "{}  ·  {}",
                                                                page::short_url(&url),
                                                                store::format_time(time)
                                                            ),
                                                            120,
                                                        ),
                            egui::FontId::proportional(11.0),
                            p.muted,
                        );
                        if resp.clicked() {
                            self.act(Action::Navigate(url.clone()));
                        }
                    }
                });
        }

        fn draw_bookmarks(&mut self, ui: &mut egui::Ui) {
            let p = self.palette();
            ui.vertical_centered(|ui| {
                ui.add_space(20.0);
                ui.label(egui::RichText::new("Bookmarks").size(22.0).strong().color(p.text));
                ui.add_space(2.0);
                ui.label(
                    egui::RichText::new("Pages you saved for later.")
                        .size(12.5)
                        .color(p.muted),
                );
                ui.add_space(10.0);
            });

            let field_width = (ui.available_width() - 292.0).max(220.0);
            ui.horizontal(|ui| {
                let mut query = self.bookmark_query.clone();
                let _ = text_field(
                    ui,
                    egui::vec2(field_width, 32.0),
                    &mut query,
                    egui::Id::new("bookmark_search"),
                    "Search bookmarks",
                    13.0,
                    None,
                    &p,
                );
                self.bookmark_query = query;
                if ui
                    .add_sized([136.0, 32.0], egui::Button::new("Add current page"))
                    .clicked()
                {
                    let index = self.active;
                    let (url, title) = match &self.tabs[index].doc {
                        Some(doc) if !doc.url.is_empty() && !doc.url.starts_with("about:") => (
                            doc.url.clone(),
                            if doc.title.is_empty() {
                                page::short_url(&doc.url)
                            } else {
                                doc.title.clone()
                            },
                        ),
                        _ => (String::new(), String::new()),
                    };
                    if url.is_empty() {
                        self.status = "Open a page first".to_string();
                    } else if self.store.bookmark(&url) {
                        self.status = "Already bookmarked".to_string();
                    } else {
                        self.store.add_bookmark(url, title);
                        store::save(&self.store);
                        self.status = "Bookmark added".to_string();
                    }
                }
                if ui
                    .add_sized([136.0, 32.0], egui::Button::new("Clear bookmarks"))
                    .clicked()
                {
                    self.store.clear_bookmarks();
                    store::save(&self.store);
                    self.status = "Bookmarks cleared".to_string();
                }
            });
            ui.add_space(8.0);

            let query = self.bookmark_query.to_lowercase();
            let items: Vec<(usize, String, String)> = self
                .store
                .bookmarks
                .iter()
                .enumerate()
                .filter(|(_, b)| {
                    query.is_empty()
                        || b.url.to_lowercase().contains(&query)
                        || b.title.to_lowercase().contains(&query)
                })
                .map(|(i, b)| (i, b.url.clone(), b.title.clone()))
                .collect();

            if items.is_empty() {
                ui.vertical_centered(|ui| {
                    ui.add_space(18.0);
                    let message = if self.bookmark_query.is_empty() {
                        "No bookmarks yet. Press the star in the address bar to save a page."
                    } else {
                        "No bookmark matches that search."
                    };
                    ui.label(egui::RichText::new(message).size(13.0).color(p.muted));
                });
                return;
            }

            egui::ScrollArea::vertical()
                .auto_shrink([false, false])
                .show(ui, |ui| {
                    let width = ui.available_width();
                    for (index, url, title) in items {
                        let (rect, resp) =
                            ui.allocate_exact_size(egui::vec2(width, 48.0), egui::Sense::click());
                        if resp.hovered() {
                            ui.painter()
                                .rect(rect, 6.0, p.panel_alt, egui::Stroke::NONE, egui::StrokeKind::Inside);
                        }
                        ui.painter().circle(
                            rect.min + egui::vec2(22.0, 24.0),
                            8.0,
                            p.accent_soft,
                            egui::Stroke::NONE,
                        );
                        ui.painter().text(
                            rect.min + egui::vec2(40.0, 11.0),
                            egui::Align2::LEFT_TOP,
                            truncate(&row_text(&title, &page::short_url(&url)), 100),
                            egui::FontId::proportional(14.0),
                            p.text,
                        );
                        ui.painter().text(
                            rect.min + egui::vec2(40.0, 30.0),
                            egui::Align2::LEFT_TOP,
                            truncate(&page::short_url(&url), 100),
                            egui::FontId::proportional(11.0),
                            p.muted,
                        );

                        let remove_rect = egui::Rect::from_min_size(
                            rect.max - egui::vec2(46.0, 10.0),
                            egui::vec2(34.0, 28.0),
                        );
                        let pointer = ui.ctx().pointer_hover_pos();
                        let remove_hovered = pointer.map_or(false, |pos| remove_rect.contains(pos));
                        if remove_hovered {
                            ui.painter()
                                .rect(remove_rect, 6.0, p.panel_alt, egui::Stroke::NONE, egui::StrokeKind::Inside);
                            draw_x(ui.painter(), remove_rect.center(), p.text);
                        } else {
                            ui.painter()
                                .text(remove_rect.center(), egui::Align2::CENTER_CENTER, "✕", egui::FontId::proportional(14.0), p.muted);
                        }
                        if remove_hovered && ui.input(|i| i.pointer.any_click()) {
                            self.act(Action::RemoveBookmark(index));
                        } else if resp.clicked() {
                            self.act(Action::Navigate(url));
                        }
                    }
                });
        }
    }

fn history_day_label(time: u64, day: i64) -> String {
    let now_day = store::day_index(store::now_unix());
    match now_day - day {
        0 => "Today".to_string(),
        1 => "Yesterday".to_string(),
        _ => store::format_day(time),
    }
}

fn tab_title(tab: &Tab) -> String {
    if let Some(doc) = &tab.doc {
        if !doc.title.is_empty() {
            return doc.title.clone();
        }
        return page::short_url(&doc.url);
    }
    match tab.view {
        View::NewTab => "New tab".to_string(),
        View::History => "History".to_string(),
        View::Bookmarks => "Bookmarks".to_string(),
                View::Settings => "Settings".to_string(),
                View::Browser => tab.stack.get(tab.index).cloned().unwrap_or_else(|| "New tab".to_string()),
    }
}

fn truncate(text: &str, max_chars: usize) -> String {
    if text.chars().count() <= max_chars {
        return text.to_string();
    }
    let mut out: String = text.chars().take(max_chars.saturating_sub(1)).collect();
    out.push('…');
    out
}

fn resolve_target(input: &str) -> Result<String, String> {
    let text = input.trim();
    if text.is_empty() {
        return Err(String::new());
    }
    if text.starts_with("about:") || text.contains("://") {
        return Ok(text.to_string());
    }
    if let Ok(url) = url::Url::parse(text) {
        if matches!(url.scheme(), "http" | "https" | "about") {
            return Ok(text.to_string());
        }
    }
    if is_localhost_or_ip_target(text) {
        if let Ok(ip) = text.parse::<std::net::Ipv6Addr>() { return Ok(format!("http://[{ip}]")); }
        return Ok(format!("http://{text}"));
    }
    let host_end = text.find(['/', '?', '#']).unwrap_or(text.len());
    if looks_like_host(&text[..host_end]) {
        return Ok(format!("https://{text}"));
    }
    Err(text.to_string())
}

fn is_localhost_or_ip_target(text: &str) -> bool {
    if text.parse::<std::net::IpAddr>().is_ok() { return true; }
    let Ok(url) = url::Url::parse(&format!("http://{text}")) else { return false; };
    let Some(host) = url.host_str() else { return false; };
    host.eq_ignore_ascii_case("localhost") || host.parse::<std::net::IpAddr>().is_ok()
}

fn looks_like_host(text: &str) -> bool {
    let host = match text.rsplit_once(':') {
        Some((host, port)) if !port.is_empty() && port.chars().all(|c| c.is_ascii_digit()) => host,
        _ => text,
    };
    if host.is_empty() || host.contains(' ') || host.contains('@') || host.contains(':') {
        return false;
    }
    let parts: Vec<&str> = host.split('.').collect();
    if parts.len() < 2 || parts.iter().any(|p| p.is_empty()) {
        return false;
    }
    if !parts
        .iter()
        .all(|p| p.chars().all(|c| c.is_alphanumeric() || c == '-'))
    {
        return false;
    }
    let tld = parts[parts.len() - 1];
    let tld_ok = tld.chars().count() >= 2 && tld.chars().all(char::is_alphabetic);
    tld_ok || tld.starts_with("xn--")
}

fn search_url(query: &str) -> String {
    let mut url = url::Url::parse("https://html.duckduckgo.com/html/").expect("search url");
    url.query_pairs_mut()
        .append_pair("q", query);
    url.to_string()
}

fn rich(text: String, size: f32, color: Color32, bold: bool) -> egui::RichText {
    let mut text = egui::RichText::new(text).size(size).color(color);
    if bold {
        text = text.strong();
    }
    text
}

fn row_text<'a>(title: &'a str, url: &str) -> String {
    if title.is_empty() {
        url.to_string()
    } else {
        title.to_string()
    }
}

fn settings_card(ui: &mut egui::Ui, p: &Palette, title: &str, add: impl FnOnce(&mut egui::Ui)) {
    egui::Frame::NONE
        .fill(p.card)
        .stroke((1.0, p.border))
        .corner_radius(10.0)
        .inner_margin(egui::Margin::same(14))
        .show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.label(egui::RichText::new(title).size(14.0).strong().color(p.text));
            ui.add_space(6.0);
            add(ui);
        });
    ui.add_space(10.0);
}

fn centered_column<R>(ui: &mut egui::Ui, max_width: f32, add: impl FnOnce(&mut egui::Ui) -> R) -> R {
    let avail = ui.available_width();
    let width = (avail - 32.0).min(max_width).max(200.0);
    let left = ((avail - width) * 0.5).max(0.0);
    ui.horizontal_top(|ui| {
        ui.add_space(left);
        ui.vertical(|ui| {
            ui.set_width(width);
            add(ui)
        })
        .inner
    })
    .inner
}

fn hline(painter: &egui::Painter, rect: egui::Rect, color: Color32) {
    painter.hline(
        rect.min.x..=rect.max.x,
        rect.min.y,
        egui::Stroke::new(1.0_f32, color),
    );
}

fn draw_icon(painter: &egui::Painter, icon: Icon, center: egui::Pos2, size: f32, color: Color32) {
    let s = size * 0.75;
        let stroke = egui::Stroke::new(1.6_f32, color);
    match icon {
        Icon::Back => {
            painter.line_segment([egui::pos2(center.x + s, center.y), egui::pos2(center.x - s * 0.6, center.y)], stroke);
            painter.line_segment([egui::pos2(center.x - s * 0.2, center.y - s * 0.8), egui::pos2(center.x - s, center.y)], stroke);
            painter.line_segment([egui::pos2(center.x - s * 0.2, center.y + s * 0.8), egui::pos2(center.x - s, center.y)], stroke);
        }
        Icon::Forward => {
            painter.line_segment([egui::pos2(center.x - s, center.y), egui::pos2(center.x + s * 0.6, center.y)], stroke);
            painter.line_segment([egui::pos2(center.x + s * 0.2, center.y - s * 0.8), egui::pos2(center.x + s, center.y)], stroke);
            painter.line_segment([egui::pos2(center.x + s * 0.2, center.y + s * 0.8), egui::pos2(center.x + s, center.y)], stroke);
        }
        Icon::Reload => {
            let start = -std::f32::consts::FRAC_PI_4;
            let end = start + std::f32::consts::TAU * (300.0 / 360.0);
            let points: Vec<_> = (0..24)
                .map(|i| {
                    let angle = start + (end - start) * i as f32 / 23.0;
                    egui::pos2(center.x + angle.cos() * s * 0.82, center.y + angle.sin() * s * 0.82)
                })
                .collect();
            painter.add(egui::Shape::Path(egui::epaint::PathShape {
                points,
                closed: false,
                fill: Color32::TRANSPARENT,
                stroke: stroke.into(),
            }));
            let angle = end;
            let tip = egui::pos2(center.x + angle.cos() * s * 0.92, center.y + angle.sin() * s * 0.92);
            let tangent = egui::vec2(-angle.sin(), angle.cos());
            let normal = egui::vec2(angle.cos(), angle.sin());
            let base = tip - tangent * (s * 0.55);
            painter.add(egui::Shape::convex_polygon(
                vec![tip, base + normal * (s * 0.38), base - normal * (s * 0.38)],
                color,
                egui::Stroke::NONE,
            ));
        }
        Icon::Stop => {
            painter.line_segment(
                [egui::pos2(center.x - s * 0.65, center.y - s * 0.65), egui::pos2(center.x + s * 0.65, center.y + s * 0.65)],
                stroke,
            );
            painter.line_segment(
                [egui::pos2(center.x - s * 0.65, center.y + s * 0.65), egui::pos2(center.x + s * 0.65, center.y - s * 0.65)],
                stroke,
            );
        }
        Icon::Home => {
            painter.line_segment(
                [egui::pos2(center.x - s, center.y + s * 0.3), egui::pos2(center.x, center.y - s)],
                stroke,
            );
            painter.line_segment(
                [egui::pos2(center.x + s, center.y + s * 0.3), egui::pos2(center.x, center.y - s)],
                stroke,
            );
            painter.line_segment(
                [egui::pos2(center.x - s * 0.8, center.y + s * 0.1), egui::pos2(center.x - s * 0.8, center.y + s)],
                stroke,
            );
            painter.line_segment(
                [egui::pos2(center.x + s * 0.8, center.y + s * 0.1), egui::pos2(center.x + s * 0.8, center.y + s)],
                stroke,
            );
            painter.line_segment(
                [egui::pos2(center.x - s * 0.8, center.y + s), egui::pos2(center.x + s * 0.8, center.y + s)],
                stroke,
            );
        }
        Icon::Star | Icon::StarFilled => {
            let mut points = Vec::new();
            for i in 0..10 {
                let angle = -std::f32::consts::FRAC_PI_2 + i as f32 * std::f32::consts::PI / 5.0;
                let r = if i % 2 == 0 { s * 0.95 } else { s * 0.4 };
                points.push(egui::pos2(center.x + angle.cos() * r, center.y + angle.sin() * r));
            }
            painter.add(egui::Shape::Path(egui::epaint::PathShape {
                points,
                closed: true,
                fill: if matches!(icon, Icon::StarFilled) { color } else { Color32::TRANSPARENT },
                stroke: stroke.into(),
            }));
        }
        Icon::Lock => {
            let mut shackle = Vec::new();
            for i in 0..13 {
                let angle = std::f32::consts::PI + std::f32::consts::PI * i as f32 / 12.0;
                shackle.push(egui::pos2(
                    center.x + angle.cos() * s * 0.48,
                    center.y + s * 0.16 + angle.sin() * s * 0.5,
                ));
            }
            painter.add(egui::Shape::Path(egui::epaint::PathShape {
                points: shackle,
                closed: false,
                fill: Color32::TRANSPARENT,
                stroke: stroke.into(),
            }));
            let body = egui::Rect::from_center_size(
                egui::pos2(center.x, center.y + s * 0.45),
                egui::vec2(s * 1.1, s * 0.8),
            );
            painter.rect(
                body,
                2.0,
                Color32::TRANSPARENT,
                stroke,
                egui::StrokeKind::Inside,
            );
        }
        Icon::Info => {
            painter.circle(center, s * 0.85, Color32::TRANSPARENT, stroke);
            painter.line_segment(
                [egui::pos2(center.x, center.y - s * 0.1), egui::pos2(center.x, center.y + s * 0.55)],
                stroke,
            );
            painter.circle_filled(egui::pos2(center.x, center.y - s * 0.45), s * 0.1, color);
        }
        Icon::Menu => {
            let y = center.y;
            for dy in [-4.0, 0.0, 4.0] {
                painter.line_segment(
                    [egui::pos2(center.x - s, y + dy), egui::pos2(center.x + s, y + dy)],
                    stroke,
                );
            }
        }
    }
}

fn draw_x(painter: &egui::Painter, center: egui::Pos2, color: Color32) {
    let stroke = egui::Stroke::new(1.4_f32, color);
    let d = 3.2;
    painter.line_segment(
        [egui::pos2(center.x - d, center.y - d), egui::pos2(center.x + d, center.y + d)],
        stroke,
    );
    painter.line_segment(
        [egui::pos2(center.x - d, center.y + d), egui::pos2(center.x + d, center.y - d)],
        stroke,
    );
}

struct FieldOutput {
    submitted: bool,
    has_focus: bool,
    rect: egui::Rect,
}

fn text_field(
    ui: &mut egui::Ui,
    size: egui::Vec2,
    draft: &mut String,
    id: egui::Id,
    placeholder: &str,
    font_size: f32,
    icon: Option<(Icon, Color32)>,
    p: &Palette,
) -> FieldOutput {
    let (rect, outer) = ui.allocate_exact_size(size, egui::Sense::click());
    ui.painter().rect(
        rect,
        8.0,
        p.card,
        egui::Stroke::new(1.0_f32, p.border),
        egui::StrokeKind::Inside,
    );
    let mut inner = rect.shrink2(egui::vec2(8.0, 4.0));
    if let Some((icon, color)) = icon {
        draw_icon(ui.painter(), icon, rect.left_center() + egui::vec2(16.0, 0.0), 11.0, color);
        inner.min.x += 22.0;
    }
    let mut submitted = false;
    let mut has_focus;
    {
        let ui = &mut ui.new_child(
            egui::UiBuilder::new()
                .max_rect(inner)
                .layout(egui::Layout::left_to_right(egui::Align::Center)),
        );
        let previous = ui.style().visuals.extreme_bg_color;
        ui.style_mut().visuals.extreme_bg_color = Color32::TRANSPARENT;
        let edit = egui::TextEdit::singleline(draft)
            .id(id)
            .font(egui::FontId::proportional(font_size))
            .desired_width(inner.width())
            .frame(false)
            .text_color(p.text);
        let edit_output = edit.show(ui);
        ui.style_mut().visuals.extreme_bg_color = previous;
        has_focus = edit_output.response.has_focus();
        if (has_focus || edit_output.response.lost_focus())
            && ui.input(|i| i.key_pressed(egui::Key::Enter))
        {
            submitted = true;
        }
        if !has_focus
            && draft.is_empty()
            && !ui.ctx().wants_keyboard_input()
        {
            ui.painter().text(
                rect.min + egui::vec2(if icon.is_some() { 38.0 } else { 16.0 }, rect.height() / 2.0),
                egui::Align2::LEFT_CENTER,
                placeholder,
                egui::FontId::proportional(font_size),
                p.muted,
            );
        }
    }
    if outer.clicked() && !has_focus {
        ui.memory_mut(|m| m.request_focus(id));
        has_focus = true;
    }
    FieldOutput { submitted, has_focus, rect }
}

impl eframe::App for App {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        self.frames += 1;
        *self.hovered_link.borrow_mut() = None;

        // Handle the reply to a screenshot request.
        let events: Vec<egui::Event> = ctx.input(|i| i.events.clone());
        for event in events {
            if let egui::Event::Screenshot { image, .. } = event {
                if let Some(path) = self.screenshot.clone() {
                    save_screenshot(&path, &image);
                    std::process::exit(0);
                }
            }
        }

        // Finish any page loads that have come back.
        self.drain_loads(ctx);
        if self.tabs.iter().any(|t| t.loading)
            || self.images.borrow().values().any(|state| matches!(state, ImageState::Loading))
        {
            ctx.request_repaint_after(std::time::Duration::from_millis(100));
        }

        // Handle what the interface asked for.
        let action = self.pending.borrow_mut().take();
        if let Some(action) = action {
            self.perform(action);
        }

        self.handle_shortcuts(ctx);

        let p = self.palette();
        ctx.set_visuals(p.visuals());
        ctx.style_mut(|s| s.spacing.button_padding = egui::vec2(10.0, 5.0));

        if self.vertical_tabs {
                    egui::SidePanel::left("tabs")
                        .exact_width(240.0)
                        .frame(egui::Frame::NONE.fill(p.panel).inner_margin(egui::Margin::symmetric(6, 4)))
                        .show(ctx, |ui| {
                            ui.add_space(4.0);
                            self.draw_tabs_vertical(ui);
                            ui.add_space(4.0);
                        });
                } else {
                    egui::TopBottomPanel::top("tabs")
                        .frame(egui::Frame::NONE.fill(p.panel))
                        .show(ctx, |ui| {
                            ui.add_space(3.0);
                            self.draw_tabs(ui);
                            ui.add_space(3.0);
                        });

                    egui::TopBottomPanel::top("toolbar")
                        .frame(egui::Frame::NONE.fill(p.panel))
                        .show(ctx, |ui| {
                            ui.add_space(6.0);
                            self.draw_toolbar(ui);
                            ui.add_space(6.0);
                        });
                }

                egui::TopBottomPanel::bottom("status")
                    .frame(egui::Frame::NONE.fill(p.panel).inner_margin(egui::Margin::symmetric(10, 0)))
                    .show(ctx, |ui| {
                        ui.add_space(2.0);
                        self.draw_status(ui);
                        ui.add_space(2.0);
                    });

                egui::CentralPanel::default()
                    .frame(egui::Frame::NONE.fill(p.bg))
                    .show(ctx, |ui| {
                        if self.vertical_tabs {
                            ui.horizontal(|ui| {
                                ui.add_space(6.0);
                                self.draw_toolbar(ui);
                                ui.add_space(6.0);
                            });
                            ui.add_space(4.0);
                        }
                        ui.add_space(6.0);
                        self.draw_content(ui);
                        ui.add_space(6.0);
                    });

        if self.about_open {
            egui::Window::new("About ace")
                .collapsible(false)
                .resizable(false)
                .anchor(egui::Align2::CENTER_CENTER, [0.0, 0.0])
                .show(ctx, |ui| {
                    self.draw_about(ui);
                });
        }

        if self.menu_open {
            self.draw_menu(ctx);
        }

        if self.screenshot.is_some() {
            if !self.screenshot_sent && self.frames > self.screenshot_after {
                self.screenshot_sent = true;
                if let Some(path) = self.screenshot.clone() {
                    ctx.send_viewport_cmd(egui::ViewportCommand::Screenshot(
                        egui::UserData::new(path),
                    ));
                }
            }
            if self.frames > 300 {
                // Fall back: the window itself is the picture.
                ctx.request_repaint();
            }
            ctx.request_repaint();
        }
    }
}

impl App {
    fn handle_shortcuts(&mut self, ctx: &egui::Context) {
        let command = ctx.input(|i| i.modifiers.command);
        let key = |k: egui::Key| ctx.input(|i| i.key_pressed(k));
        if self.suggest_open && key(egui::Key::Escape) {
            return;
        }

        if command && key(egui::Key::F) {
            if self.find.is_some() {
                self.find = None;
            } else {
                self.find = Some(FindBar { query: String::new(), hits: Vec::new(), current: 0 });
            }
            return;
        }
        if self.find.is_some() {
            if key(egui::Key::Escape) {
                self.find = None;
                return;
            }
            if key(egui::Key::Enter) && ctx.memory(|m| m.has_focus(egui::Id::new("find_input"))) {
                let shift = ctx.input(|i| i.modifiers.shift);
                self.find_step(if shift { -1 } else { 1 });
                return;
            }
        }

        if command && key(egui::Key::H) {
                    self.act(Action::ShowHistory);
                } else if command && key(egui::Key::B) && ctx.input(|i| i.modifiers.shift) {
                    self.act(Action::ShowBookmarks);
                } else if command && key(egui::Key::N) && ctx.input(|i| i.modifiers.shift) {
                    self.act(Action::NewPrivateTab);
                } else if command && key(egui::Key::T) && ctx.input(|i| i.modifiers.shift) {
                    self.act(Action::ReopenClosed);
                } else if command && key(egui::Key::T) {
                    self.act(Action::NewTab);
                } else if command && key(egui::Key::W) {
                    self.act(Action::CloseTab(self.active));
                } else if command && key(egui::Key::Tab) {
                    let shift = ctx.input(|i| i.modifiers.shift);
                    let n = self.tabs.len();
                    self.active = if shift {
                        (self.active + n - 1) % n
                    } else {
                        (self.active + 1) % n
                    };
                    self.set_draft_for_active();
                } else if command && key(egui::Key::L) {
                    self.act(Action::FocusAddress);
                } else if command && key(egui::Key::Comma) {
                    self.act(Action::ShowSettings);
                } else if command && key(egui::Key::D) {
            self.act(Action::ToggleBookmark);
        } else if command && (key(egui::Key::Plus) || key(egui::Key::Equals)) {
                    self.zoom = m::zoom_apply(self.zoom, 1);
                } else if command && key(egui::Key::Minus) {
                    self.zoom = m::zoom_apply(self.zoom, -1);
                } else if command && key(egui::Key::Num0) {
                    self.zoom = m::ZOOM_DEFAULT as f32;
                } else if key(egui::Key::F5) || (command && key(egui::Key::R)) {
            self.act(Action::Reload);
        } else if ctx.input(|i| i.modifiers.alt) && key(egui::Key::ArrowLeft) {
            self.act(Action::Back);
        } else if ctx.input(|i| i.modifiers.alt) && key(egui::Key::ArrowRight) {
            self.act(Action::Forward);
        } else if key(egui::Key::Escape) {
            if self.menu_open {
                self.menu_open = false;
            } else if self.focus_address {
                self.focus_address = false;
            } else if ctx.memory(|m| m.has_focus(egui::Id::new("address_bar"))) {
                self.tabs[self.active].draft = self.current_url();
                ctx.memory_mut(|m| m.surrender_focus(egui::Id::new("address_bar")));
            }
        }
    }
}

fn save_screenshot(path: &str, image: &egui::ColorImage) {
    let width = image.width();
    let height = image.height();
    let rgba = image::RgbaImage::from_raw(width as u32, height as u32, image.as_raw().to_vec())
        .expect("screenshot size matches pixels");
    if let Some(dir) = std::path::Path::new(path).parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    rgba.save(path).expect("save screenshot png");
}

#[derive(Clone, Copy)]
enum Icon {
    Back,
    Forward,
    Reload,
    Stop,
    Home,
    Star,
    StarFilled,
    Lock,
    Info,
    Menu,
}
#[cfg(test)]
mod tests {
    use super::{address_suggestions, resolve_target};
    use crate::store::{Bookmark, HistoryEntry, Store};

    #[test]
    fn address_suggestions_prioritize_bookmarks_and_dedupe_history() {
        let mut store = Store::default();
        store.bookmarks.push(Bookmark {
            url: "https://example.com/rust".to_string(),
            title: "Rust guide".to_string(),
        });
        store.history = vec![
            HistoryEntry {
                url: "https://example.com/rust".to_string(),
                title: "Rust guide visited".to_string(),
                time: 3,
            },
            HistoryEntry {
                url: "https://example.com/RUST-history".to_string(),
                title: "Recent Rust page".to_string(),
                time: 2,
            },
            HistoryEntry {
                url: "https://example.com/other".to_string(),
                title: "Rust examples".to_string(),
                time: 1,
            },
        ];

        let suggestions = address_suggestions(&store, "rUsT", 6);
        assert_eq!(
            suggestions,
            vec![
                ("Rust guide".to_string(), "https://example.com/rust".to_string()),
                ("Recent Rust page".to_string(), "https://example.com/RUST-history".to_string()),
                ("Rust examples".to_string(), "https://example.com/other".to_string()),
            ]
        );
        assert_eq!(address_suggestions(&store, "rust", 2).len(), 2);
        assert!(address_suggestions(&store, "  ", 6).is_empty());
    }

    #[test]
    fn host_with_path_opens_page() {
        assert_eq!(resolve_target("example.com/page").as_deref(), Ok("https://example.com/page"));
        assert_eq!(resolve_target("example.com?q=1").as_deref(), Ok("https://example.com?q=1"));
        assert_eq!(resolve_target("example.com:8080/x").as_deref(), Ok("https://example.com:8080/x"));
    }

    #[test]
    fn long_tlds_open_page() {
        assert_eq!(resolve_target("shop.example.design").as_deref(), Ok("https://shop.example.design"));
        assert_eq!(resolve_target("my.shop").as_deref(), Ok("https://my.shop"));
        assert_eq!(resolve_target("a.b.c.d.example.com").as_deref(), Ok("https://a.b.c.d.example.com"));
        assert_eq!(resolve_target("bücher.de").as_deref(), Ok("https://bücher.de"));
    }

    #[test]
    fn text_is_searched() {
        assert!(resolve_target("rust egui").is_err());
        assert!(resolve_target("version 1.2").is_err());
        assert!(resolve_target("hello").is_err());
        assert!(resolve_target("what is a/b").is_err());
    }

    #[test]
    fn local_targets_use_http() {
        assert_eq!(resolve_target("localhost:3000").as_deref(), Ok("http://localhost:3000"));
        assert_eq!(resolve_target("127.0.0.1").as_deref(), Ok("http://127.0.0.1"));
    }
}
