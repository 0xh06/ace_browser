"use strict";
let windowId = 0,
  windowRevision = 0,
  windowIds = [],
  sharedBaseline = {};
const localFields = new Set([
  "spaceLayouts",
  "timeline",
  "tabs",
  "space",
  "accent",
  "active",
  "vertical_tabs",
  "sidebar_width",
  "collapsed",
  "auto_sidebar",
  "floating",
  "bounds",
]);

function initWindow(m) {
  windowId = m.windowId || 0;
  windowIds = [windowId];
  if (!windowId) return;
  // Give each shell its own range so a live view keeps its id after a move.
  seq = windowId * 1_000_000;
  const selected = active();
  const ids = new Map();
  for (const tab of s.tabs) {
    ids.set(tab.id, ++seq);
    tab.id = seq;
  }
  for (const l of Object.values(s.spaceLayouts)) {
    l.active = ids.get(l.active);
    l.grid = l.grid.map((id) => ids.get(id));
  }
  s.active = selected.id;
  sharedBaseline = {};
  for (const [key, value] of Object.entries(s))
    if (!localFields.has(key)) sharedBaseline[key] = JSON.stringify(value);
}

function windowChanges(state) {
  const changed = [],
    edits = {};
  for (const [key, value] of Object.entries(state)) {
    if (localFields.has(key)) continue;
    const next = JSON.stringify(value);
    if (next === sharedBaseline[key]) continue;
    changed.push(key);
    if (["bookmarks", "history", "notes", "chats"].includes(key)) {
      const field = key === "notes" || key === "chats" ? "id" : "url";
      const index = (rows) =>
        new Map(rows.map((row) => [row[field], JSON.stringify(row)]));
      const before = index(JSON.parse(sharedBaseline[key] || "[]")),
        after = index(value);
      edits[key] = [...new Set([...before.keys(), ...after.keys()])].filter(
        (url) => before.get(url) !== after.get(url),
      );
    }
    sharedBaseline[key] = next;
  }
  return { changed, edits, revision: windowRevision };
}

