"use strict";
const deskTools = [
  ...auroraTools,
  ...infinityTools,
  ...orbitTools,
  ...relayTools,
  ["desk-board", "ACE Canvas", "space"],
  ["desk-snap", "ACE Workspaces", "folder"],
  ["desk-time", "ACE Timeline", "history"],
  ["desk-studio", "ACE Studio", "edit"],
  ["desk-grid", "ACE Split · mosaïque", "split"],
  ["desk-mini", "ACE Mini", "window"],
  ["desk-ai", "ACE AI · conversation", "spark"],
  ["desk-compare", "Comparer des produits", "search"],
  ["desk-document", "Résumer un PDF ou un texte", "document"],
  ["desk-tasks", "Processus et performances", "pulse"],
  ["desk-security", "Données et confidentialité", "private"],
  ["desk-lock", "Verrouiller avec Windows Hello", "lock"],
  ["desk-cloud", "Mes appareils et sauvegardes", "sync"],
  ["desk-library", "Bibliothèque d’extensions", "extension"],
];
const looks = {
  ridge: ["Alpes", "#ff785e", "alpine"],
  lagoon: ["Lagune", "#26b9c5", "waves"],
  orbit: ["Orbite", "#a78bfa", "aurora"],
  slate: ["Graphite", "#90a7c4", "plain"],
};
const onOff = { true: "Activé", false: "Désactivé" };
let gridIds = [],
  canvasViews = new Map(),
  gridRatio = 50,
  gridHeight = 50;
