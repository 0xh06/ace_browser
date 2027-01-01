"use strict";
const $ = (q) => document.querySelector(q);
const send = (action, args = {}) =>
  window.ipc.postMessage(JSON.stringify({ action, ...args }));
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let markId = 0;
const mark = () =>
  $("#logo").innerHTML.replaceAll("aceCoral", "aceCoral" + ++markId);
// The icon supplies the A. Keep a single accessible name for the whole logo.
const wordmark = () =>
  '<b class="ace-name" role="img" aria-label="ACE">' +
  mark() +
  '<span aria-hidden="true">CE</span></b>';
const paths = {
  check: "M4 12l5 5L20 6",
  window: "M4 5h11v4m4 4v7H4V5m15-3v7M15.5 5.5h7",
  extension:
    "M4 4h6a2.5 2.5 0 1 1 5 0h5v6a2.5 2.5 0 1 0 0 5v5h-6a2.5 2.5 0 1 0-5 0H4z",
  trash: "M3 6h18M8 6V3h8v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  exit: "M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5",
  printer: "M7 8V3h10v5M6 17H3V8h18v9h-3M7 14h10v7H7zM16 11h1",
  key: "M11 12a5 5 0 1 1-1-4h11v4h-3v3h-3v-3zM6 10h.1",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 3h.1",
  chevron: "M9 5l7 7-7 7",
  maximize: "M5 5h14v14H5z",
  restore: "M5 8h11v11H5zM8 8V5h11v11h-3",
  top: "M3 4h18v16H3z M3 10h18M10 4v6",
  spark: "M10 3l2.6 7L20 13l-7.4 2.7L10 23l-2.8-7.3L1 13l6.2-3zM19 1v6m-3-3h6",
  document: "M5 2h9l5 5v15H5zM14 2v6h5M8 12h8M8 16h6",
  pulse: "M2 12h5l3-8 4 16 3-8h5",
  music: "M9 17V6l11-3v12M9 17a3 3 0 1 1-3-3h3m11 1a3 3 0 1 1-3-3h3",
  sync: "M21 11a9 9 0 0 0-16-5L3 9m0-6v6h6m-6 4a9 9 0 0 0 16 5l2-3m0 6v-6h-6",
  peek: "M2 12Q12-3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  panel: "M3 4h18v16H3z M9 4v16",
  back: "M20 12H4m7-7-7 7 7 7",
  forward: "M4 12h16m-7-7 7 7-7 7",
  reload: "M20 10a8 8 0 1 0 0 5M20 4v6h-6",
  stop: "M5 5l14 14M5 19 19 5",
  home: "M3 10l9-8 9 8v11h-6v-7H9v7H3z",
  star: "M12 2l3 6.6 7 .9-5 5 1.2 7-6.2-3.4-6.2 3.4L7 14.5l-5-5 7-.9z",
  split: "M2 4h8v16H2z M14 4h8v16h-8z",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  dots: "M4 12h.1M12 12h.1M20 12h.1",
  plus: "M5 12h14M12 5v14",
  down: "M6 9l6 6 6-6",
  space: "M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z",
  history: "M3 12a9 9 0 1 1 2 6 M3 5v7h6M12 7v5l4 2",
  settings: "M3 6h4m4 0h10M3 17h10m4 0h4M7 4h4v4H7zM13 15h4v4h-4z",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3",
  globe:
    "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M3 12h18M12 3q-7 9 0 18 7-9 0-18",
  private: "M12 2l8 4v6q0 6-8 10-8-4-8-10V6z M9 12l2 2 5-5",
  pin: "M8 3h8l-1 8 4 4H5l4-4zM12 15v7",
  edit: "M4 16 17 3l4 4-13 13H4zM14 6l4 4",
  full: "M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6",
  folder: "M2 6h8l2 3h10v11H2z",
  command:
    "M8 8h8v8H8zM8 8a3 3 0 1 1 0-3v3m8 0a3 3 0 1 0 3-3h-3v3M8 16a3 3 0 1 0-3 3h3v-3m8 0a3 3 0 1 1 3 3h-3z",
  minus: "M5 12h14",
};
const icon = (name, fill = false) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="' +
  (fill ? "currentColor" : "none") +
  '" stroke="currentColor" stroke-width="' +
  (name === "dots" ? 3.5 : 1.7) +
  '" stroke-linejoin="round" stroke-linecap="round"><path d="' +
  paths[name] +
  '"/></svg>';
const btn = (act, label, symbol, key = "", val = "") =>
  '<button class="item" data-do="' +
  act +
  '" data-val="' +
  esc(val) +
  '" title="' +
  esc(label) +
  '">' +
  (symbol ? icon(symbol) : "") +
  "<span>" +
  esc(label) +
  "</span>" +
  (key ? "<kbd>" + esc(key) + "</kbd>" : "") +
  "</button>";
const byId = (id) => s.tabs.find((t) => t.id === Number(id));
const active = () => byId(s.active);
const local = () => s.tabs.filter((t) => t.space === s.space);
const colors = [
  "#f76f53",
  "#6397f6",
  "#56bf90",
  "#ac89fa",
  "#e8aa55",
  "#ea80ad",
  "#52c6cf",
  "#848ef3",
];
const views = {
  canvas: "ACE Infinity",
  search: "ACE Search",
  history: "Historique",
  bookmarks: "Favoris",
  settings: "Paramètres",
  downloads: "Téléchargements",
  about: "À propos",
  home: "Nouvel onglet",
};
const pref = window.matchMedia("(prefers-color-scheme:light)");
let s,
  seq,
  secondary = 0,
  browserFullscreen = false,
  installMode = "",
  fullscreenOwner = 0,
  drag,
  dialog = "",
  closed = [],
  downloads = [],
  capture = false,
  timeout,
  prevLayout = "",
  selection = -1;
const overlay = $("#overlay"),
  modal = $("#dialog"),
  main = $("main"),
  address = $("#address");
let saved = {};
function save() {
  if (capture) return;
  rememberSpace();
  const state = snapshot(s);
  for (const key of ["history", "bookmarks"]) {
    const content = JSON.stringify(state[key]);
    if (saved[key] === content) delete state[key];
    else saved[key] = content;
  }
  const changes = windowChanges(state);
  // Large local collections only cross the IPC bridge on edits.
  if (windowId)
    for (const key of ["chats", "notes", "siteIcons", "board", "library"])
      if (!changes.changed.includes(key)) delete state[key];
  send("save", { state, ...changes });
}
const cmd = (action, t = active(), args = {}) =>
  send(action, { id: t.id, ...args });