function sharedMessage(m) {
  let refresh = false;
  for (const [key, value] of Object.entries(m.patch)) {
    if (localFields.has(key)) continue;
    const serialized = JSON.stringify(value);
    if (serialized === sharedBaseline[key]) continue;
    if (
      m.source === windowId &&
      !["bookmarks", "history", "notes", "chats"].includes(key)
    )
      continue;
    sharedBaseline[key] = serialized;
    if (key === "history" || key === "bookmarks") saved[key] = serialized;
    s[key] = value;
    refresh = true;
  }
  if (!refresh) return;
  if ("oneSort" in m.patch) sendPolicy();
  if ("language" in m.patch) changeLanguage();
  if ("board" in m.patch && active().view === "canvas") {
    for (const [card, id] of canvasViews)
      if (!s.board.some((c) => c.id === card)) {
        send("drop", { id });
        canvasViews.delete(card);
      }
    render(false);
  }
  if ("notes" in m.patch) for (const t of s.tabs) if (safePage(t)) sendMarks(t);
  if ("cleanLinks" in m.patch) s.tabs.forEach(applyLinkPolicy);
  appearance();
  toolbar();
  if (m.patch.suggestions === "off" && pendingHints) dismiss();
  if ("auto_updates" in m.patch) updateNotice();
  if ($("#sync-status")) $("#sync-status").textContent = syncStatus();
  if (dialog === "passwords" || dialog === "privacy") {
    for (const el of modal.querySelectorAll("[data-pref]"))
      el.value = String(s[el.dataset.pref]);
  }
  if (m.patch.restore === true && m.source !== windowId) save();
  if (active().view === "home") {
    const tiles = $(".shortcuts");
    if (tiles) tiles.innerHTML = shortcutTiles(active());
    if (m.patch.search_engine && $("#search input"))
      $("#search input").placeholder = "Rechercher avec " + engineLabel();
  } else if (["bookmarks", "history"].includes(active().view) && $("#list")) {
    $("#list").innerHTML = list(active().view, $("#filter")?.value || "");
  } else if (active().view === "settings" || active().view === "about") {
    for (const el of document.querySelectorAll("[data-pref]"))
      if (Object.hasOwn(m.patch, el.dataset.pref))
        el.value = String(s[el.dataset.pref]);
  }
}
function movable(tab) {
  return (
    tab && !tab.private && !tab.pdf && web(tab.url) && tab.progress == null
  );
}
function movePicker(tab) {
  if (!movable(tab)) return;
  popup(
    "move",
    "<h2>Déplacer vers une autre fenêtre</h2>" +
      '<p class="muted ellipsis">' +
      esc(tab.title) +
      "</p>" +
      windowIds
        .filter((id) => id !== windowId)
        .map((id) =>
          btn("move-to", "Fenêtre " + id, "window", "", tab.id + "/" + id),
        )
        .join("") +
      btn("move-to", "Nouvelle fenêtre", "plus", "", tab.id + "/new") +
      btn("cancel", "Annuler", "stop"),
  );
}
function moveTo(value) {
  const [id, target] = value.split("/");
  const tab = byId(id);
  if (!movable(tab)) return;
  if (tab.id === fullscreenOwner) setWebFullscreen(tab.id, false, true);
  ensure(tab);
  const { title, url, zoom, group, pin, icon, loading, playing } = tab;
  send("move-tab", {
    target: target === "new" ? null : Number(target),
    tab: { id: tab.id, title, url, zoom, group, pin, icon, loading, playing },
  });
}
function windowMessage(m) {
  switch (m.event) {
    case "request-tabs":
      if (m.source !== windowId)
        send("tab-list", {
          target: m.source,
          request: m.request,
          tabs: String(m.request).startsWith("group-")
            ? normalPages()
            : searchableTabs(),
        });
      break;
    case "tab-list":
      if (
        dialog === "find-tabs" &&
        m.request === tabRequest &&
        windowIds.includes(m.source)
      ) {
        remoteTabs.set(m.source, m.tabs);
        filterOpenTabs();
      }
      break;
    case "activate-tab":
      if (byId(m.id) && !byId(m.id).private && !byId(m.id).pdf) {
        if (dialog) dismiss();
        switchTo(m.id);
        if (active().url) cmd("focus");
      } else toast("Cet onglet a été fermé.");
      break;
    case "save-error":
      for (const [key, previous] of Object.entries(m.baseline)) {
        if (previous == null) delete sharedBaseline[key];
        else sharedBaseline[key] = JSON.stringify(previous);
        delete saved[key];
      }
      toast(
        "Enregistrement impossible. ACE réessaiera à la prochaine modification. " +
          m.message,
      );
      break;
    case "windows":
      windowIds = m.ids;
      toolbar();
      break;
    case "shared":
      sharedMessage(m);
      break;
    case "background":
      personalWall = m.image;
      featureAppearance();
      break;
    case "tab-out":
      windowRevision = m.revision;
      if (!byId(m.id)) break;
      closeTab(s, m.id, [], ++seq);
      if (secondary === m.id) secondary = 0;
      render();
      break;
    case "tab-in": {
      windowRevision = m.revision;
      if (dialog) dismiss();
      const old = active();
      if (
        s.tabs.length === 1 &&
        old.view === "home" &&
        !old.private &&
        !old.pin &&
        !old.url
      )
        s.tabs = [];
      const tab = {
        ...fresh(m.tab.id, s.space),
        ...m.tab,
        live: true,
        view: "web",
        private: false,
      };
      s.tabs.push(tab);
      switchTo(tab.id);
      cmd("focus", tab);
      break;
    }
    default:
      return false;
  }
  return true;
}

let tabRequest = 0;
const remoteTabs = new Map();
function searchableTabs() {
  return s.tabs
    .filter((t) => !t.private && !t.pdf)
    .map(({ id, title, url, space }) => ({ id, title, url, space }));
}
function findTabs() {
  remoteTabs.clear();
  popup(
    "find-tabs",
    '<h2>Onglets ouverts</h2><input class="field" id="tab-query" aria-label="Rechercher dans les onglets" placeholder="Titre, adresse ou espace…" autocomplete="off"><div id="tab-results"></div>',
  );
  filterOpenTabs();
  if (!active().private && windowIds.length > 1)
    send("list-tabs", { request: ++tabRequest });
}
function filterOpenTabs() {
  const normalize = (text) =>
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const query = normalize($("#tab-query").value.trim()).split(/\s+/);
  const groups = active().private
    ? [[windowId, s.tabs.filter((t) => t.private)]]
    : [[windowId, searchableTabs()], ...remoteTabs];
  const rows = [];
  for (const [win, tabs] of groups) {
    for (const t of tabs) {
      const text = normalize([t.title, t.url, t.space].join(" "));
      if (!query.every((term) => text.includes(term))) continue;
      rows.push(
        btn(
          "go-tab",
          t.title || t.url,
          "window",
          t.space + " · Fenêtre " + (win || 1),
          win + "/" + t.id,
        ),
      );
    }
  }
  selection = -1;
  $("#tab-results").innerHTML =
    rows.join("") || '<p class="muted">Aucun onglet trouvé.</p>';
}
