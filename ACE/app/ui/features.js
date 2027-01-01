"use strict";
let side = null,
  aiSequence = 0,
  syncGeneration = 0,
  syncPending = false,
  syncPendingItems = [],
  lastMica = "",
  lastSync = "",
  latestNotice = null;
let previewTimer, noticeTimer;
const toolsList = [
  ...hubTools,
  ["sessions", "Sessions enregistrées", "folder"],
  ["reader", "Mode lecture", "document"],
  ["capture-page", "Capturer la page", "edit"],
  ["bindings", "Raccourcis clavier", "command"],
  ["extensions", "Extensions", "panel"],
  ["duplicates", "Fermer les doublons", "split"],
  ["picture", "Vidéo flottante", "peek", "Alt+V"],
  ["permissions", "Permissions du site", "lock"],
  ["devtools", "Outils de développement", "document", "F12"],
  ["focus-mode", "ACE Focus", "full", "Ctrl+M"],
  ["boost", "ACE Boost", "pulse"],
  ["peek", "ACE Peek", "peek", "Alt+clic"],
  ["assistant", "ACE AI", "spark"],
  ["open-pdf", "Ouvrir un PDF", "document", "Ctrl+O"],
  ["import", "Importer des favoris", "download"],
  ["protection", "Protection de la navigation", "private"],
  ["passwords", "Mots de passe", "lock"],
  ["sync-settings", "Synchroniser les favoris", "sync"],
];
function featureOptions() {
  const toggle = { true: "Activé", false: "Désactivé" };
  return (
    "<h2>Personnalisation</h2>" +
    setting("Fond d’écran", "wallpaper", {
      alpine: "Alpes",
      waves: "Ondes",
      aurora: "Aurore",
      plain: "Uni",
      ...(personalWall ? { custom: "Mon image" } : {}),
    }) +
    setting("ACE Glass", "glass", toggle) +
    setting("Couleur selon le domaine actif", "siteTheme", toggle) +
    setting("Mode minimaliste", "minimal", toggle) +
    btn("hub-widgets", "Widgets de l’accueil", "settings") +
    btn("hub-spaces", "ACE Spaces · comptes séparés", "space") +
    setting("Mica · Windows 11", "mica", toggle) +
    setting("Barre latérale flottante", "floating", toggle) +
    setting(
      "Réduction automatique de la barre latérale",
      "auto_sidebar",
      toggle,
    ) +
    setting("Miniatures des onglets", "previews", toggle) +
    "<h2>Protection et données</h2>" +
    setting("Filtre publicitaire et anti-pistage", "block_ads", toggle) +
    setting("Nettoyer les liens de suivi", "cleanLinks", toggle) +
    btn("hub-privacy", "Tableau de bord et liste de filtrage", "private") +
    btn("hub-vault", "ACE Vault", "lock") +
    btn("hub-flow", "ACE Flow", "sync") +
    btn("protection", "Protection et exceptions", "private") +
    btn("passwords", "Mots de passe", "lock") +
    btn("import", "Importer les favoris", "download") +
    btn(
      "sync-settings",
      s.syncOn
        ? s.syncAccount
          ? "Compte ACE · " + s.syncAccount
          : "Synchronisation des favoris activée"
        : "Synchroniser les favoris",
      "sync",
    ) +
    "<h2>Lecture et ressources</h2>" +
    boostOptions() +
    setting(
      "Conserver les 20 dernières réponses ACE AI",
      "chatHistory",
      toggle,
    ) +
    btn("hub-chats", "Consulter ou effacer les conversations", "history") +
    setting("Traduction automatique", "auto_translate", toggle) +
    '<p class="muted">Ollama et qwen3:4b sont nécessaires. Les pages en langue étrangère sont traduites dans le volet ACE AI. Le mode privé exclut la traduction automatique.</p>' +
    btn("assistant", "Configurer ACE AI", "spark") +
    setting("Délai de mise en veille", "sleep_minutes", {
      2: "2 minutes",
      5: "5 minutes",
      10: "10 minutes",
      30: "30 minutes",
    }) +
    btn("boost", "ACE Boost", "pulse")
  );
}
function featureAppearance() {
  document.body.classList.toggle("floating", s.floating && s.vertical_tabs);
  document.body.classList.toggle("saver", savingEnergy());
  document.body.dataset.wall =
    s.performanceMode === "eco"
      ? "plain"
      : s.wallpaper === "custom"
        ? "alpine"
        : s.wallpaper;
  if (s.performanceMode !== "eco" && s.wallpaper === "custom" && personalWall)
    document.body.style.setProperty("--sky", 'url("' + personalWall + '")');
  else document.body.style.removeProperty("--sky");
  document.body.classList.toggle(
    "auto-hide",
    !!s.auto_sidebar && s.vertical_tabs && !s.collapsed,
  );
  document.body.classList.toggle("mica", !!s.mica);
  const dark = !document.documentElement.classList.contains("light"),
    next = String(s.mica) + dark;
  if (next !== lastMica) {
    lastMica = next;
    send("mica", { enabled: !!s.mica, dark });
  }
}
function screenFocus(on) {
  if (on) closeSide();
  document.body.classList.toggle("focus-mode", on);
  $("#leaveFocus").hidden = !on;
  if (on) toast("Mode Focus · Échap pour quitter");
  layout();
}
function closeSide() {
  if (side?.preview) send("drop", { id: side.preview });
  side = null;
  $("#sidecar").hidden = true;
  $("#sidecar").innerHTML = "";
  layout();
}
function openSide(label, html) {
  const box = $("#sidecar");
  box.hidden = false;
  box.innerHTML =
    "<header><strong>" +
    esc(label) +
    '</strong><button data-do="close-side" aria-label="Fermer">' +
    icon("stop") +
    "</button></header>" +
    html;
  layout();
}
function peek(url) {
  if (!web(url)) return;
  closeSide();
  screenFocus(false);
  secondary = 0;
  if (active().url) render(false);
  side = { tab: active().id, preview: ++seq, url };
  send("open", { id: side.preview, url, private: active().private });
  openSide(
    "ACE Peek",
    '<button class="item" data-do="promote">' +
      icon("forward") +
      "<span>" +
      esc(new URL(url).hostname) +
      '</span>Ouvrir</button><div class="pane" data-pane="' +
      side.preview +
      '">Chargement…</div>',
  );
}
function aiHelp() {
  return (
    '<p class="muted">Les analyses restent sur ce PC. Installe Ollama et choisis un modèle. Le résumé par extraits reste disponible sans modèle.</p>' +
    setting("Modèle", "aiModel", {
      "qwen3:1.7b": "Qwen 3 · léger",
      "qwen3:4b": "Qwen 3 · équilibré",
      "qwen3:8b": "Qwen 3 · détaillé",
    }) +
    btn("ollama", "Télécharger Ollama", "download") +
    btn("prepare-model", "Installer le modèle choisi", "download")
  );
}
function askTabs() {
  const pages = s.tabs.filter((t) => t.live && !t.asleep && safePage(t));
  if (pages.length < 2)
    return toast("Ouvre au moins deux pages standard dans cette fenêtre.");
  popup(
    "ask-tabs",
    '<h2>Interroger plusieurs pages</h2><form id="ask-tabs"><input class="field" maxlength="500" required placeholder="Ta question" aria-label="Ta question"><p class="muted">Choisis 2 à 4 onglets. ACE AI lira des extraits des pages dans cet ordre.</p>' +
      pages
        .map(
          (t, i) =>
            '<label class="row"><input type="checkbox" value="' +
            t.id +
            '" ' +
            (t.id === s.active ? "checked" : "") +
            '><span class="ellipsis">' +
            esc(t.title || t.url) +
            "</span></label>",
        )
        .join("") +
      '<div class="tool-footer"><button type="button" data-do="cancel">Annuler</button><button class="primary">Demander à ACE AI</button></div></form>',
  );
}
function assistantMenu() {
  const canRead = active().url && !active().pdf;
  popup(
    "assistant",
    "<h2>ACE AI</h2>" +
      btn("desk-ai", "Conversation locale", "spark") +
      btn("desk-document", "Résumer un document", "document") +
      (!active().private
        ? btn("hub-chats", "Historique des conversations", "history") +
          setting("Conserver les 20 dernières réponses", "chatHistory", {
            true: "Activé",
            false: "Désactivé",
          })
        : "") +
      (canRead
        ? btn("analyze", "Résumer", "document", "", "summary") +
          (web(active().url) &&
          /(^|\.)youtube\.com$/.test(new URL(active().url).hostname)
            ? btn(
                "analyze",
                "Résumer la transcription YouTube",
                "spark",
                "",
                "video",
              )
            : "") +
          (!active().private
            ? btn("ask-tabs", "Interroger plusieurs onglets", "search")
            : "") +
          btn("analyze", "Expliquer", "spark", "", "explain") +
          btn("ask-page", "Poser une question sur cette page", "search") +
          btn("analyze", "Corriger le texte", "edit", "", "correct") +
          btn("analyze", "Reformuler le texte", "edit", "", "rewrite") +
          btn("analyze", "Traduire un passage", "globe", "", "translate") +
          btn("analyze", "Traduire toute la page", "globe", "", "page") +
          (active().translated
            ? btn("restore-page", "Afficher l’original", "globe")
            : "")
        : "<p>Ouvre une page web pour lire son contenu.</p>") +
      '<p class="muted">Les analyses utilisent jusqu’à 12 000 caractères sur ce PC. La traduction de page et les transcriptions peuvent lire jusqu’à 120 000 caractères. Vérifie les réponses importantes.</p>' +
      aiHelp(),
  );
}
function analyze(mode, question, tabs, context) {
  const t = active();
  if (
    !t.url ||
    t.pdf ||
    (mode === "automatic" &&
      (t.private ||
        side ||
        dialog ||
        secondary ||
        document.body.classList.contains("focus-mode")))
  )
    return;
  if (mode !== "automatic") {
    closeSide();
    side = { tab: t.id };
    openSide("ACE AI", '<p class="reading">Analyse en cours…</p>');
  }
  if (mode === "ask" || mode === "multi") {
    if (tabs?.some((p) => !safePage(byId(p.id)))) {
      closeSide();
      return toast("Adresse non partageable.");
    }
    const sources = (tabs || [t])
      .map((x) => byId(x.id))
      .filter(safePage)
      .map((p) => ({ url: p.url, title: p.title.slice(0, 180) }));
    t.inquiry = { question, tabs, sources };
  }
  t.aiRequest = ++aiSequence;
  cmd("assistant", t, {
    mode,
    question,
    context,
    tabs,
    model: s.aiModel,
    target: s.translateTo,
    request: t.aiRequest,
    url: t.url,
  });
}
function answer(m) {
  const t = active();
  if (m.id !== t.id || m.url !== t.url || m.request !== t.aiRequest || m.skip)
    return;
  if (m.mode === "automatic") {
    if (
      side ||
      dialog ||
      secondary ||
      !s.auto_translate ||
      t.private ||
      document.body.classList.contains("focus-mode")
    )
      return;
    if (m.error) {
      toast("Traduction indisponible · consulte ACE AI");
      return;
    }
    side = { tab: t.id };
  } else if (!side || side.preview || side.hub) return;
  if (m.mode === "page" && m.rows) {
    cmd("apply-translation", t, {
      request: m.request,
      url: m.url,
      rows: m.rows,
    });
    return;
  }
  const title = m.excerpt
    ? "Extraits de la page"
    : {
        summary: "Résumé",
        video: "Résumé de la transcription",
        multi: "Réponse sur les onglets",
        explain: "Explication",
        ask: "Réponse",
        correct: "Correction",
        rewrite: "Reformulation",
      }[m.mode] || "Traduction";
  openSide(
    title,
    '<article class="reading">' +
      (m.condensed
        ? '<p class="muted">Synthèse à partir d’extraits de la transcription.</p>'
        : "") +
      formattedAnswer(m) +
      (m.error || m.excerpt
        ? aiHelp()
        : '<p class="muted">ACE AI · ' +
          esc(m.model || s.aiModel) +
          " sur cet appareil</p>") +
      chatResult(t, m) +
      "</article>",
  );
}
function importBookmarks(source, extension) {
  let rows = [];
  if (extension === "json") {
    const tree = JSON.parse(source);
    const pending = Array.isArray(tree)
      ? tree.slice()
      : Object.values(tree.roots || { root: tree });
    while (pending.length) {
      const item = pending.pop();
      if (!item || typeof item !== "object") continue;
      if (Array.isArray(item.children))
        for (const child of item.children) pending.push(child);
      const url = item.url || item.uri;
      if (typeof url === "string") rows.push([url, item.name || item.title]);
    }
  } else {
    const doc = new DOMParser().parseFromString(source, "text/html");
    rows = Array.from(doc.querySelectorAll("a[href]"), (link) => [
      link.getAttribute("href"),
      link.textContent,
    ]);
  }
  const seen = new Set(s.bookmarks.map((b) => b.url));
  let count = 0;
  for (const [raw, title] of rows) {
    if (!web(raw) || raw.length > 8192) continue;
    const u = new URL(raw);
    if (u.username || u.password || seen.has(u.href)) continue;
    seen.add(u.href);
    s.bookmarks.push({
      url: u.href,
      title:
        String(title || u.hostname)
          .trim()
          .slice(0, 512) || u.hostname,
    });
    count++;
  }
  return count;
}
function syncMenu() {
  const info = s.syncAccount
    ? "<h2>Compte ACE · " +
      esc(s.syncAccount) +
      "</h2><p>Les favoris sont chiffrés avant de quitter ce PC. Garde ton code de liaison à part. Déconnecter ce PC conserve le fichier partagé.</p>"
    : "<h2>Favoris entre appareils</h2><p>Utilise le même dossier privé synchronisé sur chaque PC, par exemple dans OneDrive. ACE fusionne les favoris toutes les deux minutes. Les suppressions sont partagées.</p>";
  const plain =
    '<p class="muted">Le mode classique écrit les titres et les adresses en clair dans ACE-favoris-v1.json. La déconnexion conserve ce fichier.</p>';
  popup(
    "sync",
    info +
      btn("desk-cloud", "Appareils et sauvegardes", "window") +
      '<p role="status" id="sync-status">' +
      syncStatus() +
      "</p>" +
      (syncPending
        ? ""
        : s.syncOn
          ? (s.syncAccount
              ? ""
              : plain + btn("sync-choose", "Changer de dossier", "folder")) +
            btn("sync-now", "Synchroniser maintenant", "sync") +
            btn("sync-off", "Déconnecter ce PC", "stop")
          : '<h3>Compte ACE facultatif</h3><p class="muted">Seuls les favoris sont partagés. Leur contenu est chiffré sur ce PC avant la synchronisation.</p>' +
            btn("account-create", "Créer un compte chiffré", "lock") +
            btn("account-link", "Relier ce PC avec mon code", "sync") +
            "<details><summary>Mode classique sans chiffrement</summary>" +
            plain +
            btn("sync-choose", "Choisir le dossier", "folder") +
            "</details>"),
  );
}
function accountForm(create) {
  popup(
    "account-form",
    "<h2>" +
      (create ? "Créer un compte ACE" : "Relier ce PC") +
      "</h2>" +
      "<p>" +
      (create
        ? "Choisis un nouveau dossier privé synchronisé. Conserve le code qui va s’afficher pour relier un autre PC."
        : "Entre le code de liaison, puis choisis le dossier contenant ACE-compte-v1.bin. Les favoris de ce PC seront ajoutés au compte.") +
      "</p>" +
      '<form id="account-form" autocomplete="off" data-mode="' +
      (create ? "create" : "link") +
      '"><label>' +
      (create ? "Nom du compte" : "Code de liaison") +
      '<input class="field" required autocomplete="off" spellcheck="false" ' +
      (create
        ? 'maxlength="48"'
        : 'type="password" minlength="43" maxlength="43"') +
      "></label>" +
      '<div class="tool-footer"><button data-do="sync-settings" type="button">Annuler</button><button class="primary">Choisir le dossier</button></div></form>',
  );
}
function showAccountCode(code) {
  popup(
    "account-code",
    '<h2>Conserve ton code de liaison</h2><p>Il permet de lire tes favoris avec le fichier partagé. Enregistre-le dans ton gestionnaire de mots de passe, séparément du dossier. ACE ne pourra pas le récupérer pour toi.</p><input id="link-code" class="field" readonly autocomplete="off" spellcheck="false" aria-label="Code de liaison"><div class="tool-footer"><button class="primary" data-do="sync-settings">J’ai enregistré mon code</button></div>',
  );
  const field = $("#link-code");
  field.value = code;
  field.select();
}
function shareable(b) {
  if (!web(b.url) || typeof b.title !== "string") return false;
  const u = new URL(b.url);
  return (
    !u.username &&
    !u.password &&
    new Blob([b.url]).size <= 8192 &&
    new Blob([b.title]).size <= 4096
  );
}
let syncFailed = false,
  syncAgain = false;