function paneVisible(id) {
  return (
    id === s.active ||
    id === secondary ||
    gridIds.includes(id) ||
    [...canvasViews.values()].includes(id)
  );
}
function gridPages(t, other) {
  if (!secondary || !other) {
    gridIds = [];
    return [t];
  }
  const valid = gridIds
    .map(byId)
    .filter((p) => p?.url && p.private === t.private && p.space === t.space);
  if (!valid.includes(other) || !valid.includes(t)) gridIds = [t.id, other.id];
  else gridIds = valid.map((p) => p.id);
  return gridIds.map(byId);
}
function gridMarkup(pages) {
  pages.forEach(ensure);
  return (
    '<div class="panes multi n' +
    pages.length +
    '" style="--col:' +
    gridRatio +
    "fr;--rest:" +
    (100 - gridRatio) +
    "fr;--top:" +
    gridHeight +
    "fr;--bottom:" +
    (100 - gridHeight) +
    'fr">' +
    pages
      .map(
        (x) => '<div class="pane" data-pane="' + x.id + '">Chargement…</div>',
      )
      .join("") +
    "</div>"
  );
}
function pickGrid() {
  const t = active(),
    pool = local().filter(
      (p) => web(p.url) && p.id !== t.id && p.private === t.private,
    );
  if (!web(t.url) || !pool.length)
    return toast("Ouvre deux pages dans le même espace.");
  popup(
    "grid",
    '<h2>ACE Split</h2><p>Ajoute une à trois pages à la page active.</p><form id="desk-grid">' +
      pool
        .map(
          (p, i) =>
            '<label class="row"><input type="checkbox" value="' +
            p.id +
            '" ' +
            (gridIds.includes(p.id) || (!gridIds.length && i < 3)
              ? "checked"
              : "") +
            '><span class="ellipsis">' +
            esc(p.title) +
            "</span></label>",
        )
        .join("") +
      '<label class="row">Largeur à gauche<input type="range" name="width" min="25" max="75" value="' +
      gridRatio +
      '"></label><label class="row">Hauteur en haut<input type="range" name="height" min="25" max="75" value="' +
      gridHeight +
      '"></label><button class="primary">Afficher</button></form>',
  );
}
function checkpoint(name = "") {
  if (!name && (!s.recordTime || !s.restore || s.clearOnExit)) return;
  const tabs = s.tabs.filter(safePage).slice(0, 100);
  const pages = normalPages().slice(0, 100);
  if (!pages.length || active().private || capture) return;
  const row = {
    id: newItemId(),
    time: Date.now(),
    name,
    pages,
    ratio: gridRatio,
    height: gridHeight,
    grid: gridIds
      .map((id) => tabs.findIndex((p) => p.id === id))
      .filter((i) => i >= 0),
    look: s.look || "ridge",
  };
  if (name) s.projects = [row, ...s.projects].slice(0, 30);
  else {
    if (
      !s.recordTime ||
      !s.restore ||
      s.clearOnExit ||
      JSON.stringify(s.timeline[0]?.pages) === JSON.stringify(pages)
    )
      return;
    s.timeline = [row, ...s.timeline].slice(0, 24);
  }
  save();
}
setInterval(() => {
  if (s) checkpoint();
}, 300000);
function projects(auto) {
  const rows = auto ? s.timeline : s.projects;
  popup(
    "projects",
    "<h2>ACE " +
      (auto ? "Timeline" : "Workspaces") +
      "</h2>" +
      (auto
        ? setting("Instantanés toutes les cinq minutes", "recordTime", onOff) +
          "<p>24 instantanés maximum par fenêtre. Les onglets privés et les PDF sont exclus.</p>" +
          btn("desk-checkpoint", "Créer un instantané", "history") +
          btn("desk-delete-time", "Effacer la chronologie", "trash")
        : '<form id="desk-snap"><input class="field" required maxlength="60" placeholder="Nom du projet"><button class="primary">Enregistrer cette fenêtre</button></form>') +
      rows
        .map(
          (r) =>
            '<div class="hub-row">' +
            btn(
              "desk-restore",
              r.name || new Date(r.time).toLocaleString(),
              "window",
              r.pages.length + " onglets",
              r.id,
            ) +
            btn("desk-forget", "Supprimer", "trash", "", r.id) +
            "</div>",
        )
        .join(""),
  );
}
function dropCanvas() {
  for (const id of canvasViews.values()) send("drop", { id });
  canvasViews.clear();
}
function boardAdd(kind, text, url = "") {
  if (active().private || s.board.length >= 40)
    return toast("Tableau indisponible ou complet.");
  const n = s.board.length;
  const pos = placeCard(n);
  s.board.push({
    kind,
    text,
    url,
    ...pos,
    id: newItemId(),
  });
  if (active().view !== "canvas") show("canvas");
  else render();
}
function board() {
  if (active().private) return home(active());
  const cards = s.board
    .map((c) => {
      let body = "";
      if (c.kind === "note")
        body = c.preview
          ? markdownCard(c)
          : '<textarea data-note="' +
            c.id +
            '" maxlength="3000" placeholder="Écrire une note…">' +
            esc(c.text) +
            "</textarea>";
      if (
        c.kind === "image" &&
        /^data:image\/jpeg;base64,[\w+/=]+$/.test(c.text)
      )
        body = '<img alt="Image locale" src="' + c.text + '">';
      if (c.kind === "pdf") body = pdfCard(c);
      if (c.kind === "url" && web(c.url)) {
        const id = canvasViews.get(c.id);
        body = id
          ? '<div class="pane" data-pane="' + id + '"></div>'
          : '<div class="sitecard">' +
            btn("desk-live", "Charger ici", "globe", "", c.id) +
            btn("hub-link", new URL(c.url).hostname, "forward", "", c.url) +
            "</div>";
      }
      return (
        '<article class="card2" style="left:' +
        Number(c.x) +
        "px;top:" +
        Number(c.y) +
        'px"><header tabindex="0" aria-label="Déplacer avec les flèches" data-move="' +
        c.id +
        '">' +
        icon(c.kind === "note" ? "edit" : "document") +
        '<strong class="ellipsis">' +
        esc(
          c.kind === "url"
            ? c.text
            : c.kind === "pdf"
              ? "PDF"
              : c.kind === "image"
                ? "Image"
                : "Note",
        ) +
        "</strong>" +
        cardTools(c) +
        '<button data-do="desk-remove" data-val="' +
        c.id +
        '" aria-label="Supprimer">' +
        icon("stop") +
        "</button></header>" +
        body +
        "</article>"
      );
    })
    .join("");
  return (
    '<section class="board"><div class="boardbar"><strong>ACE Infinity</strong>' +
    boardControls() +
    [
      ["desk-note", "Note"],
      ["desk-url", "Page web"],
      ["desk-photo", "Image"],
      ["desk-pdf", "PDF"],
    ]
      .map(
        ([id, label]) =>
          '<button data-do="' + id + '">' + icon("plus") + label + "</button>",
      )
      .join("") +
    '</div><div class="paper"><div class="surface">' +
    (cards ||
      '<div class="boardempty"><div class="board-symbol" aria-hidden="true"><i></i><i>∞</i><i></i></div><h2>ACE Infinity</h2><p>Ajoute une note ou une page, puis déplace-la par son titre.</p><p>Fais glisser le fond pour te déplacer et utilise Ctrl + molette pour zoomer.</p><div class="board-cta"><button class="primary" data-do="desk-note">Ajouter une note</button><button data-do="inf-example">Essayer un exemple</button></div></div>') +
    "</div></div></section>"
  );
}
document.addEventListener("pointerdown", (e) => {
  const grip = e.target.closest("[data-move]");
  if (!grip || e.target.closest("button")) return;
  dragCard(e, grip);
});
document.addEventListener("input", (e) => {
  if (e.target.dataset.note) {
    const c = s.board.find((x) => x.id === e.target.dataset.note);
    if (c) {
      c.text = e.target.value;
      queueBoardSave();
    }
  }
  if (e.target.id === "pref-search") filterPrefs(e.target.value);
});
document.addEventListener("change", async (e) => {
  if (e.target.dataset.note) save();
  if (e.target.id !== "canvas-photo") return;
  const file = e.target.files[0];
  e.target.value = "";
  if (
    !file ||
    file.size > 10000000 ||
    !/^image\/(png|jpeg|webp)$/.test(file.type)
  )
    return toast("Choisis une image PNG, JPEG ou WebP de moins de 10 Mo.");
  try {
    const image = await createImageBitmap(file),
      canvas = document.createElement("canvas"),
      scale = Math.min(1, 720 / Math.max(image.width, image.height));
    canvas.width = image.width * scale;
    canvas.height = image.height * scale;
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const data = canvas.toDataURL("image/jpeg", 0.8);
    if (s.board.reduce((n, x) => n + x.text.length, 0) + data.length > 2500000)
      return toast("Limite des images du tableau atteinte.");
    boardAdd("image", data);
  } catch {
    toast("Image illisible.");
  }
});
document.addEventListener(
  "scroll",
  (e) => {
    if (e.target.classList?.contains("paper")) layout();
  },
  true,
);
function studio() {
  popup(
    "studio",
    '<h2>ACE Studio</h2><div class="swatches">' +
      Object.entries(looks)
        .map(
          ([k, [label, color]]) =>
            '<button data-do="desk-look" data-val="' +
            k +
            '" style="--sample:' +
            color +
            '">' +
            label +
            "</button>",
        )
        .join("") +
      "</div>" +
      '<label class="row">Couleur de l’espace<input type="color" id="space-color" value="' +
      esc(spaceColor()) +
      '"></label>' +
      setting("Barre d’adresse flottante", "floatBar", onOff) +
      setting("Mode compact", "compact", onOff) +
      setting("Fond animé", "animated", onOff) +
      setting("Position des widgets", "widgetSide", {
        left: "À gauche",
        right: "À droite",
      }) +
      btn("orb-launcher", "Raccourcis de l’accueil", "settings") +
      btn("orb-store", "ACE Store", "extension") +
      btn("custom", "Choisir mon fond d’écran", "edit") +
      btn("customize-tools", "Personnaliser la barre d’outils", "settings"),
  );
}
function setLook(k) {
  if (!Object.hasOwn(looks, k)) return;
  s.look = k;
  s.spaceLooks = { ...s.spaceLooks, [s.space]: "" };
  s.wallpaper = looks[k][2];
  s.matchWall = s.siteTheme = false;
  s.customColors = { ...s.customColors, [s.space]: looks[k][1] };
  render();
}
function prefsHTML() {
  const template = document.createElement("template");
  template.innerHTML =
    "<h2>ACE 10.1 · Turbo</h2>" +
    setting("Langue", "language", {
      fr: "Français",
      en: "English",
      ar: "العربية",
    }) +
    btn("desk-studio", "ACE Studio", "edit") +
    btn("desk-security", "Données et confidentialité", "private") +
    btn("desk-cloud", "Mes appareils et sauvegardes", "sync") +
    btn("desk-tasks", "Processus et performances", "pulse") +
    setting("Économie sur batterie", "battery", onOff) +
    setting("Veille adaptative", "adaptive", onOff) +
    setting("Conserver ACE AI à côté des pages", "keepAI", onOff) +
    setting("Traduire vers", "translateTo", {
      fr: "Français",
      en: "English",
      ar: "العربية",
      es: "Español",
      de: "Deutsch",
      it: "Italiano",
    }) +
    "<h2>Aurora</h2>" +
    auroraPrefs() +
    orbitSettings() +
    settings();
  let headers = "",
    i = -1;
  for (const item of template.content.querySelectorAll("h2")) {
    item.id = "cat" + ++i;
    headers +=
      '<button data-do="desk-category" data-val="' +
      i +
      '">' +
      esc(item.textContent) +
      "</button>";
  }
  return (
    '<div class="pref-layout"><div class="cat"><input id="pref-search" class="field" placeholder="Chercher un réglage">' +
    headers +
    '</div><div class="pref-items">' +
    template.innerHTML +
    "</div></div>"
  );
}
function filterPrefs(q) {
  const nodes = Array.from(document.querySelectorAll(".pref-items > *"));
  let found = false;
  for (const el of nodes.reverse()) {
    if (el.tagName === "H2") {
      el.hidden = !found && !!q;
      found = false;
    } else {
      el.hidden =
        !!q && !el.textContent.toLowerCase().includes(q.toLowerCase());
      found ||= !el.hidden;
    }
  }
}
function deskAppearance() {
  for (const k of ["floatBar", "compact", "animated"])
    document.body.classList.toggle(k, !!s[k] && !savingEnergy());
  document.body.dataset.widget = s.widgetSide;
  document.documentElement.lang = s.language;
}
function commandLinks(q) {
  if (!q.trim() || active().private) return "";
  return (
    localMatches(s, q)
      .map((x) =>
        btn(
          x.tabId ? "select" : "hub-link",
          x.title,
          "globe",
          new URL(x.url).hostname,
          x.tabId || x.url,
        ),
      )
      .join("") + btn("desk-search", q, "search", "Entrée", q)
  );
}
function deskAction(a, v) {
  if (!a.startsWith("desk-")) return false;
  if (
    active().private &&
    [
      "desk-board",
      "desk-time",
      "desk-snap",
      "desk-cloud",
      "desk-add",
      "desk-compare",
      "desk-restore",
      "desk-history",
      "desk-organize",
    ].includes(a)
  ) {
    toast("Ouvre un onglet standard.");
    return true;
  }
  const card = s.board.find((c) => c.id === v);
  switch (a) {
    case "desk-board":
      show("canvas");
      break;
    case "desk-add":
      if (safePage(active())) boardAdd("url", active().title, active().url);
      break;
    case "desk-note":
      boardAdd("note", "");
      break;
    case "desk-photo":
      $("#canvas-photo").click();
      break;
    case "desk-pdf":
      if (s.board.length >= 40) toast("Tableau complet.");
      else send("board-pdf");
      break;
    case "desk-openfile":
      if (card?.kind === "pdf")
        send("board-open", { file: card.url, id: ++seq });
      break;
    case "desk-url":
      popup(
        "board-link",
        '<h2>Ajouter une page</h2><form id="board-link"><input class="field" required placeholder="Adresse"><button class="primary">Ajouter</button></form>' +
          s.tabs
            .filter(safePage)
            .map((t) => btn("desk-pin", t.title, "globe", "", t.id))
            .join(""),
      );
      break;
    case "desk-pin":
      if (safePage(byId(v))) boardAdd("url", byId(v).title, byId(v).url);
      break;
    case "desk-live":
      if (card && web(card.url) && canvasViews.size < 4) {
        canvasViews.set(v, ++seq);
        send("open", { id: seq, url: card.url, private: false });
        render(false);
      } else toast("Quatre pages actives maximum.");
      break;
    case "desk-remove":
      if (canvasViews.has(v)) send("drop", { id: canvasViews.get(v) });
      canvasViews.delete(v);
      if (
        card?.kind === "pdf" &&
        !s.board.some((c) => c !== card && c.url === card.url)
      )
        send("board-release", { file: card.url });
      s.board = s.board.filter((x) => x.id !== v);
      render();
      break;
    case "desk-reset-widgets":
      s.widgetPositions = {};
      render();
      break;
    case "desk-grid":
      pickGrid();
      break;
    case "desk-snap":
      projects(false);
      break;
    case "desk-time":
      projects(true);
      break;
    case "desk-checkpoint":
      if (!s.recordTime || !s.restore || s.clearOnExit)
        toast(
          "Active les instantanés et la restauration sans nettoyage automatique.",
        );
      else checkpoint();
      projects(true);
      break;
    case "desk-delete-time":
      s.timeline = [];
      save();
      projects(true);
      break;
    case "desk-forget": {
      const auto = s.timeline.some((x) => x.id === v);
      s.timeline = s.timeline.filter((x) => x.id !== v);
      s.projects = s.projects.filter((x) => x.id !== v);
      save();
      projects(auto);
      break;
    }
    case "desk-restore": {
      const x = [...s.timeline, ...s.projects].find((x) => x.id === v);
      if (x)
        send("restore-group", {
          groups: [x.pages],
          project: { grid: x.grid, ratio: x.ratio, height: x.height },
        });
      break;
    }
    case "desk-mini":
      send("mini");
      break;
    case "desk-studio":
      studio();
      break;
    case "desk-look":
      setLook(v);
      studio();
      break;
    case "desk-category":
      $("#pref-search").value = "";
      filterPrefs("");
      $("#cat" + Number(v))?.scrollIntoView();
      break;
    case "desk-search":
      navigate(v);
      break;
    default:
      serviceAction(a, v);
  }
  return true;
}
function deskForm(f, val) {
  if (f.id === "desk-grid") {
    const ids = Array.from(f.querySelectorAll("input:checked"), (x) =>
      Number(x.value),
    ).filter(
      (id) =>
        byId(id)?.private === active().private && byId(id).space === s.space,
    );
    if (ids.length < 1 || ids.length > 3) {
      toast("Choisis une à trois pages.");
      return true;
    }
    gridIds = [s.active, ...ids];
    secondary = ids[0];
    gridRatio = Number(f.elements.width.value);
    gridHeight = Number(f.elements.height.value);
    dismiss();
    render();
    return true;
  }
  if (f.id === "board-link") {
    const url = addressUrl(val);
    if (!url || !safePage({ url })) return true;
    dismiss();
    boardAdd("url", new URL(url).host, url);
    return true;
  }
  if (f.id === "desk-snap") {
    dismiss();
    if (val && normalPages().length) checkpoint(val);
    else toast("Ouvre d’abord une page standard.");
    projects(false);
    return true;
  }
  return serviceForm(f, val);
}

