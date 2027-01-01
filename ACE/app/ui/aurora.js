"use strict";
const auroraTools = [
  ["aurora", "Aurora · modules, activité et écrans", "panel"],
];
const toolbarModules = [
  "protection",
  "find-tabs",
  "split",
  "tools",
  "extensions",
  "downloads",
];
let chromiumEdition = false;
function moduleOrder() {
  const saved = Array.isArray(s.toolbarOrder) ? s.toolbarOrder : [];
  return [
    ...new Set([
      ...saved.filter((k) => toolbarModules.includes(k)),
      ...toolbarModules,
    ]),
  ].filter((k) => !unavailable(k));
}
function applyAurora() {
  document.body.classList.toggle("by-activity", !!s.activityGroups);
  document.body.classList.toggle("ultra", s.performanceMode === "eco");
  document.body.classList.toggle("chromium", chromiumEdition);
  const menu = $('#toolbar > [data-do="menu"]');
  let next = menu;
  for (const key of moduleOrder().reverse()) {
    const node = $('#toolbar > [data-do="' + key + '"]');
    if (node.nextElementSibling !== next)
      menu.parentNode.insertBefore(node, next);
    next = node;
  }
}
function auroraPrefs(link = true) {
  return (
    setting("Organisation des onglets", "activityGroups", {
      false: "Groupes manuels",
      true: "Par activité",
    }) +
    setting("Profil de performances", "performanceMode", {
      eco: "Économie",
      balanced: "Équilibré",
      fast: "Performance",
    }) +
    '<p class="muted">Économie allège l’accueil et suspend les pages après une minute. Sur Windows, les pages compatibles se rechargent au retour après 5 minutes de veille en Économie ou 30 en Équilibré. Performance les garde en mémoire. Épingle une page pour la préserver.</p>' +
    (link
      ? '<button class="row" data-do="aurora">Aurora · modules et écrans ' +
        icon("forward") +
        "</button>"
      : "")
  );
}
function auroraPanel() {
  popup(
    "aurora",
    `<h2>Aurora</h2>
  ${auroraPrefs(false)}
  <h3>Écrans</h3><div id="screen-list" class="aurora-list">Détection…</div>
  <h3>Barre d’outils</h3>
  <div class="aurora-list">${moduleOrder()
    .map(
      (key, i) => `<div>
    <button data-do="aurora-toggle" data-val="${key}" aria-pressed="${!s.hiddenTools.includes(key)}">${s.hiddenTools.includes(key) ? "○" : "●"}　${toolChoices[key]}</button>
    <button data-do="aurora-up" data-val="${key}" title="Avancer" ${i === 0 ? "disabled" : ""}>↑</button>
    <button data-do="aurora-down" data-val="${key}" title="Reculer" ${i === moduleOrder().length - 1 ? "disabled" : ""}>↓</button></div>`,
    )
    .join("")}</div>
  <button class="row" data-do="orb-launcher">Raccourcis de l’accueil ${icon("forward")}</button>
  <button class="row" data-do="hub-widgets">Widgets ${icon("forward")}</button>
  ${chromiumEdition ? '<p class="muted">Édition Chromium expérimentale · navigation et outils locaux. Les services Windows ne sont pas disponibles.</p>' : ""}`,
  );
  send("screens");
}
function screenList(items) {
  const box = $("#screen-list");
  if (!box || dialog !== "aurora") return;
  box.innerHTML = items
    .map(
      (
        { width, height, scale, current },
        i,
      ) => `<div><span>${current ? "● " : ""}Écran ${i + 1} · ${width} × ${height} · ${Math.round(scale * 100)} %</span>
    ${["Gauche", "Centrer", "Droite"].map((name, side) => `<button data-do="aurora-place" data-val="${i},${side}" title="${name}" aria-label="${name}">${["◧", "□", "◨"][side]}</button>`).join("")}</div>`,
    )
    .join("");
}
function auroraAction(a, v) {
  if (a === "aurora") {
    auroraPanel();
    return true;
  }
  if (a === "aurora-place") {
    const [screen, side] = v.split(",").map(Number);
    send("place", { screen, side });
    return true;
  }
  if (!["aurora-toggle", "aurora-up", "aurora-down"].includes(a)) return false;
  const order = moduleOrder(),
    i = order.indexOf(v);
  if (i < 0) return true;
  if (a === "aurora-toggle")
    s.hiddenTools = s.hiddenTools.includes(v)
      ? s.hiddenTools.filter((k) => k !== v)
      : [...s.hiddenTools, v];
  else {
    const j = i + (a === "aurora-up" ? -1 : 1);
    if (order[j]) [order[i], order[j]] = [order[j], order[i]];
    s.toolbarOrder = order;
  }
  appearance();
  save();
  auroraPanel();
  return true;
}
function activityGroup(t) {
  if (t.pin) return "Épinglés";
  if (t.group) return t.group;
  if (!s.activityGroups || t.private) return "Onglets";
  if (t.playing) return "En lecture";
  if (t.progress != null) return "Transferts";
  if (t.asleep || (t.url && !t.live)) return "En veille";
  if (!t.url) return "Outils et accueil";
  return Date.now() - t.used > 300000 ? "À reprendre" : "En cours";
}
setInterval(() => {
  if (s?.activityGroups && !sessionLocked && !document.hidden) strip();
}, 30000);