function syncStatus() {
  if (syncPending) return "Synchronisation en cours…";
  if (syncFailed)
    return "Dossier inaccessible. Vérifie la connexion au dossier partagé.";
  if (!s.syncOn) return "Ce PC n’est pas connecté.";
  return s.syncedAt
    ? "Dernière synchronisation le " +
        new Date(s.syncedAt).toLocaleString("fr-FR") +
        " · " +
        (s.syncBase?.length || 0) +
        " favoris"
    : "En attente de synchronisation.";
}
function syncNow(choose = false, account = null) {
  if (s.oneLocal) return toast("Mode local actif dans ACE ONE.");
  if (syncPending && !choose) {
    syncAgain = true;
    return;
  }
  if (syncPending || capture || (!choose && !s.syncOn)) return;
  syncPending = true;
  syncFailed = false;
  if ($("#sync-status")) $("#sync-status").textContent = syncStatus();
  const items = s.bookmarks
    .filter(shareable)
    .map(({ title, url }) => ({ title, url }));
  syncPendingItems = items.map((b) => b.url);
  send(
    account
      ? account.name
        ? "account-create"
        : "account-link"
      : choose
        ? "sync-choose"
        : "sync",
    {
      ...account,
      items,
      base: s.syncBase || [],
      generation: ++syncGeneration,
    },
  );
}
function syncResult(m) {
  if (m.generation !== syncGeneration) return;
  syncPending = false;
  if (m.event === "sync-error") {
    syncFailed = true;
    syncAgain = false;
    if ($("#sync-status")) $("#sync-status").textContent = syncStatus();
    if (dialog === "sync") syncMenu();
    toast(
      "Vérifie le code et le dossier. Pour créer un compte, choisis un nouveau dossier.",
    );
    return;
  }
  const local = new Set(s.bookmarks.map((b) => b.url)),
    before = new Set(syncPendingItems);
  const keep = s.bookmarks.filter((b) => !before.has(b.url));
  const valid = m.items.filter(shareable);
  s.syncBase = valid.map((b) => b.url);
  s.bookmarks = keep.concat(
    valid.filter((b) =>
      before.has(b.url) ? local.has(b.url) : !local.has(b.url),
    ),
  );
  s.syncAccount = m.account || "";
  s.syncOn = true;
  s.syncedAt = Date.now();
  save();
  if (active().view === "bookmarks" || active().view === "settings")
    render(false);
  else toolbar();
  if (m.choose || lastSync !== JSON.stringify(s.syncBase))
    toast("Favoris synchronisés");
  if (m.code) showAccountCode(m.code);
  else if (dialog === "sync") syncMenu();
  lastSync = JSON.stringify(s.syncBase);
  if ($("#sync-status")) $("#sync-status").textContent = syncStatus();
  if (syncAgain) {
    syncAgain = false;
    syncNow();
  }
}
function boostPanel(rows) {
  const list = s.tabs.filter((t) => t.url && t.private === active().private);
  return (
    performanceGraph(rows) +
    processSummary(rows) +
    '<h2>ACE Boost</h2><p class="muted">Mémoire et part du processeur utilisée par les processus de rendu. Mesure toutes les deux secondes. Un processus partagé est indiqué sur chaque onglet concerné. Les autres processus du navigateur sont exclus.</p>' +
    (list
      .map((t) => {
        const processes = rows.filter(
          (row) => row.ids.includes(t.id) && row.bytes,
        );
        const size = processes.reduce((sum, row) => sum + row.bytes, 0);
        const sampled = processes.filter((r) => Number.isFinite(r.cpu));
        const cpu = sampled.reduce((sum, r) => sum + r.cpu, 0);
        const detail = t.unloaded
          ? "Libéré · rechargement au retour"
          : t.asleep
            ? "En veille"
            : !t.live
              ? "Chargement différé"
              : size
                ? Math.max(1, Math.round(size / 1048576)) +
                  " Mo" +
                  (processes.some((row) => row.ids.length > 1)
                    ? " · partagés"
                    : "") +
                  (sampled.length
                    ? " · CPU " + cpu.toFixed(1).replace(".", ",") + " %"
                    : " · CPU en cours de mesure")
                : "Mesure indisponible";
        const canSleep =
          t.id !== s.active &&
          !paneVisible(t.id) &&
          t.live &&
          !t.loading &&
          !t.playing &&
          !t.asleep &&
          !t.pdf &&
          t.progress == null;
        return (
          '<div class="row"><button class="item" data-do="select" data-val="' +
          t.id +
          '">' +
          icon("globe") +
          "<span>" +
          esc(t.title) +
          "<small>" +
          detail +
          "</small></span></button>" +
          (canSleep
            ? '<button data-do="snooze" data-val="' +
              t.id +
              '">Mettre en veille</button>'
            : "") +
          "</div>"
        );
      })
      .join("") || "<p>Aucun site ouvert.</p>") +
    "<p>Budget · " +
    (+s.ramBudget ? s.ramBudget + " Mo" : "sans limite") +
    " · Gaming " +
    (gameOn() ? "actif" : "inactif") +
    "</p>" +
    btn("settings", "Régler les ressources", "settings") +
    btn("snooze-idle", "Mettre en veille les onglets inactifs", "pulse") +
    btn("boost", "Actualiser", "reload")
  );
}
function island() {
  const box = $("#island"),
    visible = [...s.tabs, ...backgroundTabs.values()].filter(
      (t) => t.private === active().private,
    );
  const audio =
    visible.find((t) => t.playing) || visible.find((t) => t.pausedByAce);
  const file = visible.find((t) => t.progress != null);
  const notice =
    latestNotice && latestNotice.private === active().private
      ? latestNotice
      : null;
  box.hidden = !(audio || file || notice);
  box.innerHTML =
    (audio
      ? '<button data-do="select" data-val="' +
        audio.id +
        '">' +
        icon("music") +
        "<span>" +
        esc(audio.title) +
        '</span></button><button data-do="media-toggle" data-val="' +
        audio.id +
        '">' +
        (audio.pausedByAce ? "Reprendre" : "Pause") +
        '</button><button data-do="sound" data-val="' +
        audio.id +
        '">' +
        (audio.muted ? "Activer le son" : "Muet") +
        "</button>"
      : "") +
    (audio
      ? '<button data-do="hub-media" title="Tous les lecteurs" aria-label="Tous les lecteurs">' +
        icon("dots") +
        "</button>"
      : "") +
    (file
      ? '<button data-do="file-progress" data-val="' +
        file.id +
        '">' +
        icon("download") +
        (file.transfers?.size > 1
          ? file.transfers.size + " téléchargements"
          : file.progress
            ? file.progress + " %"
            : "Téléchargement…") +
        "</button>"
      : "") +
    (notice ? '<span class="ellipsis">' + esc(notice.text) + "</span>" : "");
}
function activity(text, priv) {
  latestNotice = { text, private: priv };
  island();
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    latestNotice = null;
    island();
  }, 4500);
}