// Widget coordinates are fractions of the space available after resizing.
function positionWidgets() {
  for (const widget of document.querySelectorAll(
    ".home .moment,.home .sky-report,.home .desk-tools",
  )) {
    const key = widget.classList[0],
      xy = s.widgetPositions?.[key];
    if (!xy) continue;
    const home = widget.parentElement;
    Object.assign(widget.style, {
      right: "auto",
      bottom: "auto",
      left: Math.round((home.clientWidth - widget.offsetWidth) * xy[0]) + "px",
      top: Math.round((home.clientHeight - widget.offsetHeight) * xy[1]) + "px",
    });
  }
}
window.addEventListener("resize", positionWidgets);
document.addEventListener("pointerdown", (e) => {
  const el = e.target.closest(".moment,.sky-report,.desk-tools");
  if (!el || e.button !== 0) return;
  const rect = el.getBoundingClientRect(),
    bounds = el.parentElement.getBoundingClientRect();
  let moved = false;
  function move(ev) {
    if (
      !moved &&
      Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 6
    )
      return;
    moved = true;
    const clamp = (x) => Math.min(1, Math.max(0, x));
    const xy = [
      clamp(
        (rect.x - bounds.x + ev.clientX - e.clientX) /
          Math.max(1, bounds.width - rect.width),
      ),
      clamp(
        (rect.y - bounds.y + ev.clientY - e.clientY) /
          Math.max(1, bounds.height - rect.height),
      ),
    ];
    s.widgetPositions = { ...s.widgetPositions, [el.classList[0]]: xy };
    positionWidgets();
  }
  function end() {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", end);
    document.removeEventListener("pointercancel", end);
    if (moved) {
      save();
      const suppress = (ev) => {
        ev.stopImmediatePropagation();
        ev.preventDefault();
      };
      document.addEventListener("click", suppress, true);
      setTimeout(
        () => document.removeEventListener("click", suppress, true),
        50,
      );
    }
  }
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", end);
  document.addEventListener("pointercancel", end);
});
