"use strict";
// Values derived from the current window never enter SQLite or bookmark sync.
let gameDetected = false,
  lastPressure = 0,
  vaultRequest = 0,
  vaultTimer,
  forecast,
  monthOffset = 0;
const blockedTotals = new Map();
const hubTools = [
  ...deskTools,
  ["hub-notes", "ACE Notes et surlignage", "edit"],
  ["hub-media", "Lecteurs multimédias", "music"],
  ["hub-flow", "ACE Flow · partager un onglet", "window"],
  ["hub-vault", "ACE Vault · favoris privés", "lock"],
  ["hub-spaces", "ACE Spaces · profils isolés", "space"],
  ["hub-topics", "Classer les onglets par sujet", "folder"],
  ["hub-chats", "Historique ACE AI", "spark"],
  ["hub-privacy", "Tableau de bord des blocages", "private"],
  ["hub-widgets", "Widgets de l’accueil", "settings"],
];
function gameOn() {
  return s.gameMode === "on" || (s.gameMode === "auto" && gameDetected);
}
function savingEnergy() {
  return s.ultra || s.saver || gameOn() || (s.battery && onBattery);
}
function boostOptions() {
  return (
    setting("Budget mémoire par fenêtre", "ramBudget", {
      0: "Sans limite",
      512: "512 Mo",
      1024: "1 Go",
      2048: "2 Go",
      4096: "4 Go",
      8192: "8 Go",
    }) +
    setting("Mode Gaming", "gameMode", {
      off: "Désactivé",
      auto: "Jeu Direct3D plein écran",
      on: "Toujours actif",
    }) +
    '<p class="muted">Au-delà du budget, ACE met progressivement en veille les pages inactives. Le seuil concerne les processus de rendu. Le mode Gaming coupe les miniatures et réduit le délai à 30 secondes.</p>'
  );
}
function pressure(rows, now = Date.now()) {
  if (!Number(s.ramBudget) || now - lastPressure < 8000) return;
  const total = rows.reduce((sum, row) => sum + (row.bytes || 0), 0);
  if (total <= Number(s.ramBudget) * 1048576) return;
  const candidate = s.tabs
    .filter(
      (t) =>
        t.live &&
        !t.pdf &&
        !t.asleep &&
        !t.loading &&
        !t.playing &&
        !t.pin &&
        t.id !== s.active &&
        !paneVisible(t.id) &&
        t.progress == null &&
        now - t.used > 15000,
    )
    .sort((a, b) => a.used - b.used)[0];
  if (!candidate) return;
  lastPressure = now;
  delete candidate.thumbnail;
  candidate.asleep = true;
  cmd("sleep", candidate);
  strip();
}
function updateGame() {
  document.body.classList.toggle("saver", savingEnergy());
  if (!gameOn()) return;
  for (const t of s.tabs) delete t.thumbnail;
  suspendIdle();
}
setInterval(() => {
  if (!s || capture) return;
  if (s.gameMode === "auto") send("gaming");
  if (
    +s.ramBudget &&
    dialog !== "boost" &&
    s.tabs.some((t) => t.live && !t.asleep)
  )
    send("memory");
}, 10000);
function themeAccent(t) {
  if (!s.siteTheme || !web(t.url)) return spaceColor();
  const host = new URL(t.url).hostname.replace(/^www\./, "");
  let hash = 0;
  for (const c of host) hash = (31 * hash + c.charCodeAt(0)) >>> 0;
  return (
    "hsl(" +
    (hash % 360) +
    " 68% " +
    (document.documentElement.classList.contains("light") ? "42" : "70") +
    "%)"
  );
}
function environment() {
  deskAppearance();
  document.body.classList.toggle("glass", s.glass);
  document.body.classList.toggle("minimal", s.minimal && !!active().url);
  document.body.classList.toggle("gaming", gameOn());
}
function widgetOptions() {
  const opts = { true: "Visible", false: "Masqué" };
  popup(
    "widgets",
    "<h2>Widgets de l’accueil</h2><p>Glisse les éléments sur la page pour les déplacer.</p>" +
      btn("desk-reset-widgets", "Réinitialiser la position", "reload") +
      setting("Horloge", "clockWidget", opts) +
      setting("Calendrier", "dateWidget", opts) +
      setting("Notes", "notesWidget", opts) +
      '<form id="weather-city"><label>Ville pour la météo<input class="field" maxlength="70" placeholder="Ex. Casablanca" value="' +
      esc(s.weatherCity) +
      '"></label><p class="muted">La ville puis ses coordonnées sont envoyées à Open-Meteo. Laisse vide pour désactiver la météo. Actualisation toutes les 30 minutes sur l’accueil standard.</p><button class="primary">Enregistrer</button></form>',
  );
}
function clockText() {
  return new Date().toLocaleTimeString(s.language, {
    hour: "2-digit",
    minute: "2-digit",
  });
}
function dateText() {
  return new Date().toLocaleDateString(s.language, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}
function weatherText() {
  const data = forecast?.data;
  if (!forecast || forecast.city !== s.weatherCity || data === undefined)
    return "Météo…";
  if (!Number.isFinite(data?.temp)) return "Météo indisponible";
  const code = data.code;
  const sky =
    code === 0
      ? "Soleil"
      : code <= 3
        ? "Nuageux"
        : code <= 48
          ? "Brume"
          : code <= 67
            ? "Pluie"
            : code <= 77
              ? "Neige"
              : code < 95
                ? "Averses"
                : "Orage";
  return data.city + " · " + Math.round(data.temp) + " °C · " + sky;
}
function checkWeather() {
  if (s.ultra) return;
  if (!s.weatherCity || capture || active().private || active().view !== "home")
    return;
  if (forecast?.city === s.weatherCity && Date.now() - forecast.at < 1800000)
    return;
  forecast = { city: s.weatherCity, at: Date.now() };
  send("weather", { city: s.weatherCity });
}
function widgets(t) {
  if (t.private) return "";
  checkWeather();
  return (
    '<div class="moment">' +
    (s.clockWidget ? '<time id="hub-clock">' + clockText() + "</time>" : "") +
    (s.dateWidget
      ? '<button data-do="hub-calendar" id="hub-date">' +
        dateText() +
        "</button>"
      : "") +
    "</div>" +
    (s.weatherCity
      ? '<button class="sky-report" data-do="hub-widgets"><span id="conditions">' +
        esc(weatherText()) +
        "</span><small>Open-Meteo</small></button>"
      : "") +
    '<div class="desk-tools">' +
    (s.notesWidget
      ? '<button data-do="hub-notes" aria-label="Notes">' +
        icon("edit") +
        " Notes</button>"
      : "") +
    '<button data-do="hub-widgets" aria-label="Widgets" title="Widgets">' +
    icon("settings") +
    " Widgets</button></div>"
  );
}
setInterval(() => {
  if (!s || document.hidden) return;
  if ($("#hub-clock")) $("#hub-clock").textContent = clockText();
  if ($("#hub-date")) $("#hub-date").textContent = dateText();
  if ($("#conditions")) checkWeather();
}, 15000);
function calendar() {
  const now = new Date(),
    d = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const offset = (d.getDay() + 6) % 7;
  let cells =
    ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"]
      .map((x) => "<small>" + x + "</small>")
      .join("") + "<i></i>".repeat(offset);
  for (
    let i = 1, last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    i <= last;
    i++
  ) {
    cells +=
      '<span class="' +
      (!monthOffset && i === now.getDate() ? "today" : "") +
      '">' +
      i +
      "</span>";
  }
  popup(
    "calendar",
    '<div class="month"><button data-do="hub-month" data-val="-1" aria-label="Mois précédent">‹</button><h2>' +
      d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }) +
      '</h2><button data-do="hub-month" data-val="1" aria-label="Mois suivant">›</button></div><div class="days">' +
      cells +
      "</div>" +
      btn("hub-calendar", "Aujourd’hui", "reload"),
  );
}
function safePage(t) {
  return (
    !!t &&
    !t.private &&
    !t.pdf &&
    web(t.url) &&
    !new URL(t.url).username &&
    !new URL(t.url).password
  );
}
function openHub(label, html) {
  if (document.body.classList.contains("focus-mode")) screenFocus(false);
  closeSide();
  side = { tab: s.active, hub: label };
  openSide(label, '<div class="hub-panel">' + html + "</div>");
}
function sendMarks(t, capture = false) {
  if (!safePage(t) || !t.live) return;
  const quotes = s.notes
    .filter((n) => n.url === t.url && n.quote)
    .map((n) => n.quote);
  cmd(capture ? "highlight" : "highlights", t, { url: t.url, quotes });
}
function newItemId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
}
function newNote(text, quote = "") {
  const t = active();
  if (t.private || (!text && !quote)) return;
  if (s.notes.length >= 200) return toast("Limite de 200 notes atteinte.");
  s.notes.unshift({
    text,
    quote,
    url: safePage(t) ? t.url : "",
    title: safePage(t) ? t.title.slice(0, 180) : "",
    id: newItemId(),
  });
  save();
  notesPanel();
}
function notesPanel(editId = "") {
  if (active().private) return;
  const t = active();
  const editing = s.notes.find((n) => n.id === editId);
  const entries = s.notes
    .map(
      (n) =>
        '<section class="note">' +
        (n.quote ? "<blockquote>" + esc(n.quote) + "</blockquote>" : "") +
        (n.text ? "<p>" + esc(n.text) + "</p>" : "") +
        (web(n.url)
          ? btn("hub-link", n.title || n.url, "globe", "", n.url)
          : "") +
        btn("hub-edit-note", "Modifier", "edit", "", n.id) +
        btn("hub-remove-note", "Supprimer", "trash", "", n.id) +
        "</section>",
    )
    .join("");
  openHub(
    "ACE Notes",
    '<form id="hub-note" data-id="' +
      esc(editing?.id) +
      '"><textarea class="field" rows="4" maxlength="2000" required aria-label="Nouvelle note" placeholder="Écrire une note locale…">' +
      esc(editing?.text) +
      '</textarea><button class="primary">' +
      (editing ? "Enregistrer" : "Ajouter") +
      "</button></form>" +
      (safePage(t)
        ? btn("hub-mark", "Surligner la sélection", "edit") +
          '<p class="muted">Sélectionne un passage de la page, puis surligne-le. Les notes restent sur ce PC.</p>'
        : "") +
      (entries || '<p class="muted">Aucune note enregistrée.</p>'),
  );
}
function topic(t) {
  const host = new URL(t.url).hostname.replace(/^www\./, ""),
    text = host + " " + t.title;
  for (const [name, pattern] of [
    [
      "Développement",
      /github|gitlab|stackoverflow|developer\.|javascript|python|rust\b|programmation/i,
    ],
    ["Jeux", /steam|twitch|gaming|jeux|xbox|playstation/i],
    [
      "Musique et vidéo",
      /youtube|spotify|netflix|musique|vimeo|deezer|soundcloud/i,
    ],
    [
      "Travail",
      /notion|slack|office|docs\.google|drive\.google|mail\.|outlook|trello|teams\./i,
    ],
    ["Actualités", /news|monde\.fr|lefigaro|actualité|reuters|bbc\./i],
    ["Études", /wikipedia|cours|universit|coursera|khanacademy|arxiv/i],
    ["Achats", /amazon|ebay|boutique|shopping|aliexpress/i],
  ])
    if (pattern.test(text)) return name;
  return host;
}
function organize(apply) {
  const list = local().filter((t) => safePage(t) && !t.pin && !t.group);
  if (!list.length)
    return toast("Aucun onglet standard sans dossier à classer.");
  if (apply) {
    for (const t of list) t.group = topic(t);
    render();
    return;
  }
  popup(
    "topics",
    "<h2>Classer par sujet</h2><p>Classement local par titre et domaine. Les dossiers existants restent intacts.</p>" +
      list
        .map(
          (t) =>
            '<div class="row"><span class="ellipsis">' +
            esc(t.title) +
            "</span><strong>" +
            esc(topic(t)) +
            "</strong></div>",
        )
        .join("") +
      btn("hub-classify", "Appliquer le classement", "folder"),
  );
}

