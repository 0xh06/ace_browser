"use strict";
let onBattery = false,
  deviceRows = [],
  restoreCandidate,
  siteCookies = [],
  chatThread = [],
  chatRequest = 0,
  sessionLocked = false;
const syncPrefs = [
  "theme",
  "vertical_tabs",
  "glass",
  "compact",
  "widgetSide",
  "animated",
  "siteTheme",
  "search_engine",
  "language",
  "translateTo",
  "clockWidget",
  "dateWidget",
  "notesWidget",
  "sleep_minutes",
  "adaptive",
];
function deviceData(local = false) {
  const settings = Object.fromEntries(syncPrefs.map((k) => [k, s[k]]));
  return {
    schema: 2,
    id: s.deviceId,
    name: s.deviceName || "PC",
    time: Date.now(),
    settings,
    notes: s.notes,
    sessions: s.sessions,
    projects: s.projects,
    bookmarks: s.bookmarks.filter(safePage),
    ...(local
      ? {
          board: s.board.filter((c) => c.kind !== "pdf"),
          tabs: normalPages(),
          shortcuts: s.shortcuts,
        }
      : {}),
  };
}
function cloud() {
  const linked = s.syncOn && s.syncAccount;
  popup(
    "devices",
    "<h2>Appareils et sauvegardes</h2>" +
      (linked
        ? '<p>Le dossier chiffré partage favoris, notes, préférences, projets et sessions enregistrées. Choisis quand reprendre une copie sur un autre PC.</p><form id="device-name"><input class="field" maxlength="36" placeholder="Nom de ce PC" required value="' +
          esc(s.deviceName) +
          '"><button class="primary">Partager une copie</button></form>' +
          setting(
            "Actualiser ma copie toutes les deux minutes",
            "cloudAuto",
            onOff,
          ) +
          '<div id="devices">Lecture du dossier…</div><p class="muted">Retirer une copie ne révoque pas le code de liaison. Tous les PC liés ont la même clé.</p>' +
          btn("desk-cloud", "Actualiser", "reload")
        : btn("sync-settings", "Relier un compte chiffré", "sync")) +
      "<h3>Sur ce PC</h3><p>Sauvegarde protégée par le compte Windows. Les cookies, mots de passe, PDF, historiques, discussions et le coffre sont exclus.</p>" +
      btn("desk-backup", "Sauvegarder le profil", "download") +
      btn("desk-recover", "Restaurer une sauvegarde", "folder"),
  );
  if (linked) send("device-list");
}
function publishDevice() {
  if (
    !s.syncAccount ||
    !s.syncOn ||
    !s.deviceName ||
    active().private ||
    capture
  )
    return;
  send("device-publish", { key: s.deviceId, data: deviceData() });
}
function mergeRows(previous, incoming, key, limit) {
  const out = [...previous],
    seen = new Set(previous.map(key));
  for (const x of incoming)
    if (!seen.has(key(x)) && out.length < limit) {
      out.push(x);
      seen.add(key(x));
    }
  return out;
}
function validRows(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= 500 &&
    rows.every(
      (x) =>
        safePage(x) && typeof x.title === "string" && typeof x.url === "string",
    )
  );
}
function previewCopy(data) {
  if (
    active().private ||
    data?.schema !== 2 ||
    !Array.isArray(data.notes) ||
    !Array.isArray(data.bookmarks) ||
    !Array.isArray(data.sessions) ||
    !Array.isArray(data.projects) ||
    !data.settings ||
    typeof data.settings !== "object" ||
    Array.isArray(data.settings) ||
    !data.bookmarks.every((x) => safePage(x) && typeof x.title === "string") ||
    (data.board !== undefined &&
      (!Array.isArray(data.board) ||
        !data.board.every(
          (x) =>
            x &&
            typeof x.id === "string" &&
            /^[\w-]{1,90}$/.test(x.id) &&
            typeof x.text === "string" &&
            (["note", "image"].includes(x.kind) ||
              (x.kind === "url" && safePage(x))),
        ))) ||
    !data.notes.every(
      (x) =>
        x &&
        typeof x.id === "string" &&
        typeof x.text === "string" &&
        (!x.url || safePage(x)),
    ) ||
    !data.sessions.every(
      (x) => Array.isArray(x?.groups) && x.groups.every(validRows),
    ) ||
    !data.projects.every(
      (x) =>
        validRows(x?.pages) &&
        typeof x.id === "string" &&
        typeof x.name === "string" &&
        Array.isArray(x.grid) &&
        x.grid.length <= 4 &&
        x.grid.every(
          (i) => Number.isSafeInteger(i) && i >= 0 && i < x.pages.length,
        ) &&
        new Set(x.grid).size === x.grid.length,
    )
  )
    return toast("Copie incompatible.");
  restoreCandidate = data;
  popup(
    "copy",
    "<h2>Fusionner cette copie ?</h2><p>" +
      esc(data.name) +
      " · " +
      data.bookmarks.length +
      " favoris, " +
      data.notes.length +
      " notes, " +
      data.sessions.length +
      " sessions. Les éléments existants sont gardés et les préférences remplacées. Les onglets éventuels s’ouvriront dans une autre fenêtre.</p>" +
      btn("desk-accept-copy", "Fusionner", "sync") +
      btn("cancel", "Annuler", "stop"),
  );
}
function acceptCopy() {
  const d = restoreCandidate;
  restoreCandidate = null;
  if (!d || active().private) return;
  s.bookmarks = mergeRows(
    s.bookmarks,
    d.bookmarks.filter(safePage),
    (x) => x.url,
    10000,
  );
  s.notes = mergeRows(s.notes, d.notes, (x) => x.id, 200);
  s.projects = mergeRows(s.projects, d.projects, (x) => x.id, 30);
  s.sessions = mergeRows(s.sessions, d.sessions, (x) => JSON.stringify(x), 100);
  const prefs = restore(
    Object.fromEntries(
      syncPrefs
        .filter((k) => typeof d.settings[k] === typeof s[k])
        .map((k) => [k, d.settings[k]]),
    ),
  );
  for (const k of syncPrefs) if (k in d.settings) s[k] = prefs[k];
  if (Array.isArray(d.board))
    s.board = mergeRows(s.board, d.board, (x) => x.id, 40);
  if (Array.isArray(d.shortcuts))
    s.shortcuts = restore({ shortcuts: d.shortcuts }).shortcuts;
  changeLanguage();
  render();
  if (d.tabs?.length && validRows(d.tabs))
    send("restore-group", { groups: [d.tabs] });
  toast("Copie fusionnée.");
}
function startServices(m) {
  if (!s.deviceId)
    s.deviceId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
  if (m.mini) {
    s.vertical_tabs = false;
    document.body.classList.add("mini");
  }
  if (s.battery && !capture) send("power");
  changeLanguage();
}
setInterval(() => {
  if (
    s &&
    !capture &&
    (s.oneBudget ||
      s.performanceMode === "eco" ||
      (s.battery && s.performanceMode !== "fast"))
  )
    send("power");
}, 30000);
setInterval(() => {
  if (!s?.oneLocal && s?.cloudAuto && windowIds[0] === windowId)
    publishDevice();
}, 120000);
function securityMenu() {
  const t = active();
  popup(
    "security",
    "<h2>Données et confidentialité</h2>" +
      btn(
        "orb-gate",
        profileGate
          ? "Désactiver le verrou au démarrage"
          : "Activer Windows Hello au démarrage",
        "lock",
      ) +
      btn("desk-lock", "Verrouiller avec Windows Hello", "lock") +
      setting("Nettoyer à la fermeture", "clearOnExit", onOff) +
      '<p class="muted">À la fermeture normale de la dernière fenêtre, efface cookies, stockage des sites, cache, historique, chronologie et onglets du profil. Les sessions enregistrées restent disponibles.</p>' +
      btn("desk-cache", "Vider le cache disque", "trash") +
      btn("hub-privacy", "Filtres et statistiques", "private") +
      (safePage(t)
        ? btn("desk-cookies", "Cookies de ce site", "globe") +
          btn("permissions", "Permissions du site", "lock")
        : ""),
  );
}
function processSummary(rows) {
  const visible = rows.filter((r) =>
    r.ids.some((id) => byId(id)?.private === active().private),
  );
  const bytes = visible.reduce((a, r) => a + r.bytes, 0);
  return (
    '<details id="processes" ' +
    ($("#processes")?.open ? "open" : "") +
    "><summary>" +
    visible.length +
    " processus · " +
    sizeLabel(bytes) +
    " · " +
    (onBattery ? "Batterie" : "ACE Boost") +
    "</summary>" +
    visible
      .sort((a, b) => b.cpu - a.cpu)
      .map(
        (r) =>
          "<p>PID " +
          Number(r.pid) +
          " · " +
          sizeLabel(r.bytes) +
          " · CPU " +
          Number(r.cpu || 0).toFixed(1) +
          " % " +
          (r.cpu > 20 ? " · Charge élevée" : "") +
          "</p>",
      )
      .join("") +
    "</details>"
  );
}
function adaptiveDelay(t) {
  if (gameOn()) return 0.5;
  if (s.performanceMode === "eco") return 1;
  if (s.performanceMode === "fast") return Infinity;
  if (savingEnergy()) return 2;
  const base = Number(s.sleep_minutes);
  if (!s.adaptive || t.private) return base;
  const count = s.history.find((x) => x.url === t.url)?.visits || 0;
  return t.pin || count >= 5
    ? base * 2
    : count < 2
      ? Math.max(1, base / 2)
      : base;
}
function chatPanel() {
  if (active().private) return toast("Ouvre une page standard.");
  openHub(
    "ACE AI",
    '<div id="thread">' +
      chatThread
        .map(
          (entry) =>
            '<p class="turn ' + entry.role + '">' + esc(entry.text) + "</p>",
        )
        .join("") +
      '</div><form id="assistant-line"><input class="field" required maxlength="1200" placeholder="Poser une question…"><button class="primary">Envoyer</button></form>' +
      assistantExtras() +
      btn("desk-document", "Résumer un document", "document") +
      btn("desk-history", "Rechercher dans l’historique", "history") +
      btn("desk-organize", "Classer les favoris", "folder") +
      btn("desk-compare", "Comparer des produits", "split") +
      btn("desk-new-chat", "Nouvelle conversation", "plus") +
      btn("assistant", "Lire cette page et choisir le modèle", "spark"),
  );
  side.chat = true;
  const log = $("#thread");
  log.scrollTop = log.scrollHeight;
}
const approvedCommands = {
  settings: "Paramètres",
  bookmarks: "Favoris",
  "desk-board": "ACE Canvas",
  new: "Nouvel onglet",
  "desk-time": "ACE Timeline",
  "desk-mini": "ACE Mini",
  "desk-tasks": "ACE Boost",
  "desk-snap": "ACE Workspaces",
};
function proposeAction(text) {
  const key = Object.keys(approvedCommands).find((k) => {
    const label = approvedCommands[k];
    return [label, localize(label)].some((name) =>
      text.toLowerCase().includes(name.replace("ACE ", "").toLowerCase()),
    );
  });
  if (!key || !/^(ouvre|ouvrir|affiche|lance|open|show|افتح)/i.test(text))
    return false;
  popup(
    "proposal",
    "<h2>Confirmer cette action ?</h2>" +
      btn("desk-run", approvedCommands[key], "spark", "", key) +
      btn("cancel", "Annuler", "stop"),
  );
  return true;
}
function compare() {
  askTabs();
  if ($("#ask-tabs input"))
    $("#ask-tabs input").value =
      "Compare ces produits. Une ligne par produit, sans en-tête, séparée par | dans cet ordre : nom | prix | avantage | limite | [source]. Indique inconnu si absent.";
}
function formattedAnswer(m) {
  if (m.mode !== "multi" || m.error || !m.text?.includes("|"))
    return esc(m.error || m.text);
  const rows = m.text
    .split("\n")
    .map((x) => x.replace(/^\||\|$/g, "").split("|"))
    .filter((r) => r.length === 5);
  if (!rows.length) return esc(m.text);
  return (
    '<div class="tablewrap"><table><tr>' +
    ["Produit", "Prix", "Atout", "Limite", "Source"]
      .map((x) => "<th>" + x + "</th>")
      .join("") +
    "</tr>" +
    rows
      .map(
        (r) =>
          "<tr>" + r.map((x) => "<td>" + esc(x) + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</table></div>"
  );
}
function findVisits(q) {
  const tokens = q
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(
      (x) =>
        x.length >= 3 &&
        !"retrouve montre affiche visite visites site sites pages dans avec pour hier semaine derniere dernier aujourd hui cherche recherche ouvert que les des une sur mon moi liens find show visited pages from yesterday today week this last for the about opened search مواقع موقع التي زرت زرتها أمس امس اليوم الاسبوع الماضي ابحث اعرض"
          .split(" ")
          .includes(x),
    );
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  const now = +day;
  day.setDate(day.getDate() - 1);
  const yesterday = +day;
  return s.history
    .filter((x) => {
      const at = x.time * 1000,
        hay = (x.title + " " + x.url)
          .toLowerCase()
          .normalize("NFD")
          .replace(/\p{M}/gu, "");
      if (
        /(?:\b(?:hier|yesterday)\b|أمس|امس)/i.test(q) &&
        !(at >= yesterday && at < now)
      )
        return false;
      if (/aujourd|today|اليوم/i.test(q) && at < now) return false;
      if (
        /semaine|week|الأسبوع|الاسبوع/i.test(q) &&
        at < Date.now() - 604800000
      )
        return false;
      return tokens.every((k) => hay.includes(k));
    })
    .slice(0, 30);
}
function serviceForm(f, val) {
  switch (f.id) {
    case "assistant-line":
      if (!val || active().private) return true;
      if (agentProposal(val) || proposeAction(val)) return true;
      chatThread.push({ role: "user", text: val });
      chatThread = chatThread.slice(-16);
      send("chat", {
        question: chatThread
          .map((x) => x.role + " " + x.text)
          .join("\n")
          .slice(-3000),
        model: s.aiModel,
        request: ++chatRequest,
      });
      chatPanel();
      $("#thread").insertAdjacentHTML("beforeend", "<p>Analyse en cours…</p>");
      break;
    case "visit-query":
      $("#visit-list").innerHTML =
        findVisits(val)
          .map((x) =>
            btn(
              "hub-link",
              x.title,
              "history",
              new Date(x.time * 1000).toLocaleDateString(),
              x.url,
            ),
          )
          .join("") || "<p>Aucune visite.</p>";
      break;
    case "device-name":
      if (!val) return true;
      s.deviceName = val;
      save();
      publishDevice();
      break;
    default:
      return false;
  }
  return true;
}
function serviceAction(a, v) {
  const t = active();
  switch (a) {
    case "desk-security":
      securityMenu();
      break;
    case "desk-lock":
      popup(
        "lock-ask",
        "<h2>Verrouiller les fenêtres du profil ?</h2><p>Windows Hello sera nécessaire pour reprendre cette session. Si le verrou au démarrage est activé, ACE le demandera aussi après une relance.</p>" +
          btn("desk-lock-now", "Verrouiller", "lock") +
          btn("cancel", "Annuler", "stop"),
      );
      break;
    case "desk-lock-now":
      save();
      send("lock");
      break;
    case "desk-cache":
      send("empty-cache");
      break;
    case "desk-once":
      cmd("temporary", t, { origin: modal.dataset.origin, kind: v });
      break;
    case "desk-tasks":
      act("boost");
      break;
    case "desk-cookies":
    case "desk-cookie-remove":
      if (safePage(t))
        cmd("cookies", t, {
          origin: new URL(t.url).origin,
          remove: a === "desk-cookie-remove" ? siteCookies[+v] : null,
        });
      break;
    case "desk-ai":
      chatPanel();
      break;
    case "desk-compare":
      compare();
      break;
    case "desk-run":
      if (Object.hasOwn(approvedCommands, v)) act(v);
      break;
    case "desk-document":
      openHub(
        "Document",
        "<p>Lecture locale des 100 premières pages, jusqu’à 120 000 caractères…</p>",
      );
      send("document", { request: ++chatRequest, model: s.aiModel });
      break;
    case "desk-new-chat":
      chatThread = [];
      chatRequest++;
      chatPanel();
      break;
    case "desk-history":
      popup(
        "visits",
        '<h2>Rechercher une visite</h2><form id="visit-query"><input class="field" required placeholder="Sites de cuisine visités hier"><button class="primary">Rechercher</button></form><div id="visit-list"></div>',
      );
      break;
    case "desk-organize":
      popup(
        "classify",
        "<h2>Classer les favoris par sujet ?</h2><p>Le titre et le domaine déterminent le dossier. Les dossiers existants sont conservés.</p>" +
          btn("desk-sort", "Classer les favoris sans dossier", "folder"),
      );
      break;
    case "desk-sort":
      for (const b of s.bookmarks)
        if (!folderOf(b.url))
          s.bookmarkFolders.push({ url: b.url, name: topic(b) });
      render();
      break;
    case "desk-cloud":
      cloud();
      break;
    case "desk-device":
      send("device-read", { key: v });
      break;
    case "desk-send":
      if (safePage(t))
        send("flow-send", {
          target: v,
          device: s.deviceId,
          page: { url: t.url, title: t.title.slice(0, 180) },
        });
      break;
    case "desk-remove-copy":
      popup(
        "remove-copy",
        "<h2>Retirer cette copie du dossier partagé ?</h2>" +
          btn("desk-remove-device", "Retirer", "trash", "", v) +
          btn("cancel", "Annuler", "stop"),
      );
      break;
    case "desk-remove-device":
      if (v === s.deviceId) {
        s.cloudAuto = false;
        save();
      }
      cloud();
      send("device-delete", { key: v });
      break;
    case "desk-backup":
      if (!t.private) send("backup", { data: deviceData(true) });
      break;
    case "desk-recover":
      if (!t.private) send("recover");
      break;
    case "desk-accept-copy":
      acceptCopy();
      break;
    case "desk-install":
      popup(
        "install",
        "<h2>Installer cette extension ?</h2><p>Elle pourra accéder aux pages HTTP et HTTPS du profil pour traiter son raccourci clavier.</p>" +
          btn("desk-install-yes", "Installer", "extension", "", v) +
          btn("cancel", "Annuler", "stop"),
      );
      break;
    case "desk-install-yes":
      if (extensionsActive && s.extensions)
        send("add-extension", { builtin: v });
      break;
    case "desk-library":
      popup(
        "library",
        "<h2>Bibliothèque ACE</h2><p>Active les extensions et relance ACE pour installer ces outils locaux.</p><h3>Lisibilité</h3><p>Alt+Maj+L ajuste l’interligne et la largeur du texte.</p>" +
          (extensionsActive && s.extensions
            ? btn("desk-install", "Installer Lisibilité", "plus", "", "reading")
            : "") +
          "<h3>Copier le titre</h3><p>Alt+Maj+C copie le titre et le lien en Markdown sur les pages compatibles.</p>" +
          (extensionsActive && s.extensions
            ? btn(
                "desk-install",
                "Installer Copier le titre",
                "plus",
                "",
                "copy-link",
              )
            : "") +
          btn("extensions", "Gérer les extensions", "extension"),
      );
      break;
  }
}
function serviceMessage(m) {
  switch (m.event) {
    case "flow":
      if (dialog !== "flow") {
        toast(
          m.error ? "Échec de l’envoi." : "Onglet partagé avec l’appareil.",
        );
        return true;
      }
      return false;
    case "board-file":
      if (!active().private && s.board.length < 40)
        boardAdd("pdf", m.name, m.key);
      else if (!s.board.some((c) => c.url === m.key))
        send("board-release", { file: m.key });
      break;
    case "backup-ok":
      toast("Sauvegarde enregistrée.");
      break;
    case "backup-read":
      previewCopy(m.data);
      break;
    case "devices":
      if (!$("#devices")) break;
      deviceRows = m.items || [];
      $("#devices").innerHTML = m.error
        ? "Dossier indisponible."
        : deviceRows
            .map(
              (x) =>
                '<section class="note"><strong>' +
                esc(x.name) +
                "</strong> · " +
                new Date(x.time).toLocaleString() +
                btn("desk-device", "Consulter et fusionner", "sync", "", x.id) +
                (safePage(active()) && x.id !== s.deviceId
                  ? btn("desk-send", "Envoyer cet onglet", "forward", "", x.id)
                  : "") +
                btn("desk-remove-copy", "Retirer la copie", "trash", "", x.id) +
                "</section>",
            )
            .join("") || "<p>Aucune copie disponible.</p>";
      break;
    case "chat":
      if (m.request !== chatRequest) return true;
      if (side?.hub === "Document") {
        openHub("Document", "<p>" + esc(m.text) + "</p>");
        break;
      }
      if (active().private) break;
      chatThread.push({ role: "bot", text: m.text });
      if (s.voiceReply && side?.chat) speakReply(m.text);
      if (s.chatHistory) {
        s.chats = [
          {
            id: newItemId(),
            question: chatThread.at(-2)?.text || "",
            text: m.text,
            sources: [],
          },
          ...s.chats,
        ].slice(0, 20);
        save();
      }
      if (side?.chat) chatPanel();
      break;
    case "armed":
      toast("Prochaine demande autorisée pendant 60 secondes.");
      break;
    case "cookies":
      if (
        m.id !== s.active ||
        !safePage(active()) ||
        new URL(active().url).origin !== m.origin
      )
        break;
      siteCookies = m.rows;
      popup(
        "cookies",
        "<h2>Cookies de " +
          esc(m.origin) +
          "</h2>" +
          (m.ok
            ? siteCookies
                .map((c, i) =>
                  btn(
                    "desk-cookie-remove",
                    "Supprimer " + c.name,
                    "trash",
                    c.domain + c.path,
                    i,
                  ),
                )
                .join("") || "<p>Aucun cookie pour cette adresse.</p>"
            : "Lecture impossible."),
      );
      break;
    case "purged":
      toast(m.ok ? "Cache vidé." : "Nettoyage impossible.");
      break;
    case "power":
      if (m.battery !== onBattery) {
        onBattery = m.battery;
        appearance();
        suspendIdle();
      }
      break;
    default:
      return false;
  }
  return true;
}
function lockScreen(locked) {
  sessionLocked = locked;
  if (locked) {
    if (dialog) dismiss();
    if (side) closeSide();
    window.speechSynthesis?.cancel();
    chatThread = [];
    chatRequest++;
    prevLayout = "";
    planSteps = [];
    relayPending = null;
    remoteBoard = [];
    remoteRev = null;
    document.body.classList.add("locked");
    $("#lock-screen").hidden = false;
    $("#unlock").focus();
  } else {
    document.body.classList.remove("locked");
    $("#lock-screen").hidden = true;
    prevLayout = "";
    if (s) render(false);
    else send("ready");
  }
}
document.addEventListener(
  "keydown",
  (e) => {
    if (sessionLocked) {
      e.stopImmediatePropagation();
      if (e.key === "Enter" && !e.repeat && e.target.id === "unlock") {
        e.preventDefault();
        send("unlock");
      }
    }
  },
  true,
);
document.addEventListener(
  "click",
  (e) => {
    if (!sessionLocked) return;
    e.stopImmediatePropagation();
    if (e.target.id === "unlock") send("unlock");
    if (e.target.id === "exit-locked") send("quit-all");
  },
  true,
);