// Positions belong to one window. Only references to restorable tabs reach disk.
function rememberSpace() {
  const t = active();
  if (!t || t.private || t.pdf || t.space !== s.space) return;
  s.spaceLayouts[s.space] = {
    active: t.id,
    grid: [...gridIds],
    ratio: gridRatio,
    height: gridHeight,
  };
}
function restoreSpaceLayout() {
  const layout = s.spaceLayouts[s.space];
  secondary = 0;
  gridIds = [];
  gridRatio = gridHeight = 50;
  if (!layout || layout.active !== s.active || active().private) return;
  gridIds = layout.grid.filter((id) => {
    const t = byId(id);
    return t?.space === s.space && !!t.url && !t.private;
  });
  if (gridIds.includes(s.active))
    secondary = gridIds.find((id) => id !== s.active) || 0;
  gridRatio = layout.ratio;
  gridHeight = layout.height;
}

// The compositor schedules transform and opacity at the display's refresh rate.
function enterSpace() {
  if (
    savingEnergy() ||
    s.motion !== "system" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  $("#space").animate?.(
    [
      { opacity: 0.55, transform: "translateX(-6px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: 170, easing: "ease-out" },
  );
}
function perFrame(draw) {
  let pending = false;
  return () => {
    if (!window.requestAnimationFrame) return draw();
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      draw();
    });
  };
}

const windowsFeatures = new Set([
  "assistant",
  "extensions",
  "protection",
  "passwords",
  "new-window",
  "move-window",
  "desk-mini",
  "desk-security",
  "desk-cloud",
  "desk-tasks",
  "sessions",
  "reader",
  "capture-page",
  "analyze",
  "open-pdf",
  "native-files",
  "lock",
  "profiles",
  "permissions",
  "sync",
  "ai",
  "inf-archive",
  "inf-research",
  "inf-library",
  "welcome",
  "show-executable",
  "mini",
  "vault",
  "hub-vault",
  "hub-weather",
  "hub-widgets",
]);
function unavailable(action) {
  return (
    chromiumEdition &&
    (windowsFeatures.has(action) || action.startsWith("relay-"))
  );
}
function chromiumSettings() {
  return (
    "<h2>Aurora · Chromium</h2><p>Édition expérimentale à fenêtre unique. Les permissions des sites sont refusées. Les services Windows, les extensions et les mises à jour automatiques sont indisponibles.</p>" +
    auroraPrefs() +
    setting("Langue", "language", {
      fr: "Français",
      en: "English",
      ar: "العربية",
    }) +
    setting("Thème", "theme", {
      automatic: "Système",
      light: "Clair",
      dark: "Sombre",
    }) +
    setting("Animations", "motion", {
      system: "Système",
      reduced: "Réduites",
      off: "Désactivées",
    }) +
    setting("Onglets verticaux", "vertical_tabs", onOff) +
    setting("Barre de favoris", "showBar", onOff) +
    setting("Restaurer les onglets", "restore", onOff) +
    setting("Veille des pages inactives", "suspend", onOff) +
    "<p>La veille Chromium décharge les pages. Le contenu des formulaires non envoyés peut être perdu.</p>" +
    btn("engines", "Moteur de recherche", "search") +
    btn("clear", "Effacer l’historique ACE", "history") +
    btn("about", "À propos", "document")
  );
}
function limitCommands(root) {
  if (!chromiumEdition) return;
  for (const node of root.querySelectorAll("[data-do]"))
    if (unavailable(node.dataset.do)) node.hidden = true;
}