function sourceLinks(sources) {
  return (
    '<div class="sources">' +
    sources
      .map((page, i) =>
        btn(
          "hub-link",
          "[" + (i + 1) + "] " + (page.title || page.url),
          "globe",
          new URL(page.url).hostname,
          page.url,
        ),
      )
      .join("") +
    "</div>"
  );
}
function chatCard(chat) {
  return (
    '<section class="note"><strong>' +
    esc(chat.question) +
    "</strong><p>" +
    esc(chat.text) +
    "</p>" +
    sourceLinks(chat.sources) +
    "</section>"
  );
}
function chatHistory() {
  if (active().private) return;
  openHub(
    "ACE AI · Historique",
    btn("assistant", "Nouvelle analyse", "spark") +
      (s.chats.length
        ? btn("hub-forget", "Effacer l’historique local", "trash") +
          s.chats.map(chatCard).join("")
        : "<p>Aucune conversation enregistrée.</p>"),
  );
}
function chatResult(t, m) {
  const q = t.inquiry;
  if (!q || m.error || t.private || !["ask", "multi"].includes(m.mode))
    return "";
  const chat = {
    id: newItemId(),
    question: q.question,
    text: String(m.text || "").slice(0, 12000),
    sources: q.sources,
  };
  q.answer = chat.text;
  if (s.chatHistory && chat.sources.length) {
    s.chats = [chat, ...s.chats].slice(0, 20);
    save();
  }
  return (
    sourceLinks(chat.sources) +
    '<form id="hub-follow"><input class="field" maxlength="500" required placeholder="Poursuivre sur ces pages…" aria-label="Nouvelle question"><button class="primary">Envoyer</button></form>' +
    btn("hub-chats", "Historique local", "history")
  );
}
function profilesPanel() {
  popup(
    "isolated",
    "<h2>ACE Spaces</h2><p>Chaque profil possède ses propres comptes, cookies, favoris et historique dans une fenêtre séparée. Les espaces de travail ordinaires partagent les comptes du profil.</p>" +
      '<p class="muted">Profil actif · ' +
      esc(profileName()) +
      "</p>" +
      [
        ["personal", "Personnel"],
        ["work", "Travail"],
        ["games", "Gaming"],
      ]
        .map(([key, title]) =>
          btn("hub-profile", title, "space", "Ouvrir", key),
        )
        .join("") +
      (profiles.key
        ? btn("launch-profile", "Principal", "window", "", "")
        : ""),
  );
}
function flow(action = "flow-list", key = "") {
  if (!s.syncAccount || !s.syncOn)
    return popup(
      "flow",
      "<h2>ACE Flow</h2><p>Relie tes PC avec le même compte ACE chiffré pour envoyer des pages.</p>" +
        btn("sync-settings", "Configurer le compte", "sync"),
    );
  const t = active();
  if (action === "flow-send" && !safePage(t)) return;
  popup("flow", "<h2>ACE Flow</h2><p>Lecture du dossier chiffré…</p>");
  send(action, {
    key,
    device: s.deviceId,
    ...(action === "flow-send"
      ? { page: { url: t.url, title: t.title.slice(0, 180) } }
      : {}),
  });
}
function flowResult(m) {
  if (dialog !== "flow" || active().private) return;
  const rows = m.items
    ?.map(
      ({ page, key }) =>
        '<div class="hub-row">' +
        btn(
          "hub-link",
          page.title || page.url,
          "globe",
          new URL(page.url).host,
          page.url,
        ) +
        btn("hub-delete-flow", "Retirer", "trash", "", key) +
        "</div>",
    )
    .join("");
  popup(
    "flow",
    "<h2>ACE Flow</h2><p>Les pages restent visibles par tous les PC liés jusqu’à leur retrait du dossier synchronisé. Vérifie l’adresse avant de la partager.</p>" +
      (safePage(active())
        ? '<p class="address-preview">' +
          esc(active().url) +
          "</p>" +
          btn("hub-send", "Partager cette page", "sync")
        : "") +
      btn("hub-flow", "Actualiser", "reload") +
      (m.error
        ? "<p>Vérifie le compte et le dossier partagé.</p>"
        : rows || "<p>Aucune page partagée.</p>"),
  );
}
function vault(action, url) {
  popup(
    "vault-wait",
    "<h2>ACE Vault</h2><p>Vérifie ton identité avec Windows Hello.</p>" +
      btn("cancel", "Fermer", "stop"),
  );
  send(action, { url, title: active().title, request: ++vaultRequest });
}
function vaultResult(m) {
  if (m.request !== vaultRequest || dialog !== "vault-wait") return;
  if (!m.items) {
    dismiss();
    return toast("Coffre verrouillé. Vérifie Windows Hello et réessaie.");
  }
  popup(
    "vault",
    "<h2>ACE Vault</h2>" +
      btn("cancel", "Verrouiller", "lock") +
      '<p class="muted">Ouverture en navigation privée. Verrouillage automatique dans une minute.</p>' +
      (m.items
        .map(
          (page) =>
            '<div class="hub-row">' +
            btn(
              "hub-private",
              page.title || page.url,
              "lock",
              new URL(page.url).host,
              page.url,
            ) +
            btn("hub-remove-vault", "Retirer", "trash", "", page.url) +
            "</div>",
        )
        .join("") || "<p>Le coffre est vide.</p>"),
  );
  clearTimeout(vaultTimer);
  vaultTimer = setTimeout(() => {
    if (dialog === "vault") dismiss();
  }, 60000);
}
window.addEventListener("blur", () => {
  if (dialog === "vault") dismiss();
});
function mediaPanel() {
  const list = s.tabs.filter(
    (t) =>
      t.private === active().private &&
      t.live &&
      !t.asleep &&
      (t.playing || t.pausedByAce || t.hadMedia),
  );
  popup(
    "media",
    "<h2>Lecteurs multimédias</h2>" +
      (list
        .map(
          (t) =>
            '<section class="note">' +
            btn("select", t.title, "music", "", t.id) +
            '<div class="transport">' +
            [
              ["back", "−10 s"],
              ["toggle", t.playing ? "Pause" : "Lecture"],
              ["forward", "+10 s"],
              ["sound", t.muted ? "Rétablir le son" : "Couper le son"],
            ]
              .map(
                ([op, label]) =>
                  '<button data-do="hub-player" data-val="' +
                  t.id +
                  "/" +
                  op +
                  '">' +
                  label +
                  "</button>",
              )
              .join("") +
            "</div></section>",
        )
        .join("") ||
        "<p>Lance une vidéo ou de la musique dans cette fenêtre.</p>") +
      '<p class="muted">Les commandes de lecture dépendent du lecteur de la page.</p>' +
      btn("hub-media", "Actualiser", "reload"),
  );
}
function privacyPanel() {
  const entries = [...blockedTotals].sort((a, b) => b[1] - a[1]).slice(0, 12);
  popup(
    "defenses",
    "<h2>Protection</h2><p>" +
      profileBlocked +
      " requêtes bloquées dans cette fenêtre depuis son ouverture, hors navigation privée.</p>" +
      entries
        .map(
          ([name, n]) =>
            '<div class="domain-count"><span>' +
            esc(name) +
            "</span><b>" +
            n +
            '</b><progress max="' +
            entries[0][1] +
            '" value="' +
            n +
            '"></progress></div>',
        )
        .join("") +
      '<h3>HaGeZi Light</h3><p id="list-status">Lecture de la liste…</p><p class="muted">Liste facultative de domaines publicitaires et de suivi téléchargée depuis GitHub. Elle complète le filtre intégré.</p>' +
      btn("hub-update-list", "Installer ou actualiser Light", "download") +
      btn("hub-strong", "Installer ou actualiser Pro", "private") +
      btn("hub-clear-list", "Retirer la liste", "trash") +
      btn("hub-reset-stats", "Effacer les compteurs", "reload"),
  );
  send("filter-info");
}
function hubAction(action, v) {
  if (!action.startsWith("hub-")) return false;
  const t = active();
  if (
    t.private &&
    ![
      "hub-media",
      "hub-player",
      "hub-vault",
      "hub-unlock",
      "hub-add-vault",
      "hub-remove-vault",
      "hub-private",
      "hub-spaces",
      "hub-profile",
    ].includes(action)
  ) {
    toast("Commande réservée à la navigation standard.");
    return true;
  }
  switch (action) {
    case "hub-widgets":
      widgetOptions();
      break;
    case "hub-calendar":
      monthOffset = 0;
      calendar();
      break;
    case "hub-month":
      monthOffset += Number(v);
      calendar();
      break;
    case "hub-notes":
      notesPanel();
      break;
    case "hub-mark":
      sendMarks(t, true);
      break;
    case "hub-edit-note":
      notesPanel(v);
      $("#hub-note textarea").focus();
      break;
    case "hub-remove-note": {
      const item = s.notes.find((n) => n.id === v);
      s.notes = s.notes.filter((n) => n.id !== v);
      for (const tab of s.tabs) if (tab.url === item?.url) sendMarks(tab);
      save();
      notesPanel();
      break;
    }
    case "hub-topics":
      organize(false);
      break;
    case "hub-classify":
      organize(true);
      break;
    case "hub-chats":
      chatHistory();
      break;
    case "hub-forget":
      s.chats = [];
      save();
      chatHistory();
      break;
    case "hub-link":
      if (web(v)) add(false, v);
      break;
    case "hub-spaces":
      profilesPanel();
      break;
    case "hub-profile":
      send("isolated", { kind: v });
      break;
    case "hub-flow":
      flow();
      break;
    case "hub-send":
      flow("flow-send");
      break;
    case "hub-delete-flow":
      flow("flow-delete", v);
      break;
    case "hub-vault":
      popup(
        "vault-entry",
        "<h2>ACE Vault</h2><p>Favoris locaux protégés par Windows Hello. Les copies déjà présentes dans tes favoris et ton historique restent en place.</p>" +
          btn("hub-unlock", "Ouvrir le coffre", "lock") +
          (!t.pdf &&
          web(t.url) &&
          !new URL(t.url).username &&
          !new URL(t.url).password
            ? btn("hub-add-vault", "Ajouter cette page au coffre", "plus")
            : ""),
      );
      break;
    case "hub-unlock":
      vault("vault-list");
      break;
    case "hub-add-vault":
      vault("vault-add", t.url);
      break;
    case "hub-remove-vault":
      vault("vault-remove", v);
      break;
    case "hub-private":
      if (web(v)) add(true, v);
      break;
    case "hub-media":
      mediaPanel();
      break;
    case "hub-player": {
      const [id, op] = v.split("/"),
        tab = byId(id);
      if (tab?.live && tab.private === t.private) {
        if (op === "sound") {
          tab.muted = !tab.muted;
          cmd(tab.muted ? "mute" : "unmute", tab);
        } else cmd("media-" + op, tab);
        mediaPanel();
      }
      break;
    }
    case "hub-privacy":
      privacyPanel();
      break;
    case "hub-reset-stats":
      blockedTotals.clear();
      profileBlocked = 0;
      privacyPanel();
      break;
    case "hub-strong":
    case "hub-update-list":
    case "hub-clear-list":
      popup(
        "defenses",
        '<h2>Protection</h2><p id="list-status">Mise à jour…</p>' +
          btn("hub-privacy", "Retour", "back"),
      );
      send(
        action === "hub-strong"
          ? "filter-strong"
          : action === "hub-update-list"
            ? "filter-update"
            : "filter-clear",
      );
      break;
  }
  return true;
}
function hubMessage(m) {
  switch (m.event) {
    case "audio": {
      const t = byId(m.id);
      if (t && m.playing) t.hadMedia = true;
      if (dialog === "media")
        queueMicrotask(() => {
          if (dialog === "media") mediaPanel();
        });
      break;
    }
    case "gaming":
      if (gameDetected !== m.on) {
        gameDetected = m.on;
        updateGame();
        appearance();
      }
      break;
    case "memory":
      pressure(m.rows);
      break;
    case "weather":
      if (m.city === s.weatherCity && forecast?.city === m.city) {
        forecast.data = m.data;
        if ($("#conditions")) $("#conditions").textContent = weatherText();
      }
      break;
    case "highlight":
      if (
        active().id === m.id &&
        active().url === m.url &&
        safePage(active())
      ) {
        if (typeof m.quote === "string" && m.quote.trim())
          newNote("", m.quote.slice(0, 500));
        else toast("Sélectionne du texte sur la page.");
      }
      break;
    case "vault":
      vaultResult(m);
      break;
    case "flow":
      flowResult(m);
      break;
    case "filters":
      if ($("#list-status"))
        $("#list-status").textContent =
          m.count == null
            ? "Échec. La liste précédente est conservée."
            : m.count
              ? m.count.toLocaleString("fr-FR") +
                " domaines supplémentaires actifs dans le filtre."
              : "Filtre intégré uniquement.";
      break;
  }
}
function hubForm(f, val) {
  switch (f.id) {
    case "weather-city":
      s.weatherCity = val;
      forecast = null;
      dismiss();
      render();
      break;
    case "hub-note": {
      const text = f.querySelector("textarea").value.trim();
      const entry = s.notes.find((n) => n.id === f.dataset.id);
      if (!text || active().private) break;
      if (entry) {
        entry.text = text;
        save();
        notesPanel();
      } else newNote(text);
      break;
    }
    case "hub-follow": {
      const q = active().inquiry;
      if (!q || !val) return true;
      if (
        q.tabs?.some((x) => byId(x.id)?.url !== x.url || byId(x.id)?.asleep)
      ) {
        toast("Une page a changé. Sélectionne à nouveau les onglets.");
        return true;
      }
      analyze(
        q.tabs ? "multi" : "ask",
        val,
        q.tabs,
        [q.question, q.answer].join("\n").slice(0, 1600),
      );
      break;
    }
    default:
      return false;
  }
  return true;
}

function cleanAddress(url) {
  return s.cleanLinks ? stripTracking(url) : url;
}
function applyLinkPolicy(t) {
  if (t.live && !t.pdf) cmd("link-policy", t, { enabled: s.cleanLinks });
}
