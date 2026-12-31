"use strict";
const backgroundTabs = new Map();
let groupRequest = null,
  groupSequence = 0;
const keyActions = {
  reader: "Mode lecture",
  "capture-page": "Capturer la page",
  sessions: "Sessions",
  bookmarks: "Favoris",
  history: "Historique",
  downloads: "Téléchargements",
  assistant: "ACE AI",
  boost: "ACE Boost",
  "find-tabs": "Onglets ouverts",
  "focus-mode": "ACE Focus",
  settings: "Paramètres",
  "toggle-bar": "Barre de favoris",
  protection: "Protection",
};
const defaultBindings = [
  "reader",
  "capture-page",
  "sessions",
  "toggle-bar",
  "assistant",
  "boost",
  "downloads",
  "find-tabs",
];
function bindings() {
  return Array.isArray(s.bindings) ? s.bindings : defaultBindings;
}
function keyboardPanel() {
  popup(
    "bindings",
    '<h2>Raccourcis clavier</h2><p class="muted">Associe une action à chaque combinaison. Les raccourcis habituels restent disponibles.</p>' +
      defaultBindings
        .map(
          (_, i) =>
            '<label class="row"><span>Ctrl + Maj + F' +
            (i + 1) +
            '</span><select data-binding="' +
            i +
            '"><option value="">Aucune action</option>' +
            Object.entries(keyActions)
              .map(
                ([key, name]) =>
                  '<option value="' +
                  key +
                  '" ' +
                  (bindings()[i] === key ? "selected" : "") +
                  ">" +
                  name +
                  "</option>",
              )
              .join("") +
            "</select></label>",
        )
        .join("") +
      '<div class="tool-footer"><button data-do="reset-bindings">Réinitialiser</button><button class="primary" data-do="cancel">Terminé</button></div>',
  );
}
function normalPages() {
  return s.tabs
    .filter(
      (t) =>
        !t.private &&
        !t.pdf &&
        web(t.url) &&
        !new URL(t.url).username &&
        !new URL(t.url).password,
    )
    .map(({ url, title, space, pin, group, id, zoom }) => ({
      url,
      title,
      space,
      pin,
      group,
      zoom,
      selected: id === s.active,
    }));
}
function sessionsPanel() {
  popup(
    "sessions",
    '<h2>Sessions</h2><p class="muted">Enregistre les pages web de toutes les fenêtres de ce profil. Les onglets privés et les PDF locaux sont exclus. Les sessions sont locales sauf si tu partages une copie depuis Mes appareils et sauvegardes.</p>' +
      '<form id="save-session" class="row"><input class="field" maxlength="60" placeholder="Nom de la session" aria-label="Nom de la session" required><button class="primary">Enregistrer</button></form>' +
      (s.sessions || [])
        .map(
          (entry, i) =>
            '<div class="row session-row">' +
            btn(
              "open-session",
              entry.name,
              "window",
              entry.groups.length +
                " fen. · " +
                entry.groups.flat().length +
                " ong.",
              i,
            ) +
            '<button title="Supprimer la session" data-do="remove-session" data-val="' +
            i +
            '">' +
            icon("trash") +
            "</button></div>",
        )
        .join(""),
  );
}
function collectGroup(name) {
  if (!name) return;
  const pending = (groupRequest = {
    name,
    token: "group-" + ++groupSequence,
    waiting: new Set(windowIds.filter((id) => id !== windowId)),
    groups: [normalPages()],
  });
  if (!pending.waiting.size) return finishGroup();
  send("list-tabs", { request: pending.token });
  setTimeout(() => {
    if (pending === groupRequest) {
      groupRequest = null;
      toast("Une fenêtre n’a pas répondu. Réessaie.");
    }
  }, 6000);
}
function finishGroup() {
  const { name, groups } = groupRequest;
  groupRequest = null;
  const windows = groups.filter((items) => items.length);
  if (!windows.length)
    return toast("Ouvre une page standard avant d’enregistrer.");
  if (windows.length > 16 || windows.flat().length > 500)
    return toast("Maximum de 16 fenêtres et 500 onglets par session.");
  s.sessions = [{ name, groups: windows }, ...(s.sessions || [])];
  save();
  sessionsPanel();
}
function restorePages(tabs) {
  const valid = tabs.filter((t) => !t.private && !t.pdf && web(t.url));
  if (!valid.length) return;
  s.tabs = valid.map((row) => ({
    ...fresh(++seq, row.space || s.space),
    url: row.url,
    title: row.title || row.url,
    view: "web",
    group: row.group || "",
    pin: !!row.pin,
    zoom: row.zoom || 1,
  }));
  for (const t of s.tabs)
    if (!s.spaces.includes(t.space)) s.spaces.push(t.space);
  const index = Math.max(
    0,
    valid.findIndex((t) => t.selected),
  );
  s.active = s.tabs[index].id;
  s.space = s.tabs[index].space;
}
function folderOf(url) {
  return s.bookmarkFolders?.find((row) => row.url === url)?.name || "";
}
function favoritesBar() {
  const el = $("#favorites-bar");
  el.hidden = !s.showBar || active().private;
  if (el.hidden) {
    el.innerHTML = "";
    return;
  }
  const names = new Set();
  let html = "";
  for (const [i, b] of s.bookmarks.entries()) {
    const name = folderOf(b.url);
    if (name && names.has(name)) continue;
    if (name) names.add(name);
    html += name
      ? btn("folder-open", name, "folder", "", name)
      : btn("bar-visit", b.title || b.url, "star", "", i);
  }
  el.innerHTML =
    html || btn("bookmarks", "Ajouter des favoris avec Ctrl+D", "star");
}
function folderEdit(i) {
  const b = s.bookmarks[i];
  if (!b) return;
  popup(
    "folder-edit",
    '<h2>Classer le favori</h2><p class="ellipsis">' +
      esc(b.title) +
      '</p><form id="choose-folder" data-url="' +
      esc(b.url) +
      '"><label>Dossier<input class="field" list="folders" maxlength="48" value="' +
      esc(folderOf(b.url)) +
      '" placeholder="Sans dossier"></label><datalist id="folders">' +
      [...new Set((s.bookmarkFolders || []).map((x) => x.name))]
        .map((x) => '<option value="' + esc(x) + '"></option>')
        .join("") +
      '</datalist><div class="tool-footer"><button type="button" data-do="cancel">Annuler</button><button class="primary">Enregistrer</button></div></form>',
  );
}
function closeReader() {
  $("#reader-view")?.remove();
  layout();
}
function readerPage(m) {
  if (m.id !== s.active || m.url !== active().url) return;
  if (!m.text) return toast("Aucun article lisible sur cette page.");
  closeReader();
  const view = document.createElement("section");
  view.id = "reader-view";
  view.tabIndex = -1;
  view.innerHTML =
    '<div class="reader-tools">' +
    btn("reader-smaller", "A−") +
    btn("reader-larger", "A+") +
    btn("reader-close", "Fermer", "stop") +
    "</div><article><small>" +
    esc(new URL(m.url).hostname) +
    "</small><h1>" +
    esc(active().title) +
    "</h1></article>";
  for (const line of m.text.split(/\n+/)) {
    const p = document.createElement("p");
    p.textContent = line;
    view.querySelector("article").append(p);
  }
  main.append(view);
  view.focus();
  layout();
}
function productivityAction(a, v) {
  const t = active();
  switch (a) {
    case "prepare-model":
      popup(
        "prepare-model",
        "<h2>Installer " +
          esc(s.aiModel) +
          " ?</h2><p>Ollama téléchargera plusieurs Go sur ce PC. Laisse-le ouvert pendant le téléchargement.</p>" +
          btn("pull-model", "Installer", "download") +
          btn("cancel", "Annuler", "stop"),
      );
      break;
    case "pull-model":
      send("model-install", { model: s.aiModel });
      toast("Téléchargement demandé à Ollama");
      break;
    case "ask-tabs":
      askTabs();
      break;
    case "restore-page":
      cmd("restore-page", t, { url: t.url });
      delete t.translated;
      closeSide();
      break;
    case "default-browser":
      send("default-browser");
      break;
    case "sessions":
      sessionsPanel();
      break;
    case "open-session":
      if (s.sessions?.[v])
        send("restore-group", { groups: s.sessions[v].groups });
      break;
    case "remove-session":
      popup(
        "remove-session",
        "<h2>Supprimer cette session ?</h2><p>" +
          esc(s.sessions[v].name) +
          "</p>" +
          btn("confirm-session", "Supprimer", "trash", "", v) +
          btn("cancel", "Annuler", "stop"),
      );
      break;
    case "confirm-session":
      s.sessions.splice(Number(v), 1);
      save();
      sessionsPanel();
      break;
    case "bindings":
      keyboardPanel();
      break;
    case "reset-bindings":
      s.bindings = [...defaultBindings];
      save();
      keyboardPanel();
      break;
    case "toggle-bar":
      s.showBar = !s.showBar;
      render();
      break;
    case "folder-edit":
      folderEdit(Number(v));
      break;
    case "folder-open":
      popup(
        "folder",
        "<h2>" +
          esc(v) +
          "</h2>" +
          s.bookmarks
            .map((b, i) =>
              folderOf(b.url) === v
                ? btn("bar-visit", b.title || b.url, "star", "", i)
                : "",
            )
            .join(""),
      );
      break;
    case "bar-visit":
      if (s.bookmarks[v]) navigate(s.bookmarks[v].url);
      break;
    case "reader":
    case "capture-page":
      if (!web(t.url)) {
        toast("Ouvre une page web pour utiliser cette commande.");
        break;
      }
      if (a === "reader" && $("#reader-view")) {
        closeReader();
        break;
      }
      cmd(a, t, { url: t.url });
      break;
    case "reader-close":
      closeReader();
      break;
    case "reader-larger":
    case "reader-smaller": {
      const article = $("#reader-view article");
      if (article)
        article.style.fontSize =
          Math.max(
            15,
            Math.min(
              34,
              (Number.parseInt(article.style.fontSize) || 21) +
                (a === "reader-larger" ? 2 : -2),
            ),
          ) + "px";
      break;
    }
    default:
      return false;
  }
  return true;
}
function productivityMessage(m) {
  switch (m.event) {
    case "model-status":
      toast(
        m.busy
          ? "Téléchargement déjà en cours"
          : m.ok
            ? "Modèle prêt · " + m.model
            : "Vérifie qu’Ollama est lancé et que la connexion fonctionne.",
      );
      break;
    case "translated":
      if (
        m.id === s.active &&
        active().url === m.url &&
        active().aiRequest === m.request
      ) {
        active().translated = m.count > 0;
        closeSide();
        toast(
          m.count
            ? "Page traduite · Original disponible dans ACE AI"
            : "La page a changé. Réessaie.",
        );
      }
      break;
    case "external-link":
      if (web(m.url)) {
        dismiss();
        add(false, m.url);
      }
      break;
    case "captured":
      toast(m.ok ? "Capture enregistrée" : "Capture impossible");
      break;
    case "reader":
      readerPage(m);
      break;
    case "page-action":
      if (m.id === s.active) {
        if (m.action === "summary") analyze("summary");
        else act(m.action);
      }
      break;
    case "tab-list":
      if (
        groupRequest &&
        m.request === groupRequest.token &&
        groupRequest.waiting.delete(m.source)
      ) {
        groupRequest.groups.push(m.tabs);
        if (!groupRequest.waiting.size) finishGroup();
        break;
      }
      return false;
    default:
      return false;
  }
  return true;
}
document.addEventListener("change", (e) => {
  if (e.target.dataset.binding != null) {
    const keys = [...bindings()];
    keys[Number(e.target.dataset.binding)] = e.target.value;
    s.bindings = keys;
    save();
  }
});
function productivityForm(f, val) {
  if (f.id === "ask-tabs") {
    const tabs = Array.from(f.querySelectorAll("input:checked"))
      .map((e) => byId(e.value))
      .filter((t) => t?.live && !t.asleep && !t.private && !t.pdf && web(t.url))
      .map(({ id, url }) => ({ id, url }));
    if (!val || tabs.length < 2 || tabs.length > 4) {
      toast("Saisis une question et choisis 2 à 4 pages.");
      return true;
    }
    dismiss();
    if (!tabs.some((p) => p.id === s.active)) switchTo(tabs[0].id);
    analyze("multi", val, tabs);
    return true;
  }
  if (f.id === "save-session") {
    collectGroup(val);
    return true;
  }
  if (f.id === "choose-folder") {
    const url = f.dataset.url;
    s.bookmarkFolders = (s.bookmarkFolders || []).filter((x) => x.url !== url);
    if (val) s.bookmarkFolders.push({ url, name: val });
    dismiss();
    render();
    return true;
  }
  return false;
}