function featureAction(a, v) {
  const t = active(),
    tab = byId(v);
  switch (a) {
    case "tools":
      popup(
        "tools",
        "<h2>Outils ACE</h2>" +
          toolsList.map((item) => btn(...item)).join("") +
          (t.url
            ? btn("print", "Imprimer ou enregistrer en PDF", "document")
            : "") +
          btn("custom", "Personnaliser l’accueil", "edit"),
      );
      break;
    case "focus-mode":
      screenFocus(!document.body.classList.contains("focus-mode"));
      break;
    case "peek":
      popup(
        "peek",
        '<h2>ACE Peek</h2><p>Alt + clic sur un lien pour l’ouvrir à côté de la page.</p><form id="peek-form"><input class="field" required placeholder="Adresse à prévisualiser" aria-label="Adresse à prévisualiser"><button class="primary">Afficher</button></form>',
      );
      break;
    case "close-side":
      closeSide();
      break;
    case "promote": {
      const url = side?.url;
      closeSide();
      if (web(url)) add(t.private, url);
      break;
    }
    case "open-pdf":
      send("open-pdf", { id: ++seq });
      break;
    case "print":
      cmd("print");
      break;
    case "assistant":
      assistantMenu();
      break;
    case "ollama":
      add(t.private, "https://ollama.com/download/windows");
      break;
    case "analyze":
      analyze(v);
      break;
    case "boost":
      popup("boost", boostPanel([]));
      send("memory");
      break;
    case "snooze-idle":
      suspendIdle(true);
      popup("boost", boostPanel([]));
      send("memory");
      break;
    case "snooze":
      if (tab && !tab.asleep && canSleep(tab, true)) {
        sleepTab(tab);
        strip();
        popup("boost", boostPanel([]));
        send("memory");
      }
      break;
    case "transfer": {
      const [id, transfer, command] = v.split("/");
      const item = byId(id) || backgroundTabs.get(Number(id));
      if (
        item &&
        item.private === t.private &&
        item.transfers?.has(Number(transfer))
      )
        cmd("transfer", item, { transfer: Number(transfer), command });
      break;
    }
    case "native-files":
      if (tab?.live && tab.private === t.private) {
        switchTo(tab.id);
        cmd("downloads", tab);
      }
      break;
    case "file-progress":
      show("downloads");
      break;
    case "sound":
      if (tab) {
        tab.muted = !tab.muted;
        cmd(tab.muted ? "mute" : "unmute", tab);
        island();
      }
      break;
    case "media-toggle":
      if (tab) {
        cmd("media-toggle", tab);
        tab.pausedByAce = !tab.pausedByAce;
        island();
      }
      break;
    case "filter-site": {
      if (!web(t.url) || t.private) break;
      const origin = new URL(t.url).origin;
      s.filterExceptions = s.filterExceptions.includes(origin)
        ? s.filterExceptions.filter((x) => x !== origin)
        : [...s.filterExceptions, origin];
      sendPolicy();
      save();
      cmd("reload");
      break;
    }
    case "filter-reset":
      s.filterExceptions = [];
      sendPolicy();
      save();
      toast("Exceptions supprimées. Recharge les pages concernées.");
      break;
    case "protection":
      popup(
        "privacy",
        "<h2>Protection de la navigation</h2><p class='muted'>ACE demande à Microsoft Defender SmartScreen de vérifier les sites et les téléchargements. La protection dépend des réglages Windows et de WebView2.</p><p>" +
          (t.blocked || 0) +
          " requête(s) bloquée(s) sur cette page.</p>" +
          (t.private
            ? ""
            : "<p>" +
              profileBlocked +
              " requête(s) bloquée(s) dans les onglets standards depuis l’ouverture d’ACE.</p>") +
          privacyDetail(t) +
          (!t.private
            ? btn("hub-privacy", "Tableau de bord et filtres", "pulse")
            : "") +
          btn("permissions", "Permissions du site", "lock") +
          setting("Filtre publicitaire et anti-pistage", "block_ads", {
            true: "Activé",
            false: "Désactivé",
          }) +
          '<p class="muted">ACE bloque une liste locale de domaines et renforce la prévention du suivi de WebView2. Recharge la page après modification.</p>',
      );
      break;
    case "passwords":
      popup(
        "passwords",
        "<h2>Mots de passe et saisie automatique</h2>" +
          setting("Proposer l’enregistrement", "passwords", {
            true: "Activé",
            false: "Désactivé",
          }) +
          setting("Remplir les coordonnées", "autofill", {
            true: "Activé",
            false: "Désactivé",
          }) +
          '<p class="muted">WebView2 propose les identifiants enregistrés sur ce PC. Si tu désactives l’enregistrement, les identifiants existants restent disponibles. ACE ne les synchronise pas. Les onglets privés n’enregistrent pas les nouveaux formulaires.</p>' +
          btn("clear-pass", "Effacer les mots de passe enregistrés", "stop"),
      );
      break;
    case "clear-pass":
      popup(
        "clear-pass",
        '<h2>Effacer les mots de passe de ce profil ?</h2><p>Cette opération ne peut pas être annulée.</p><button data-do="cancel">Annuler</button><button class="primary" data-do="confirm-pass">Effacer</button>',
      );
      break;
    case "confirm-pass":
      send("clear-passwords");
      break;
    case "import":
      popup(
        "import",
        "<h2>Importer les favoris</h2><p>Exporte les favoris au format HTML, puis sélectionne le fichier. Les doublons sont ignorés.</p>" +
          ["Chrome", "Edge", "Firefox"]
            .map(
              (name, i) =>
                "<details><summary>" +
                name +
                "</summary><p>" +
                [
                  "Ctrl+Maj+O → ⋮ → Exporter les favoris",
                  "Ctrl+Maj+O → … → Exporter les favoris",
                  "Ctrl+Maj+O → Importation et sauvegarde → Exporter des marque-pages au format HTML",
                ][i] +
                "</p></details>",
            )
            .join("") +
          '<p class="muted">Fichiers acceptés · HTML, Bookmarks JSON de Chromium et sauvegarde JSON Firefox.</p>' +
          btn("choose-import", "Choisir un fichier", "folder"),
      );
      break;
    case "choose-import":
      $("#import-file").click();
      break;
    case "account-create":
    case "account-link":
      accountForm(a === "account-create");
      break;
    case "sync-settings":
      syncMenu();
      break;
    case "sync-choose":
      syncNow(true);
      break;
    case "sync-now":
      lastSync = "";
      syncNow();
      syncMenu();
      break;
    case "sync-off":
      syncGeneration++;
      syncPending = false;
      send("sync-off", { generation: syncGeneration });
      break;
    default:
      return false;
  }
  return true;
}
function trimPreviews(current) {
  const limit = s.performanceMode === "fast" ? 16 : 4;
  const stale = s.tabs
    .filter((tab) => tab.thumbnail && tab !== current)
    .sort((a, b) => b.thumbnailAt - a.thumbnailAt)
    .slice(limit - (current ? 1 : 0));
  for (const tab of stale) delete tab.thumbnail;
}
function featureMessage(m) {
  const t = byId(m.id) || (m.event === "progress" && backgroundTabs.get(m.id));
  if (side?.preview && m.id === side.preview) {
    if (m.event === "location" && web(m.url)) {
      side.url = m.url;
      $("#sidecar .item span").textContent = new URL(m.url).hostname;
    }
    if (m.event === "close") closeSide();
    if (m.event === "key") shortcut(m.code, m.shift);
    if (m.event === "popup" && web(m.url)) add(active().private, m.url);
    if (m.event === "error") {
      closeSide();
      toast(m.message);
    }
    return true;
  }
  switch (m.event) {
    case "mica":
      document.body.classList.toggle("no-mica", !m.available);
      break;
    case "blocked":
      if (t) {
        t.blocked = (t.blocked || 0) + 1;
        if (m.host) {
          const hosts = (t.blockedHosts ??= new Map());
          if (hosts.size < 100 || hosts.has(m.host))
            hosts.set(m.host, (hosts.get(m.host) || 0) + 1);
        }
      }
      if (t && !t.private) {
        profileBlocked++;
        countBlock();
        if (m.host && (blockedTotals.size < 1000 || blockedTotals.has(m.host)))
          blockedTotals.set(m.host, (blockedTotals.get(m.host) || 0) + 1);
      }
      break;
    case "unsupported":
      toast(
        "Certaines protections nécessitent une version plus récente de WebView2.",
      );
      break;
    case "cleared":
      toast(m.ok ? "Mots de passe effacés." : "Effacement impossible.");
      break;
    case "peek":
      if (t === active()) peek(m.url);
      break;
    case "pdf":
      s.tabs.push({
        ...fresh(m.id, s.space, true),
        pdf: true,
        live: true,
        url: "ace://pdf",
        title: m.name,
        view: "web",
      });
      switchTo(m.id);
      cmd("focus");
      break;
    case "synced":
    case "sync-error":
      syncResult(m);
      break;
    case "sync-cancel":
      syncPending = syncAgain = false;
      syncMenu();
      break;
    case "sync-off":
      syncPending = false;
      syncFailed = syncAgain = false;
      s.syncedAt = 0;
      s.syncOn = false;
      s.syncAccount = "";
      s.syncBase = [];
      save();
      toast("Synchronisation désactivée");
      if (active().view === "settings") render(false);
      break;
    case "assistant":
      answer(m);
      break;
    case "memory":
      if (dialog === "boost") {
        const current = document.activeElement?.dataset,
          scroll = modal.scrollTop;
        modal.innerHTML = boostPanel(m.rows);
        if (current?.do)
          Array.from(modal.querySelectorAll("button"))
            .find(
              (el) =>
                el.dataset.do === current.do && el.dataset.val === current.val,
            )
            ?.focus({ preventScroll: true });
        modal.scrollTop = scroll;
      }
      break;
    case "suspended":
      if (t && t.live) {
        if (!m.ok || !t.asleep || !canSleep(t, true)) {
          if (m.ok) wakeTab(t);
          else {
            t.asleep = false;
            t.used = Date.now();
          }
        } else {
          if (m.discardable && safePage(t)) {
            t.suspendedAt = Date.now();
            t.suspendedUrl = t.url;
          }
          cmd("trim", t);
        }
        strip();
        if (dialog === "boost") {
          send("memory");
          if (!m.ok) toast("Cette page ne peut pas être mise en veille.");
        }
      }
      break;
    case "thumbnail":
      if (
        t?.live &&
        !t.asleep &&
        !t.private &&
        s.previews &&
        !savingEnergy() &&
        t.url === m.url
      ) {
        t.thumbnail = m.image;
        t.thumbnailAt = Date.now();
        trimPreviews(t);
      }
      break;
    case "audio":
      if (t) {
        t.playing = m.playing;
        if (t.playing && t.asleep) wakeTab(t);
        if (s.activityGroups) strip();
        orbitAppearance();
        if (t.playing) t.pausedByAce = false;
        island();
      }
      break;
    case "progress":
      if (t) {
        // Several transfers can share a WebView and complete in any order.
        const transfers = (t.transfers ??= new Map());
        if (m.percent == null) transfers.delete(m.transfer);
        else transfers.set(m.transfer, m);
        t.progress = transfers.values().next().value?.percent;
        if (s.activityGroups) strip();
        refreshDownloads();
        if (t.progress != null && t.asleep) {
          wakeTab(t);
          strip();
        }
        island();
      }
      break;
    default:
      return false;
  }
  return true;
}
function setupFeatures() {
  const picker = $("#import-file");
  picker.addEventListener("change", async () => {
    const file = picker.files[0];
    if (!file) return;
    picker.value = "";
    if (file.size > 12000000) {
      toast("Le fichier dépasse 12 Mo.");
      return;
    }
    try {
      const count = importBookmarks(
        await file.text(),
        file.name.toLowerCase().endsWith(".html") ||
          file.name.toLowerCase().endsWith(".htm")
          ? "html"
          : "json",
      );
      if (active().view === "bookmarks") render();
      else {
        toolbar();
        save();
      }
      toast(count + " favori(s) ajouté(s).");
      if (s.syncOn) syncNow();
    } catch {
      toast("Fichier de favoris illisible.");
    }
  });
  const preview = $("#tab-preview");
  document.addEventListener("pointerover", (e) => {
    const el = e.target.closest(".tab");
    if (!el || !s?.previews || savingEnergy() || dialog) return;
    const t = byId(el.dataset.id);
    if (!t || t.private || !t.thumbnail || t === active()) return;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      if (!el.isConnected || !el.matches(":hover") || !t.thumbnail) return;
      const r = el.getBoundingClientRect();
      preview.innerHTML =
        '<img src="' +
        esc(t.thumbnail) +
        '" alt=""><span>' +
        esc(t.title) +
        "</span>";
      preview.hidden = false;
      if (s.vertical_tabs) {
        preview.style.width = Math.min(300, Math.max(45, r.width)) + "px";
        preview.style.left = r.left + "px";
        preview.style.top =
          (r.bottom + preview.offsetHeight + 8 < innerHeight
            ? r.bottom + 4
            : Math.max(2, r.top - preview.offsetHeight - 4)) + "px";
      } else {
        preview.style.width = "210px";
        preview.style.top = r.bottom + 2 + "px";
        preview.style.left =
          Math.max(0, Math.min(innerWidth - 215, r.x)) + "px";
      }
    }, 320);
  });
  document.addEventListener("pointerout", (e) => {
    if (e.target.closest(".tab")) {
      clearTimeout(previewTimer);
      preview.hidden = true;
    }
  });
  document.addEventListener("pointerdown", () => {
    clearTimeout(previewTimer);
    preview.hidden = true;
  });
  setInterval(() => {
    if (dialog === "boost" && !document.hidden) send("memory");
  }, 2000);
  setInterval(() => {
    if (s?.syncOn && (!windowId || windowIds[0] === windowId)) syncNow();
  }, 120000);
}