const toast = (text) => {
  clearTimeout(timeout);
  $("#toast").textContent = text;
  $("#toast").hidden = false;
  timeout = setTimeout(() => ($("#toast").hidden = true), 2800);
};
function appearance() {
  s.accent = s.accents?.[s.space] ?? 0;
  document.documentElement.classList.toggle(
    "light",
    s.theme === "light" || (s.theme === "automatic" && pref.matches),
  );
  document.body.classList.toggle("horizontal", !s.vertical_tabs);
  environment();
  orbitAppearance();
  featureAppearance();
  applyTools();
  applyAurora();
  document.body.classList.toggle("collapsed", s.collapsed && s.vertical_tabs);
  document.documentElement.style.setProperty("--width", s.sidebar_width + "px");
  document.documentElement.style.setProperty(
    "--accent",
    active().private ? "#b594ff" : themeAccent(active()),
  );
  document.documentElement.style.fontSize =
    { small: 13, medium: 14, large: 16 }[s.font_size] + "px";
}
pref.onchange = () => {
  if (s) appearance();
};
function tab(t) {
  const label = t.private ? "Privé · " + t.title : t.title;
  const searchTitle =
    !t.private && !t.url && t.view === "search" && t.title === views.search;
  const glyph = t.private
    ? icon("private")
    : t.url
      ? siteImage(bestIcon(t), icon("globe"))
      : searchTitle
        ? wordmark()
        : mark();
  return (
    '<div class="tab ' +
    (t.id === s.active ? "active " : "") +
    (t.private ? "private " : "") +
    (t.asleep ? "sleep" : "") +
    '" role="button" tabindex="0" draggable="true" data-id="' +
    t.id +
    '" data-do="select" title="' +
    esc(label) +
    '">' +
    glyph +
    "<span>" +
    (searchTitle ? "Search" : esc(label)) +
    "</span>" +
    (t.pin ? icon("pin") : "") +
    '<button data-do="close" title="Fermer">' +
    icon("stop") +
    "</button></div>"
  );
}
// Retain unchanged tab nodes on frequent progress and audio updates.
// Rebuild the container only if the order, group or orientation changes.
let stripCache = null;
function strip() {
  const tabs = local();
  const rows = tabs.map((t) => ({
    id: t.id,
    group: activityGroup(t),
    pin: t.pin,
    title: t.title,
    icon: t.url ? bestIcon(t) : "",
    private: t.private,
    view: t.view,
    asleep: t.asleep,
    url: t.url,
    selected: t.id === s.active,
  }));
  const previous = stripCache;
  if (
    previous &&
    previous.vertical === s.vertical_tabs &&
    previous.space === s.space &&
    previous.rows.length === rows.length &&
    rows.every(
      (r, i) =>
        r.id === previous.rows[i].id && r.group === previous.rows[i].group,
    )
  ) {
    let reveal = false;
    rows.forEach((row, i) => {
      const old = previous.rows[i];
      if (
        row.title === old.title &&
        row.icon === old.icon &&
        row.pin === old.pin &&
        row.private === old.private &&
        row.view === old.view &&
        row.asleep === old.asleep &&
        row.url === old.url &&
        row.selected === old.selected
      )
        return;
      const element = $('.tab[data-id="' + Number(row.id) + '"]');
      if (element) element.outerHTML = tab(tabs[i]);
      if (row.selected) reveal = true;
    });
    previous.rows = rows;
    if (reveal && !s.vertical_tabs)
      $("#strip .tab.active")?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
    return;
  }
  stripCache = { vertical: s.vertical_tabs, space: s.space, rows };
  rebuildStrip();
}
function rebuildStrip() {
  $("#space").innerHTML =
    icon("space") + "<span>" + esc(s.space) + "</span>" + icon("down");
  const groups = new Map();
  for (const t of local()) {
    const group = activityGroup(t);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(t);
  }
  const rows = Array.from(groups.entries())
    .sort(([a], [b]) => Number(b === "Épinglés") - Number(a === "Épinglés"))
    .map(
      ([g, tabs]) =>
        '<div class="label">' + esc(g) + "</div>" + tabs.map(tab).join(""),
    )
    .join("");
  $("#tabs").innerHTML = s.vertical_tabs ? rows : "";
  $("#strip").innerHTML = s.vertical_tabs
    ? ""
    : '<button data-do="tab-position" title="Placer les onglets sur le côté">' +
      icon("panel") +
      '</button><button data-do="spaces" title="Espaces">' +
      mark() +
      '</button><div id="top-tabs-list">' +
      rows +
      '</div><button data-do="new" title="Nouvel onglet · Ctrl+T">' +
      icon("plus") +
      "</button>";
  if (!s.vertical_tabs)
    $("#strip .tab.active")?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
}
function toolbar() {
  const t = active();
  island();
  favoritesBar();
  address.placeholder = addressHint();
  document.body.classList.toggle("loading", !!t.loading);
  const current =
    t.view === "web" ? t.url : t.view === "home" ? "" : "ace://" + t.view;
  if (document.activeElement !== address && dialog !== "bar-engines")
    address.value = current;
  refreshAddress();
  for (const k of ["back", "forward"])
    $("[data-do=" + k + "]").disabled = !t[k];
  const star = $('#bar [data-do="star"]');
  star.disabled = !t.url || t.private;
  star.innerHTML = icon(
    "star",
    s.bookmarks.some((b) => b.url === t.url),
  );
  $("[data-do=reload]").innerHTML = icon(t.loading ? "stop" : "reload");
  $("[data-do=split]").classList.toggle("selected", !!secondary);
  send("title", {
    title: t.private
      ? "Navigation privée — ACE"
      : (t.title || "Nouvel onglet") +
        " — ACE" +
        (profiles.key ? " · " + profileName() : "") +
        (windowIds.length > 1 ? " · Fenêtre " + windowId : ""),
  });
}
function ensure(t) {
  if (t.asleep) wakeTab(t);
  if (t.url && !t.live) {
    delete t.unloaded;
    t.loading = true;
    t.live = true;
    cmd("open", t, { url: t.url, private: t.private });
    if (t.zoom !== 1) cmd("zoom", t, { scale: t.zoom });
    prevLayout = "";
  }
  t.used = Date.now();
}
// F11 and an HTML fullscreen element have distinct lifetimes. Keep the
// normal DOM layout intact so split panes and Peek return at their old size.
function setWebFullscreen(id, enabled, requestExit = false) {
  if (enabled) {
    if (fullscreenOwner === id) return;
    if (
      !id ||
      fullscreenOwner ||
      dialog ||
      !document.querySelector('.pane[data-pane="' + id + '"]')
    ) {
      send("exit-web-fullscreen", { id });
      return;
    }
    fullscreenOwner = id;
  } else {
    if (!fullscreenOwner || fullscreenOwner !== id) return;
    fullscreenOwner = 0;
    if (requestExit) send("exit-web-fullscreen", { id });
  }
  document.body.classList.toggle("web-fullscreen", enabled);
  if (!browserFullscreen) send("fullscreen", { enabled });
  prevLayout = "";
  layout();
  if (enabled) send("focus", { id });
}
function layout() {
  if ($("#reader-view")) {
    if (prevLayout !== "[]") {
      prevLayout = "[]";
      send("layout", { panes: [] });
    }
    return;
  }
  if (!s) return;
  if (
    fullscreenOwner &&
    (dialog ||
      !document.querySelector('.pane[data-pane="' + fullscreenOwner + '"]'))
  ) {
    setWebFullscreen(fullscreenOwner, false, true);
    return;
  }
  const panes = dialog
    ? []
    : fullscreenOwner
      ? [
          {
            id: fullscreenOwner,
            fullscreen: true,
            x: 0,
            y: 0,
            w: window.innerWidth,
            h: window.innerHeight,
          },
        ]
      : Array.from(document.querySelectorAll(".pane"))
          .filter((el) => {
            const paper = el.closest(".paper");
            if (!paper) return true;
            const r = el.getBoundingClientRect(),
              p = paper.getBoundingClientRect();
            return (
              r.left >= p.left &&
              r.top >= p.top &&
              r.right <= p.right &&
              r.bottom <= p.bottom
            );
          })
          .map((el) => {
            const r = el.getBoundingClientRect();
            return {
              id: +el.dataset.pane,
              x: r.x,
              y: r.y,
              w: r.width,
              h: r.height,
            };
          });
  const key = JSON.stringify(panes);
  if (prevLayout !== key) {
    prevLayout = key;
    send("layout", { panes });
  }
}
new ResizeObserver(layout).observe(main);
function render(persist = true) {
  if (active().view !== "canvas" && canvasViews.size) dropCanvas();
  if (side && side.tab !== s.active) {
    if (side.chat && s.keepAI && !active().private) side.tab = s.active;
    else closeSide();
  }
  $("#tab-preview").hidden = true;
  if (dialog === "suggest") dismiss();
  else cancelHints();
  const t = active();
  appearance();
  ensure(t);
  let other = byId(secondary);
  if (
    !other ||
    !other.url ||
    !t.url ||
    other.space !== s.space ||
    t === other ||
    t.private !== other.private
  ) {
    other = null;
    secondary = 0;
  }
  const panes = gridPages(t, other);
  strip();
  toolbar();
  main.innerHTML = t.url ? gridMarkup(panes) : page(t);
  limitCommands(main);
  main.scrollTop = 0;
  if (t.view === "home") positionWidgets();
  if (t.view === "canvas") paintBoard();
  layout();
  if (persist) save();
}
function switchTo(id, resume = false) {
  if (!byId(id)) return;
  if (fullscreenOwner && id !== s.active)
    setWebFullscreen(fullscreenOwner, false, true);
  const previous = active();
  if (
    previous &&
    previous.id !== id &&
    s.previews &&
    !savingEnergy() &&
    previous.live &&
    !previous.private &&
    !previous.asleep &&
    (!previous.thumbnail || Date.now() - previous.thumbnailAt > 10000)
  )
    cmd("thumbnail", previous);
  address.blur();
  if (s.space !== byId(id).space) rememberSpace();
  s.active = id;
  s.space = byId(id).space;
  secondary = 0;
  if (resume) restoreSpaceLayout();
  render();
  $(".tab.active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function add(priv = false, url = "", extra = {}) {
  url = cleanAddress(url);
  const t = { ...fresh(++seq, s.space, priv), ...extra, url };
  if (url) {
    t.title = extra.title || new URL(url).hostname;
    t.view = "web";
  }
  s.tabs.push(t);
  switchTo(t.id);
  $(".tab.active")?.classList.add("arriving");
  if (!url) {
    send("shell");
    $("#search input")?.focus();
  } else cmd("focus", t);
}
function closeTabById(id) {
  if (!byId(id)) return;
  const closing = byId(id);
  const el = $('.tab[data-id="' + Number(id) + '"]');
  if (
    el &&
    !savingEnergy() &&
    s.motion === "system" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    const rect = el.getBoundingClientRect();
    const ghost = el.cloneNode(true);
    ghost.removeAttribute("data-id");
    ghost.inert = true;
    ghost.classList.add("departing");
    ghost.setAttribute("aria-hidden", "true");
    Object.assign(ghost.style, {
      position: "fixed",
      left: rect.left + "px",
      top: rect.top + "px",
      width: rect.width + "px",
      height: rect.height + "px",
      zIndex: 8,
      pointerEvents: "none",
    });
    document.body.append(ghost);
    setTimeout(() => ghost.remove(), 140);
  }
  if (closing.transfers?.size) {
    backgroundTabs.set(id, {
      id,
      title: closing.title,
      private: closing.private,
      transfers: closing.transfers,
      progress: closing.progress,
    });
    send("detach", { id });
  } else send("drop", { id });
  closeTab(s, id, closed, ++seq);
  downloads = downloads.filter((d) => !d.private || d.id !== id);
  render();
}
function navigate(input) {
  if (!input.trim()) return;
  if (input.trim().toLowerCase() === "ace://one") {
    if (!active().private) oneDashboard();
    return;
  }
  recordOne(input);
  if (side && !side.chat) closeSide();
  if (active().pdf) add(true);
  const internal = input
    .trim()
    .match(
      /^(?:ace|about):(?:\/\/)?(history|bookmarks|settings|downloads|about|newtab|home|search|canvas)$/,
    );
  if (internal) {
    show(internal[1] === "newtab" ? "home" : internal[1]);
    return;
  }
  if (["origin", "ace"].includes(s.search_engine) && !addressUrl(input))
    return runSearch(input.trim(), s.search_engine);
  const url = cleanAddress(target(input, s.search_engine)),
    t = active();
  delete t.search;
  address.blur();
  delete t.translated;
  delete t.aiRequest;
  t.title = new URL(url).hostname;
  t.url = url;
  t.view = "web";
  t.icon = "";
  t.loading = true;
  if (t.live) cmd("open", t, { url, private: t.private });
  render();
  cmd("focus", t);
}
function show(view) {
  const t = active();
  address.blur();
  if (t.url) {
    add(t.private);
  }
  delete active().search;
  Object.assign(active(), { view, title: views[view] });
  render();
  if (view === "search") $("#ace-search input")?.focus();
}
function waves() {
  let lines = "";
  for (let i = 0; i < 39; i++) {
    lines +=
      '<path d="M-20 ' +
      (90 + i * 4) +
      " C240 " +
      (245 - i * 3) +
      " 380 " +
      (30 + i * 7) +
      " 650 " +
      (146 + i * 2) +
      " S1040 " +
      (-65 + i * 6) +
      " 1310 " +
      (70 + i * 4) +
      '"/>';
  }
  return (
    '<svg class="waves" viewBox="0 0 1280 220" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width=".65" aria-hidden="true">' +
    lines +
    "</svg>"
  );
}
function home(t) {
  return (
    '<div class="home">' +
    (s.performanceMode === "eco"
      ? ""
      : (s.wallpaper === "waves" ? waves() : "") + widgets(t)) +
    '<div class="center"><div class="wordmark">' +
    wordmark() +
    '</div><button class="aurora-badge" data-do="aurora" title="Modules, activité et écrans">AURORA ' +
    icon("panel") +
    "</button>" +
    (t.private
      ? '<p style="text-align:center;color:var(--accent)">' +
        icon("private") +
        " Navigation privée · Cet onglet ne sera pas restauré.</p>"
      : "") +
    '<form id="search" class="search">' +
    icon("search") +
    '<input aria-label="Rechercher" autocomplete="off" spellcheck="false" placeholder="Rechercher avec ' +
    engineLabel() +
    '"><button title="Ouvrir">' +
    icon("forward") +
    '</button></form><div class="search-tools">' +
    (!t.private
      ? '<button data-do="one">' +
        icon("spark") +
        'ACE ONE</button><button data-do="everywhere">' +
        icon("sync") +
        "Continuity</button>" +
        infinityHome()
      : "") +
    '<button data-do="search">' +
    icon("search") +
    'ACE Search</button><button data-do="engines">' +
    icon("settings") +
    'Moteur de recherche</button><button data-do="find-tabs" title="Ctrl+Maj+A">' +
    icon("window") +
    'Onglets ouverts</button></div><div class="shortcuts">' +
    shortcutTiles(t) +
    '</div></div><button class="personalize" data-do="custom">' +
    icon("edit") +
    " Personnaliser</button></div>"
  );
}

function setting(label, key, options) {
  return (
    '<label class="row"><span>' +
    label +
    '</span><select data-pref="' +
    key +
    '">' +
    Object.entries(options)
      .map(
        ([v, n]) =>
          '<option value="' +
          v +
          '" ' +
          (String(s[key]) === v ? "selected" : "") +
          ">" +
          n +
          "</option>",
      )
      .join("") +
    "</select></label>"
  );
}
function settings() {
  return (
    "<h2>Général</h2>" +
    btn(
      "default-browser",
      "Choisir ACE dans les applications par défaut de Windows",
      "window",
    ) +
    '<p class="muted">Installe ACE avec le MSI, puis choisis ACE pour les liens HTTP et HTTPS dans Windows.</p>' +
    btn("sessions", "Sessions enregistrées", "folder") +
    btn("bindings", "Raccourcis clavier", "command") +
    setting("Barre de favoris", "showBar", {
      true: "Affichée",
      false: "Masquée",
    }) +
    (hasOtherProfiles() ? btn("profiles", "Profils existants", "space") : "") +
    btn("extensions", "Extensions", "panel") +
    btn("welcome", "Configurer ACE", "spark") +
    "<h2>Apparence</h2>" +
    setting("Thème", "theme", {
      automatic: "Système",
      light: "Clair",
      dark: "Sombre",
    }) +
    setting("Adapter la couleur au fond d’écran", "matchWall", {
      true: "Activé",
      false: "Désactivé",
    }) +
    setting("Animations", "motion", {
      system: "Selon Windows",
      reduced: "Réduites",
      off: "Désactivées",
    }) +
    btn("customize-tools", "Personnaliser la barre d’outils", "settings") +
    '<div class="row space-colors"><span>Couleur de l’espace</span>' +
    colors
      .map(
        (c, i) =>
          '<button class="swatch ' +
          (spaceColor() === c ? "chosen" : "") +
          '" style="background:' +
          c +
          '" title="' +
          [
            "Corail",
            "Bleu",
            "Vert",
            "Violet",
            "Ambre",
            "Rose",
            "Turquoise",
            "Indigo",
          ][i] +
          '" data-do="accent" data-val="' +
          i +
          '"></button>',
      )
      .join("") +
    '<input type="color" id="space-color" aria-label="Couleur personnalisée de cet espace" title="Couleur personnalisée" value="' +
    spaceColor() +
    '"></div>' +
    setting("Taille du texte", "font_size", {
      small: "Petite",
      medium: "Normale",
      large: "Grande",
    }) +
    setting("Disposition des onglets", "vertical_tabs", {
      true: "Sur le côté",
      false: "En haut",
    }) +
    '<label class="row"><span>Largeur de la barre latérale</span><output>' +
    s.sidebar_width +
    ' px</output><input type="range" min="190" max="360" value="' +
    s.sidebar_width +
    '" data-pref="sidebar_width"></label>' +
    "<h2>Navigation</h2>" +
    setting(
      "Moteur de recherche",
      "search_engine",
      braveApi ? { ...engineNames, ace: "Brave API" } : engineNames,
    ) +
    setting("Suggestions de recherche", "suggestions", {
      off: "Désactivées",
      local: "Favoris et historique",
      online: "Locales et Startpage",
    }) +
    '<p class="muted">Avec « Locales et Startpage », ACE envoie les termes saisis à Startpage à partir de trois caractères, quel que soit le moteur choisi. Aucune suggestion en navigation privée.</p>' +
    btn("search", "Ouvrir ACE Search", "search") +
    setting("Au démarrage", "restore", {
      true: "Restaurer les onglets",
      false: "Accueil et onglets épinglés",
    }) +
    setting("Mettre en veille les onglets inactifs", "suspend", {
      true: "Activée",
      false: "Jamais",
    }) +
    btn("custom", "Modifier les raccourcis", "edit") +
    btn("clear", "Effacer l’historique ACE", "history") +
    featureOptions() +
    "<h2>Mises à jour</h2>" +
    updateOptions() +
    btn("about", "À propos d’ACE", "globe")
  );
}
function list(kind, query = "") {
  const data = kind === "history" ? s.history : s.bookmarks;
  let day = "";
  return (
    data
      .map((h, i) => {
        if (
          ![h.title, h.url]
            .join(" ")
            .toLocaleLowerCase()
            .includes(query.toLocaleLowerCase())
        )
          return "";
        let date = "",
          time = "";
        if (kind === "history") {
          const d = new Date(h.time * 1000);
          if (Date.now() - d.getTime() > 60 * 86400000) return "";
          const label = d.toLocaleDateString("fr-FR", { dateStyle: "long" });
          if (day !== label) {
            date = "<h2>" + label + "</h2>";
            day = label;
          }
          time = d.toLocaleTimeString("fr-FR", { timeStyle: "short" });
        }
        return (
          date +
          '<div class="row"><button class="item" data-do="visit" data-val="' +
          i +
          '">' +
          icon("globe") +
          "<span>" +
          esc(h.title || h.url) +
          "<small>" +
          esc(
            (kind === "bookmarks" && folderOf(h.url)
              ? folderOf(h.url) + " · "
              : "") + h.url,
          ) +
          "</small></span><small>" +
          time +
          "</small></button>" +
          (kind === "bookmarks"
            ? '<button title="Classer dans un dossier" data-do="folder-edit" data-val="' +
              i +
              '">' +
              icon("folder") +
              "</button>"
            : "") +
          '<button data-do="remove" data-val="' +
          i +
          '" title="Retirer">' +
          icon("stop") +
          "</button></div>"
        );
      })
      .join("") ||
    '<p class="muted">' +
      (query
        ? "Aucun résultat."
        : kind === "history"
          ? "Aucune visite au cours des 60 derniers jours."
          : "Utilise l’étoile dans la barre d’adresse pour ajouter un favori.") +
      "</p>"
  );
}
function page(t) {
  if (t.view === "canvas") return board();
  if (t.view === "home") return home(t);
  if (t.view === "search") return aceSearchPage(t);
  let html = "";
  if (t.view === "settings")
    html = chromiumEdition ? chromiumSettings() : prefsHTML();
  if (t.view === "about")
    html =
      '<section id="update-diagnostics">' +
      aboutDiagnostics() +
      "</section>" +
      (installMode
        ? btn(
            "show-executable",
            "Afficher cette copie d’ACE dans son dossier",
            "folder",
          )
        : "") +
      (updatesEnabled
        ? '<div id="update-panel">' + updatePanel() + "</div>"
        : "") +
      updateOptions() +
      "<p>Développé en Rust avec Microsoft Edge WebView2.</p><p>Les préférences, les favoris et la session sont enregistrés sur cet ordinateur. Les onglets privés sont exclus de la session et de l’historique ACE. Les fichiers téléchargés restent sur le disque.</p>" +
      btn("settings", "Paramètres", "settings");
  if (t.view === "about" && chromiumEdition)
    html =
      "<h2>ACE {{VERSION}} · Aurora</h2><p>Chromium " +
      esc(webviewVersion) +
      "</p><p>Édition expérimentale. La session et les favoris restent sur cet appareil. Les onglets privés utilisent une session séparée en mémoire. Les téléchargements restent sur le disque.</p>";
  if (t.view === "about")
    html +=
      "<details><summary>Licence MIT</summary><p>" +
      esc($("#ace-license").content.textContent).replaceAll("\n", "<br>") +
      "</p></details>";
  if (t.view === "downloads") html = downloadPage(t);
  if (["history", "bookmarks"].includes(t.view))
    html =
      '<input class="field" id="filter" aria-label="Filtrer" placeholder="Filtrer par titre ou adresse">' +
      (t.view === "history"
        ? btn("clear", "Effacer l’historique", "history")
        : btn(
            "toggle-bar",
            s.showBar
              ? "Masquer la barre de favoris"
              : "Afficher la barre de favoris",
            "star",
          ) +
          btn("import", "Importer des favoris", "download") +
          btn("sync-settings", "Synchroniser", "sync")) +
      '<div id="list">' +
      list(t.view) +
      "</div>";
  return (
    '<div class="page"><h1>' +
    mark() +
    esc(views[t.view]) +
    "</h1>" +
    html +
    "</div>"
  );
}
function dismiss() {
  if (dialog === "lab") {
    stopOneVoice();
    oneSerial++;
    oneSlides = [];
  }
  if (dialog === "find-tabs") remoteTabs.clear();
  $('[data-do="menu"]').setAttribute("aria-expanded", "false");
  cancelHints();
  modal.removeAttribute("role");
  modal.removeAttribute("aria-label");
  modal.removeAttribute("aria-modal");
  dialog = "";
  overlay.hidden = true;
  modal.innerHTML = "";
  selection = -1;
  layout();
}
function popup(type, html) {
  if (dialog === "lab") {
    stopOneVoice();
    oneSerial++;
  }
  if (type !== "suggest") cancelHints();
  dialog = type;
  overlay.hidden = false;
  overlay.className = type;
  modal.innerHTML = html;
  limitCommands(modal);
  modal.removeAttribute("style");
  layout();
  if (type !== "suggest") {
    send("shell");
    modal.querySelector("input,button")?.focus({ preventScroll: true });
  } else {
    positionHints();
  }
}
const actions = [
  ["one", "ACE ONE · toutes les applications", "spark"],
  ["tools", "Outils ACE", "spark", "Ctrl+E"],
  ["new", "Nouvel onglet", "plus", "Ctrl+T"],
  ["new-window", "Nouvelle fenêtre", "window", "Ctrl+N"],
  ["private", "Onglet privé", "private", "Ctrl+Maj+N"],
  ["reopen", "Rouvrir le dernier onglet", "history", "Ctrl+Maj+T"],
  ["spaces", "Espaces de travail", "space"],
  ["find-tabs", "Rechercher dans les onglets", "window", "Ctrl+Maj+A"],
  ["search", "ACE Search", "search"],
  ["bookmarks", "Favoris", "star", "Ctrl+Maj+B"],
  ["history", "Historique", "history", "Ctrl+H"],
  ["downloads", "Téléchargements", "download", "Ctrl+J"],
  ["split", "Vue partagée", "split"],
  ["full", "Plein écran", "full", "F11"],
  ["settings", "Paramètres", "settings", "Ctrl+,"],
  ["about", "À propos d’ACE", "globe"],
];
function palette(q = "") {
  return (
    (dialog === "palette" || q ? actions.concat(toolsList) : actions)
      .filter((a) =>
        (a[1] + localize(a[1])).toLowerCase().includes(q.toLowerCase()),
      )
      .map((a) => btn(...a))
      .join("") + commandLinks(q)
  );
}
function context(t) {
  popup(
    "context",
    "<h2>" +
      esc(t.title.slice(0, 48)) +
      "</h2>" +
      btn("pin", t.pin ? "Désépingler" : "Épingler", "pin", "", t.id) +
      btn("group", "Classer dans un dossier", "folder", "", t.id) +
      (!t.private && t === active()
        ? btn("desk-add", "Ajouter à Canvas", "space") +
          btn("hub-topics", "Classer par sujet", "space") +
          btn("hub-flow", "Envoyer via ACE Flow", "sync")
        : "") +
      (web(t.url) && t === active()
        ? btn("reader", "Mode lecture", "document") +
          btn("capture-page", "Capturer la page", "edit")
        : "") +
      btn("duplicate", "Dupliquer", "plus", "", t.id) +
      (movable(t)
        ? btn(
            "move-window",
            "Déplacer vers une autre fenêtre",
            "window",
            "",
            t.id,
          )
        : "") +
      btn("close", "Fermer", "stop", "Ctrl+W", t.id),
  );
}
function chooseSpace(i) {
  if (!s.spaces[i]) return;
  rememberSpace();
  s.space = s.spaces[i];
  s.accent = s.accents?.[s.space] ?? 0;
  const t =
    local().find((t) => t.id === s.spaceLayouts[s.space]?.active) || local()[0];
  if (t) switchTo(t.id, true);
  else add();
  enterSpace();
}
function zoom(delta) {
  const t = active();
  t.zoom =
    delta === 0 ? 1 : Math.max(0.5, Math.min(2.5, t.zoom * 1.1 ** delta));
  cmd("zoom", t, { scale: t.zoom });
  save();
}
function act(a, v = "") {
  if (!s) return;
  if (unavailable(a))
    return toast("Cette fonction nécessite ACE pour Windows.");
  if (a === "update-copy-confirm") return copyDiagnostic();
  if (dialog === "menu" && ["minus", "more", "reset"].includes(a)) {
    zoom(a === "more" ? 1 : a === "minus" ? -1 : 0);
    $("#menu-zoom").textContent = Math.round(active().zoom * 100) + " %";
    return;
  }
  const searchEngine =
    pendingHints?.input.form?.id === "ace-search"
      ? searchMode()
      : s.search_engine;
  if (
    dialog === "one" &&
    s.oneAdaptive &&
    !active().private &&
    oneApps.some((row) => row[0] === a)
  ) {
    s.oneUse[a] = (Number(s.oneUse[a]) || 0) + 1;
    save();
  }
  if (dialog) dismiss();
  const t = active(),
    other = byId(v),
    i = Number(v);
  if (
    labAction(a, v) ||
    everywhereAction(a, v) ||
    auroraAction(a, v) ||
    infinityAction(a, v) ||
    orbitAction(a, v) ||
    relayAction(a, v) ||
    deskAction(a, v) ||
    hubAction(a, v) ||
    productivityAction(a, v) ||
    workspaceAction(a, v) ||
    featureAction(a, v) ||
    updateAction(a, t)
  )
    return;
  switch (a) {
    case "minimize":
    case "maximize":
      send(a);
      break;
    case "new-window":
      save();
      send("new-window");
      break;
    case "move-window":
      movePicker(other || t);
      break;
    case "move-to":
      moveTo(v);
      break;
    case "quit-all":
    case "quit":
      save();
      send(a);
      break;
    case "tab-position":
      s.vertical_tabs = !s.vertical_tabs;
      s.collapsed = false;
      render();
      break;
    case "bar-engines":
      addressEngines();
      break;
    case "bar-engine": {
      const draft = address.value;
      s.search_engine = v;
      render();
      address.value = draft;
      address.focus();
      address.setSelectionRange(draft.length, draft.length);
      refreshAddress();
      break;
    }
    case "clear-address":
      address.value = "";
      address.focus();
      refreshAddress();
      break;
    case "show-executable":
      send("show-executable");
      break;
    case "new":
      add(t.private);
      break;
    case "normal":
      add();
      break;
    case "private":
      add(true);
      break;
    case "close":
      closeTabById(other?.id ?? t.id);
      break;
    case "select":
      switchTo(i);
      if (active().url) cmd("focus");
      break;
    case "pin":
      if (other) {
        other.pin = !other.pin;
        strip();
        save();
      }
      break;
    case "duplicate":
      if (other?.pdf) act("open-pdf");
      else if (other) add(other.private, other.url);
      break;
    case "group":
      if (other)
        popup(
          "group",
          '<h2>Dossier d’onglets</h2><form data-id="' +
            i +
            '"><input class="field" maxlength="40" placeholder="Laisser vide pour retirer du dossier" value="' +
            esc(other.group) +
            '"><button class="primary">Enregistrer</button></form>',
        );
      break;
    case "reopen": {
      const old = closed.shift();
      if (old) add(false, old.url, old);
      else toast("Aucun onglet à rouvrir.");
      break;
    }
    case "back":
    case "forward":
      if (t[a]) cmd(a);
      break;
    case "reload":
      if (t.url && !t.live) render(false);
      else if (t.url) cmd(t.loading ? "stop" : "reload");
      else render(false);
      break;
    case "search": {
      const query = $("#search input")?.value || "";
      show("search");
      $("#ace-search input").value = query;
      break;
    }
    case "home":
    case "bookmarks":
    case "settings":
    case "history":
    case "about":
      show(a);
      break;
    case "downloads":
      show(a);
      break;
    case "star":
      if (t.url && !t.private) {
        const j = s.bookmarks.findIndex((b) => b.url === t.url);
        if (j >= 0) {
          s.bookmarks.splice(j, 1);
          s.bookmarkFolders = (s.bookmarkFolders || []).filter(
            (x) => x.url !== t.url,
          );
        } else s.bookmarks.unshift({ url: t.url, title: t.title });
        toolbar();
        save();
        if (s.syncOn) syncNow();
      }
      break;
    case "menu":
      aceMenu();
      break;
    case "menu-help":
      popup(
        "help",
        "<h2>Aide ACE</h2>" +
          btn("about", "À propos et mises à jour", "help") +
          btn("welcome", "Configurer ACE", "spark") +
          btn("palette", "Toutes les commandes", "command", "Ctrl+K"),
      );
      break;
    case "tab-groups":
      popup(
        "tab-groups",
        "<h2>Organiser les onglets</h2>" +
          btn(
            "group",
            "Classer cet onglet dans un dossier",
            "folder",
            "",
            t.id,
          ) +
          btn("spaces", "Espaces de travail", "space") +
          btn("duplicates", "Fermer les doublons", "split") +
          btn("reopen", "Rouvrir le dernier onglet", "history", "Ctrl+Maj+T"),
      );
      break;
    case "find-tabs":
      findTabs();
      break;
    case "go-tab": {
      const [target, id] = v.split("/").map(Number);
      if (target !== windowId) send("activate-tab", { target, id });
      else if (byId(id)) switchTo(id);
      break;
    }
    case "palette":
      popup(
        "palette",
        '<input class="field" placeholder="ACE Command · commandes, onglets, favoris et recherche"><div id="commands">' +
          palette() +
          "</div>",
      );
      break;
    case "minus":
      zoom(-1);
      break;
    case "reset":
      zoom(0);
      break;
    case "more":
      zoom(1);
      break;
    case "full":
      if (fullscreenOwner) setWebFullscreen(fullscreenOwner, false, true);
      else {
        browserFullscreen = !browserFullscreen;
        send("fullscreen", { enabled: browserFullscreen });
      }
      break;
    case "collapse":
    case "expand":
      s.vertical_tabs = true;
      s.collapsed = a === "collapse";
      render();
      break;
    case "quick":
      if (web(v)) navigate(v);
      break;
    case "spaces":
      popup(
        "spaces",
        "<h2>Espaces de travail</h2>" +
          btn("hub-spaces", "ACE Spaces · comptes séparés", "space") +
          s.spaces
            .map((name, i) =>
              btn("space", name, "space", name === s.space ? "Actif" : "", i),
            )
            .join("") +
          '<form><input class="field" maxlength="40" required placeholder="Nom du nouvel espace"><button class="primary">Créer un espace</button></form>',
      );
      break;
    case "space":
      chooseSpace(i);
      break;
    case "customize-tools":
      customizeTools();
      break;
    case "reset-tools":
      s.hiddenTools = ["find-tabs"];
      applyTools();
      save();
      customizeTools();
      break;
    case "accent":
      delete s.customColors[s.space];
      s.matchWall = false;
      s.accent = i;
      s.accents = { ...s.accents, [s.space]: i };
      render();
      break;
    case "clear":
      popup(
        "clear",
        '<h2>Effacer l’historique ACE ?</h2><p>Les favoris et les onglets ouverts seront conservés.</p><button data-do="cancel">Annuler</button> <button class="primary" data-do="confirm">Effacer</button>',
      );
      break;
    case "confirm":
      s.timeline = [];
      s.history = [];
      blockedTotals.clear();
      profileBlocked = 0;
      s.shieldWeek = [];
      s.siteIcons = {};
      render();
      break;
    case "remove":
      if (t.view === "bookmarks")
        s.bookmarkFolders = (s.bookmarkFolders || []).filter(
          (x) => x.url !== s.bookmarks[i].url,
        );
      s[t.view].splice(i, 1);
      if (t.view === "history") pruneIcons(s);
      $("#list").innerHTML = list(t.view, $("#filter").value);
      save();
      if (t.view === "bookmarks") {
        favoritesBar();
        if (s.syncOn) syncNow();
      }
      break;
    case "visit":
      navigate(s[t.view][i].url);
      break;
    case "suggestion":
      navigate(v);
      break;
    case "completion":
      runSearch(v, searchEngine);
      break;
    case "one-builder":
      if (!t.private) oneBuilder();
      break;
    case "one-open":
      if (!t.private && s.originTools[i])
        runSearch(s.originTools[i].query, "origin");
      break;
    case "one-remove":
      if (!t.private && s.originTools[i]) {
        s.originTools.splice(i, 1);
        save();
        oneBuilder();
      }
      break;
    case "one":
      if (!t.private) oneDashboard();
      break;
    case "origin-brief":
    case "origin-routine":
      if (!t.private) collectResearch(t, a);
      break;
    case "provider": {
      const input = $("#ace-search input");
      if (input.value.trim()) runSearch(input.value.trim(), v);
      else {
        input.focus();
        toast("Saisis une recherche avant de choisir le moteur.");
      }
      break;
    }
    case "fallback":
      runSearch(v, "brave");
      break;
    case "result":
      if (web(v)) add(t.private, v);
      break;
    case "engines":
      popup(
        "engines",
        "<h2>Moteur de recherche</h2>" +
          Object.entries(
            braveApi ? { ...engineNames, ace: "Brave API" } : engineNames,
          )
            .map(([key, name]) =>
              btn(
                "engine",
                name,
                "search",
                key === s.search_engine ? "Actuel" : "",
                key,
              ),
            )
            .join(""),
      );
      break;
    case "engine": {
      const value = $("#search input")?.value || "";
      s.search_engine = v;
      render();
      const input = $("#search input");
      if (input) {
        input.value = value;
        input.focus();
      } else address.focus();
      break;
    }
    case "custom":
      popup("custom", customShortcuts());
      break;
    case "split": {
      if (secondary) {
        secondary = 0;
        render(false);
        break;
      }
      const pool = local().filter(
        (x) => x.id !== t.id && x.url && x.private === t.private,
      );
      popup(
        "split",
        "<h2>Vue partagée</h2>" +
          (pool.length
            ? btn("desk-grid", "Disposition et tailles · 2 à 4 pages", "split")
            : "") +
          (!t.url
            ? "<p>Ouvre un site pour commencer.</p>"
            : pool.length
              ? pool
                  .map((x) => btn("pair", x.title, "split", "", x.id))
                  .join("")
              : "<p>Ouvre un second site dans cet espace.</p>"),
      );
      break;
    }
    case "pair":
      gridIds = [];
      secondary = i;
      render(false);
      break;
  }
}

function shortcut(k, shift) {
  const t = active();
  if (fullscreenOwner && ![187, 189, 48, 107, 109].includes(k)) {
    setWebFullscreen(fullscreenOwner, false, true);
    if (k === 27 || (k === 122 && !browserFullscreen)) return true;
  }
  if (shift && k >= 112 && k <= 119) {
    const a = bindings()[k - 112];
    if (Object.hasOwn(keyActions, a)) act(a);
    return true;
  }
  if (k === 70) {
    screenFocus(false);
    act("menu");
    return true;
  }
  if (k === 27) {
    if (side) closeSide();
    else if (document.body.classList.contains("focus-mode")) screenFocus(false);
    return true;
  }
  if (k === 77 && shift) {
    send("mini");
    return true;
  }
  if (k === 76) {
    screenFocus(false);
    dismiss();
    send("shell");
    address.focus();
    address.select();
    return true;
  }
  if (k === 9) {
    const tabs = local(),
      at = tabs.indexOf(t);
    switchTo(tabs[(at + (shift ? -1 : 1) + tabs.length) % tabs.length].id);
    return true;
  }
  if (k >= 49 && k <= 57) {
    const tab = k === 57 ? local().at(-1) : local()[k - 49];
    if (tab) switchTo(tab.id);
    return true;
  }
  const a = {
    65: shift ? "find-tabs" : null,
    69: "tools",
    77: "focus-mode",
    79: "open-pdf",
    66: "bookmarks",
    68: "star",
    72: "history",
    74: "downloads",
    75: "palette",
    78: shift ? "private" : "new-window",
    82: "reload",
    84: shift ? "reopen" : "new",
    87: "close",
    188: "settings",
    122: "full",
    187: "more",
    189: "minus",
    48: "reset",
    107: "more",
    109: "minus",
  }[k];
  if (a) {
    act(a);
    return true;
  }
  return false;
}
document.addEventListener("keydown", (e) => {
  if (!s || e.isComposing) return;
  if (e.altKey && !e.ctrlKey && e.code === "KeyF") {
    e.preventDefault();
    if (!e.repeat) shortcut(70, false);
    return;
  }
  if (
    dialog === "menu" &&
    ["Tab", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key) &&
    !e.ctrlKey &&
    !e.altKey
  ) {
    const items = Array.from(modal.querySelectorAll("button:not(:disabled)"));
    const index = items.indexOf(document.activeElement),
      n = items.length;
    const forward = e.key === "Tab" ? !e.shiftKey : e.key === "ArrowDown";
    items[
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? n - 1
          : (index + (forward ? 1 : -1) + n) % n
    ]?.focus();
    e.preventDefault();
    return;
  }
  if (dialog === "menu" && e.key === "Escape") {
    e.preventDefault();
    dismiss();
    $('[data-do="menu"]').focus();
    return;
  }
  if (e.key === "Escape" && $("#reader-view") && !dialog) {
    closeReader();
    return;
  }
  if (e.key === "Escape") {
    if (
      !dialog &&
      (fullscreenOwner ||
        side ||
        document.body.classList.contains("focus-mode"))
    ) {
      shortcut(27, false);
      return;
    }
    if (pendingHints) {
      dismiss();
      return;
    }
    if (dialog) dismiss();
    if (document.activeElement === address) {
      address.blur();
      toolbar();
    }
    return;
  }
  if (
    (e.key === "F11" ||
      ((e.ctrlKey || (chromiumEdition && e.metaKey)) &&
        !e.altKey &&
        e.keyCode !== 70)) &&
    shortcut(e.keyCode, e.shiftKey)
  ) {
    e.preventDefault();
    return;
  }
  if (e.key === "F5") {
    e.preventDefault();
    act("reload");
  }
  if (e.altKey && !e.ctrlKey && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
    act(e.key === "ArrowLeft" ? "back" : "forward");
    e.preventDefault();
  }
  if (["suggest", "palette", "find-tabs"].includes(dialog)) {
    const rows = Array.from(modal.querySelectorAll("button"));
    if (rows.length && ["ArrowUp", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
      selectHint(
        selection === -1 && e.key === "ArrowUp"
          ? rows.length - 1
          : (selection + (e.key === "ArrowDown" ? 1 : -1) + rows.length) %
              rows.length,
      );
    }
    if (
      e.key === "Enter" &&
      (selection >= 0 || dialog === "palette" || dialog === "find-tabs")
    ) {
      e.preventDefault();
      rows[Math.max(0, selection)]?.click();
    }
  }
  if (e.key === "Enter" && e.target.classList.contains("tab")) e.target.click();
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target,
    inputs = Array.from(f.querySelectorAll("input")),
    val = inputs[0]?.value.trim() || "";
  if (f.id === "origin-tool") {
    const query = inputs[1].value.trim();
    if (!active().private && val && query) {
      if (s.originTools.length >= 20) return toast("Limite de 20 outils.");
      s.originTools.unshift({ name: val, query });
      save();
      oneBuilder();
    }
    return;
  }
  if (
    infinityForm(f, val) ||
    orbitForm(f, val) ||
    relayForm(f, val) ||
    deskForm(f, val) ||
    hubForm(f, val)
  )
    return;
  if (f.id === "account-form") {
    if (!val || syncPending) return;
    const account = f.dataset.mode === "create" ? { name: val } : { code: val };
    inputs[0].value = "";
    dismiss();
    syncNow(true, account);
    syncMenu();
    return;
  }
  if (productivityForm(f, val)) return;
  if (f.id === "ask-page") {
    if (val) {
      dismiss();
      analyze("ask", val);
    }
    return;
  }
  if (f.id === "peek-form") {
    dismiss();
    peek(target(val, s.search_engine));
    return;
  }
  if (f.id === "ace-search") {
    dismiss();
    runSearch(val, searchMode());
    return;
  }
  if (f.id === "search" || f.id === "bar") {
    dismiss();
    navigate(val);
    return;
  }
  if (dialog === "spaces" && val) {
    if (!s.spaces.includes(val)) s.spaces.push(val);
    dismiss();
    chooseSpace(s.spaces.indexOf(val));
  } else if (dialog === "group") {
    byId(f.dataset.id).group = val;
    dismiss();
    render();
  } else if (dialog === "custom") {
    if (!saveShortcuts(f)) return;
    dismiss();
    render();
  }
});
document.addEventListener("input", (e) => {
  const el = e.target;
  if (el === address || el.matches("#search input,#ace-search input")) {
    if (el === address) refreshAddress();
    if (e.isComposing) dismiss();
    else suggestions(el);
  }
  if (el.id === "tab-query") filterOpenTabs();
  if (el.id === "filter") $("#list").innerHTML = list(active().view, el.value);
  if (dialog === "palette") {
    selection = -1;
    $("#commands").innerHTML = palette(el.value);
  }
  if (el.dataset.pref === "sidebar_width") {
    s.sidebar_width = Number(el.value);
    $("output").textContent = el.value + " px";
    appearance();
  }
});
document.addEventListener("change", (e) => {
  const k = e.target.dataset.pref;
  if (!k) return;
  const val = e.target.value;
  s[k] =
    k === "sidebar_width"
      ? Number(val)
      : val === "true"
        ? true
        : val === "false"
          ? false
          : val;
  if (k === "performanceMode" && s.performanceMode === "balanced")
    trimPreviews();
  if (k === "oneLocal" && s.oneLocal) {
    s.autoLive = false;
    s.cloudAuto = false;
    s.syncOn = false;
    s.search_engine = "origin";
    s.suggestions = "local";
    toast(
      "Synchronisation suspendue. Les sites ouverts et mises à jour restent en ligne.",
    );
  }
  if (k === "cleanLinks") s.tabs.forEach(applyLinkPolicy);
  if (k === "gameMode") {
    updateGame();
    if (s.gameMode === "auto") send("gaming");
  }
  if (k === "widgetSide") s.widgetPositions = {};
  if (k === "language") changeLanguage();
  if (k === "battery") send("power");
  if (k === "weeklyShield") {
    if (!s.weeklyShield) s.shieldWeek = [];
    reportWeek();
  }
  if (k === "memoryOptIn" && dialog === "memory") memory(false);
  if (k === "vertical_tabs") s.collapsed = false;
  if (["oneSort", "passwords", "autofill", "block_ads"].includes(k)) {
    sendPolicy();
    if (dialog === "privacy") act("protection");
  }
  if (k === "clearOnExit" && s.clearOnExit)
    toast("Les données des sites seront supprimées à la fermeture.");
  if (k === "extensions") extensionMenu();
  if (
    (k === "previews" && !s.previews) ||
    (k === "performanceMode" && savingEnergy())
  )
    for (const t of s.tabs) delete t.thumbnail;
  if (k === "auto_updates") {
    send("update-mode", { enable: s.auto_updates });
    if (s.auto_updates) autoCheck(true);
  }
  const top = main.scrollTop;
  render();
  if (active().view === "settings") main.scrollTop = top;
});
address.onfocus = () => {
  address.select();
  refreshAddress();
};
address.onblur = () => refreshAddress();
$("#bar").addEventListener("mousedown", (e) => {
  if (e.target.closest("button") && document.activeElement === address)
    e.preventDefault();
});
modal.addEventListener("mousedown", (e) => {
  if (dialog === "suggest") e.preventDefault();
});
document.addEventListener("focusout", (e) => {
  if (e.target === pendingHints?.input) {
    if (dialog === "suggest") dismiss();
    else cancelHints();
  }
});
window.addEventListener("resize", () => {
  if (s) address.placeholder = addressHint();
  if (fullscreenOwner) layout();
  if (dialog === "menu") positionMenu();
  if (dialog === "suggest") positionHints();
});
main.addEventListener("scroll", () => {
  if (dialog === "suggest") dismiss();
});
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-do]");
  if (el) {
    act(el.dataset.do, el.dataset.val ?? el.closest("[data-id]")?.dataset.id);
  } else if (e.target === overlay) dismiss();
});
document.addEventListener("auxclick", (e) => {
  const tab = e.target.closest(".tab");
  if (tab && e.button === 1) closeTabById(+tab.dataset.id);
});
document.addEventListener("contextmenu", (e) => {
  const tab = e.target.closest(".tab");
  if (tab) {
    e.preventDefault();
    context(byId(tab.dataset.id));
  }
});
document.addEventListener("dragstart", (e) => {
  const tab = e.target.closest(".tab");
  if (tab) {
    drag = byId(tab.dataset.id);
    e.dataTransfer.setData("text/plain", String(drag.id));
  }
});
document.addEventListener("dragover", (e) => {
  if (drag && e.target.closest(".tab")) e.preventDefault();
});
document.addEventListener("dragend", () => (drag = null));
document.addEventListener("drop", (e) => {
  const tab = e.target.closest(".tab");
  if (!tab || !drag) return;
  e.preventDefault();
  const dest = byId(tab.dataset.id),
    i = s.tabs.indexOf(dest);
  drag.group = dest.group;
  drag.pin = dest.pin;
  s.tabs.splice(s.tabs.indexOf(drag), 1);
  s.tabs.splice(i, 0, drag);
  drag = null;
  strip();
  save();
});
$("#resize").onpointerdown = (e) => {
  const el = e.target;
  el.setPointerCapture(e.pointerId);
  const refresh = perFrame(() =>
    document.documentElement.style.setProperty(
      "--width",
      s.sidebar_width + "px",
    ),
  );
  el.onpointermove = (e) => {
    s.sidebar_width = Math.round(Math.min(360, Math.max(190, e.clientX)));
    refresh();
    if ($("output")) {
      $("output").textContent = s.sidebar_width + " px";
      $("[type=range]").value = s.sidebar_width;
    }
  };
  el.onlostpointercapture = () => {
    el.onpointermove = null;
    save();
  };
};
window.aceReceive = (m) => {
  if (!s && m.event === "error") {
    toast(m.message);
    return;
  }
  if (m.event === "lock") {
    stopOneVoice();
    oneCapture = null;
    showRecording();
    oneSlides = [];
    lockScreen(m.locked);
    return;
  }
  if (
    sessionLocked &&
    m.event !== "error" &&
    m.event !== "download" &&
    m.event !== "progress" &&
    m.event !== "shared" &&
    m.event !== "update"
  )
    return;

  if (s && labEvent(m)) return;
  if (m.event === "window-state") {
    const b = $('#caption [data-do="maximize"]');
    b.title = m.maximized ? "Restaurer" : "Agrandir";
    b.innerHTML = icon(m.maximized ? "restore" : "maximize");
    return;
  }
  if (m.event === "init") {
    braveApi = !!m.braveApi;
    capture = m.capture;
    installMode = m.installMode || "";
    webviewVersion = /^\d+(?:\.\d+){3}$/.test(m.webviewVersion)
      ? m.webviewVersion
      : "Indisponible";
    executablePath = m.executable || "";
    updateJournal = m.updateJournal === undefined ? [] : m.updateJournal;
    personalWall = m.wallpaper || "";
    if (m.profiles) profiles = m.profiles;
    extensionsActive = !!m.extensions;
    updatesEnabled = !!m.updates && !capture;
    stripCache = null;
    s = restore({ suspend: true, ...m.state });
    if (!braveApi && s.search_engine === "ace") s.search_engine = "origin";
    seq = s.tabs.reduce((max, t) => Math.max(max, t.id), 0);
    chromiumEdition = m.runtime === "chromium";
    if (chromiumEdition) {
      s.previews = false;
      s.block_ads = false;
      if (m.state?.suspend === undefined) s.suspend = false;
    }
    initWindow(m);
    restoreSpaceLayout();
    if (!capture && s.gameMode === "auto") send("gaming");
    if (m.savedTabs) {
      restorePages(m.savedTabs);
      if (m.project?.grid?.length > 1) {
        gridIds = m.project.grid.map((i) => s.tabs[i]?.id).filter(Boolean);
        if (gridIds.includes(s.active)) {
          secondary = gridIds.find((id) => id !== s.active) || 0;
          const proportion = (n) =>
            Number.isFinite(n) ? Math.max(25, Math.min(75, n)) : 50;
          gridRatio = proportion(m.project.ratio);
          gridHeight = proportion(m.project.height);
        }
      }
    }
    startServices(m);
    startOrbit(m);
    if (m.view === "diagnostic" && capture)
      add(true, "https://diagnostic.ace.invalid/");
    else if (
      m.url &&
      (m.url === "ace://search" ||
        (["ace", "origin"].includes(s.search_engine) && !addressUrl(m.url)))
    ) {
      add();
      navigate(m.url);
    } else if (m.url) add(false, target(m.url, s.search_engine));
    else if (Object.hasOwn(views, m.view)) show(m.view);
    else render(false);
    if (windowId && !capture) save();
    if (m.blankWindow && !m.savedTabs) {
      send("shell");
      address.focus();
    }
    startUpdateChecks();
    if (s.syncOn && windowId <= 1) syncNow();
    if (m.savedTabs && ["inf-plan", "desk-ai", "desk-time"].includes(m.after))
      act(m.after);
    if (m.first) welcome();
    else if (m.interrupted && !capture && s.restore)
      toast("Session récupérée après une fermeture inattendue.");
    return;
  }
  if (
    m.id &&
    byId(m.id)?.unloaded &&
    [
      "finish",
      "start",
      "title",
      "location",
      "audio",
      "thumbnail",
      "suspended",
      "close",
      "popup",
    ].includes(m.event)
  )
    return;
  if (productivityMessage(m)) return;
  if (windowMessage(m)) return;
  if (m.event === "web-fullscreen") {
    setWebFullscreen(m.id, m.enabled);
    return;
  }
  if (fullscreenOwner && (m.event === "key" || m.event === "focused")) {
    if (m.id !== fullscreenOwner || m.event === "focused") return;
    if (m.code === 27 || m.code === 122) {
      shortcut(m.code, m.shift);
      return;
    }
  }
  if (
    fullscreenOwner === m.id &&
    (m.event === "start" || m.event === "close")
  ) {
    setWebFullscreen(m.id, false);
  }
  if (m.event === "screens") return screenList(m.items);
  if (infinityEvent(m) || orbitEvent(m) || relayEvent(m) || serviceMessage(m))
    return;
  hubMessage(m);
  if (workspaceMessage(m) || featureMessage(m)) return;
  if (m.event === "update") {
    updateMessage(m);
    return;
  }
  if (m.event === "suggestions") {
    if (
      pendingHints &&
      pendingHints.request === m.request &&
      pendingHints.id === m.id &&
      m.items?.length
    )
      displayHints(pendingHints, m.items);
    return;
  }
  if (m.event === "results") {
    receiveResults(byId(m.id), m);
    return;
  }
  if (m.event === "error") {
    saved = {};
    const tab = byId(m.id);
    if (tab) {
      tab.loading = false;
      toolbar();
      const panel = document.querySelector('.pane[data-pane="' + tab.id + '"]');
      if (panel) panel.textContent = m.message;
    }
    toast(m.message);
    return;
  }
  const t = byId(m.id) || (m.event === "download" && backgroundTabs.get(m.id));
  if (!t) return;
  switch (m.event) {
    case "focused":
    case "key":
      if (t.id !== s.active && paneVisible(t.id)) {
        secondary = gridIds.find((x) => x !== t.id) || s.active;
        s.active = t.id;
        toolbar();
        strip();
        save();
      }
      if (m.event === "key") shortcut(m.code, m.shift);
      break;
    case "popup":
      add(t.private, m.url);
      break;
    case "close":
      closeTabById(t.id);
      break;
    case "title":
      if (t.title === m.title) return;
      t.title = m.title || t.url;
      if (!t.private && s.history[0]?.url === t.url)
        s.history[0].title = t.title;
      strip();
      toolbar();
      save();
      break;
    case "location":
      if (m.url !== t.url) {
        delete t.translated;
        delete t.aiRequest;
      }
      if (
        web(t.url) &&
        web(m.url) &&
        new URL(t.url).origin !== new URL(m.url).origin
      )
        t.icon = "";
      t.url = m.url;
      t.back = m.back;
      t.forward = m.forward;
      toolbar();
      save();
      break;
    case "start":
      if (t === active() && $("#reader-view")) closeReader();
      if (side?.tab === t.id && !side.chat) closeSide();
      t.blocked = 0;
      delete t.blockedHosts;
      delete t.thumbnail;
      t.playing = t.pausedByAce = t.hadMedia = false;
      t.url = m.url;
      t.loading = true;
      t.icon = "";
      toolbar();
      break;
    case "finish":
      t.url = m.url;
      t.loading = false;
      remember(s, t);
      scheduleContinuity(t);
      applyLinkPolicy(t);
      if (s.notes.some((n) => n.url === t.url && n.quote)) sendMarks(t);
      if (t === active() && s.siteTheme) appearance();
      refreshSites(t);
      requestSiteIcon(t);
      if (t === active() && !t.private) {
        if (s.previews && !savingEnergy())
          setTimeout(() => {
            if (
              byId(t.id) === t &&
              t === active() &&
              !dialog &&
              s.previews &&
              !savingEnergy()
            )
              cmd("thumbnail", t);
          }, 750);
        if (s.auto_translate) analyze("automatic");
      }
      strip();
      toolbar();
      save();
      break;
    case "icon":
      if (
        t.private ||
        iconSize(m.icon) < 12 ||
        iconSize(m.icon) < iconSize(t.icon) ||
        (m.enhanced && m.url !== t.url) ||
        !web(m.url) ||
        !web(t.url) ||
        new URL(m.url).origin !== new URL(t.url).origin
      )
        break;
      t.icon = m.icon;
      refreshSites(t);
      save();
      strip();
      break;
    case "download":
      if (!t.transfers?.size) delete t.progress;
      activity(
        m.ok
          ? "Téléchargement terminé · " + m.name
          : "Téléchargement interrompu",
        t.private,
      );
      if (backgroundTabs.has(m.id) && !t.transfers?.size) {
        backgroundTabs.delete(m.id);
        send("drop", { id: m.id });
      }
      if (!t.private || byId(m.id))
        downloads.unshift({ ...m, private: t.private });
      downloads.splice(150);
      refreshDownloads();
      break;
  }
};
function canSleep(t, manual = false) {
  return (
    t.live &&
    !paneVisible(t.id) &&
    !t.loading &&
    !t.playing &&
    t.progress == null &&
    !t.transfers?.size &&
    !t.pdf &&
    (manual ? t.private === active().private : !t.pin && !t.private)
  );
}
function sleepTab(t) {
  delete t.thumbnail;
  delete t.suspendedAt;
  t.asleep = true;
  cmd("sleep", t);
}
function wakeTab(t) {
  delete t.suspendedAt;
  delete t.suspendedUrl;
  t.asleep = false;
  t.used = Date.now();
  cmd("wake", t);
}
function suspendIdle(manual = false) {
  if (!s || (!manual && !s.suspend)) return;
  const now = Date.now();
  let changed = false;
  for (const t of s.tabs) {
    if (!canSleep(t, manual)) continue;
    if (t.asleep) {
      // Only a successful native suspension of a restorable page permits eviction.
      if (
        manual ||
        !t.suspendedAt ||
        t.back ||
        t.forward ||
        s.performanceMode === "fast" ||
        now - t.suspendedAt < (s.performanceMode === "eco" ? 5 : 30) * 60000 ||
        !safePage(t) ||
        t.url !== t.suspendedUrl
      )
        continue;
      cmd("drop", t);
      t.live = t.asleep = false;
      t.unloaded = true;
      delete t.suspendedAt;
      delete t.suspendedUrl;
    } else {
      if (!manual && now - t.used < adaptiveDelay(t) * 60000) continue;
      sleepTab(t);
    }
    changed = true;
  }
  if (changed) strip();
}
setInterval(suspendIdle, 30000);
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
$("#brand").innerHTML = wordmark();
$("#plus").innerHTML =
  icon("plus") + "<span>Nouvel onglet</span><kbd>Ctrl T</kbd>";
$("nav").innerHTML =
  btn("history", "Historique", "history") +
  btn("bookmarks", "Favoris", "star") +
  btn("settings", "Paramètres", "settings");
setupFeatures();
window.ipc.listen?.((m) => window.aceReceive(m));
send("ready");
