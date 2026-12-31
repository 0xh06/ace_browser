"use strict";
let profiles = { key: "", items: [] },
  extensionsActive = false,
  duplicateReview = [],
  profileBlocked = 0,
  extensionRows = [];
function profileName() {
  return (
    profiles.items.find((p) => p.key === profiles.key)?.name || "Principal"
  );
}
function hasOtherProfiles() {
  return profiles.items.some((p) => p.key !== profiles.key);
}
function profileMenu() {
  if (!hasOtherProfiles()) return;
  popup(
    "profiles",
    '<h2>Profils existants</h2><p class="muted">Chaque profil conserve ses comptes, ses favoris et son historique.</p>' +
      profiles.items
        .map((p) =>
          p.key === profiles.key
            ? '<div class="profile-now">' +
              icon("space") +
              esc(p.name) +
              "<small>Actif</small></div>"
            : btn("launch-profile", p.name, "space", "Ouvrir", p.key),
        )
        .join(""),
  );
}
function duplicates() {
  const t = active();
  const rows = local().filter(
    (x) => web(x.url) && !x.pdf && x.private === t.private,
  );
  const protect = (x) =>
    x === t ||
    paneVisible(x.id) ||
    x.pin ||
    x.playing ||
    x.pausedByAce ||
    x.progress != null ||
    x.loading;
  const keep = new Set(rows.filter(protect).map((x) => x.url));
  const close = [];
  for (const x of rows) {
    if (protect(x)) continue;
    if (keep.has(x.url)) close.push(x);
    else keep.add(x.url);
  }
  return close;
}
function reviewDuplicates() {
  const list = duplicates();
  duplicateReview = list.map((x) => ({ id: x.id, url: x.url }));
  popup(
    "duplicates",
    "<h2>Onglets en double</h2>" +
      (list.length
        ? "<p>Les onglets suivants seront fermés dans cet espace. Vérifie les formulaires en cours avant de continuer.</p>" +
          list
            .map(
              (t) =>
                '<p class="dupe-title">' +
                esc(t.title) +
                "<small>" +
                esc(t.url) +
                "</small></p>",
            )
            .join("") +
          '<div class="row"><button data-do="cancel">Annuler</button><button class="primary" data-do="close-duplicates">Fermer ' +
          list.length +
          " doublon" +
          (list.length > 1 ? "s" : "") +
          "</button></div>"
        : "<p>Aucun doublon à fermer dans cet espace.</p>") +
      '<p class="muted">Les onglets visibles, épinglés ou en activité restent ouverts. Les onglets privés sont traités séparément.</p>',
  );
}
function closeDuplicates() {
  const rows = duplicates().filter((t) =>
    duplicateReview.some((x) => x.id === t.id && x.url === t.url),
  );
  duplicateReview = [];
  for (const t of rows) {
    send("drop", { id: t.id });
    closeTab(s, t.id, closed, ++seq);
    downloads = downloads.filter((d) => !d.private || d.id !== t.id);
  }
  render();
  toast(rows.length + " onglet(s) fermé(s)");
}
function extensionMenu() {
  popup(
    "extensions",
    "<h2>Extensions</h2>" +
      btn("desk-library", "Bibliothèque ACE", "extension") +
      setting("Extensions WebView2", "extensions", {
        true: "Activées",
        false: "Désactivées",
      }) +
      (extensionsActive !== !!s.extensions
        ? "<p>Ferme et rouvre ce profil pour appliquer le changement.</p>"
        : "") +
      '<p class="muted">Utilise uniquement des extensions de confiance. Une extension peut lire ou modifier les pages que tu visites. ACE accepte les dossiers Manifest V3 compatibles avec WebView2.</p>' +
      (extensionsActive && s.extensions
        ? extensionRows
            .map((x) =>
              btn(
                "confirm-remove",
                x.name + (x.enabled ? "" : " · inactive"),
                "stop",
                "Retirer",
                x.id,
              ),
            )
            .join("") +
          btn("confirm-extension", "Ajouter depuis un dossier", "folder")
        : ""),
  );
}
function permissionsMenu() {
  const t = active();
  if (!t.url?.startsWith("https://") || t.private) {
    toast("Ouvre un site HTTPS dans un onglet standard.");
    return;
  }
  const origin = new URL(t.url).origin;
  popup(
    "permissions",
    '<h2>Permissions du site</h2><p class="dupe-title">' +
      esc(origin) +
      "</p>" +
      Object.entries({
        camera: "Caméra",
        microphone: "Microphone",
        location: "Position",
        notifications: "Notifications",
      })
        .map(
          ([k, label]) =>
            '<div class="row"><span>' +
            label +
            '</span><button data-do="desk-once" data-val="' +
            k +
            '">Une fois</button><button data-do="deny-permission" data-val="' +
            k +
            '">Bloquer</button><button data-do="reset-permission" data-val="' +
            k +
            '">Réinitialiser</button></div>',
        )
        .join("") +
      '<p class="muted">Réinitialiser laisse le site demander à nouveau ton accord. Recharge la page pour appliquer le changement.</p>',
  );
  modal.dataset.origin = origin;
}
function welcome() {
  popup(
    "welcome",
    '<div class="welcome-art">' +
      wordmark() +
      "</div><h2>Bienvenue dans ACE</h2><p>Choisis ton moteur de recherche et ton thème. Tu pourras les modifier à tout moment.</p>" +
      setting("Langue", "language", {
        fr: "Français",
        en: "English",
        ar: "العربية",
      }) +
      setting("Disposition", "vertical_tabs", {
        false: "Onglets en haut",
        true: "Onglets sur le côté",
      }) +
      setting("Recherche", "search_engine", {
        origin: "ACE Search · local",
        brave: "Brave Search",
        startpage: "Startpage",
        google: "Google",
        bing: "Bing",
        duckduckgo: "DuckDuckGo",
      }) +
      setting("Apparence", "theme", {
        automatic: "Système",
        light: "Clair",
        dark: "Sombre",
      }) +
      '<div class="row"><button data-do="import">Importer mes favoris</button><button class="primary" data-do="welcome-end">Commencer</button></div>',
  );
  save();
}
function workspaceAction(a, v) {
  switch (a) {
    case "welcome":
      welcome();
      break;
    case "welcome-end":
      $("#search input")?.focus();
      break;
    case "profiles":
      profileMenu();
      break;
    case "launch-profile":
      save();
      send("launch-profile", { key: v });
      break;
    case "duplicates":
      reviewDuplicates();
      break;
    case "close-duplicates":
      closeDuplicates();
      break;
    case "extensions":
      extensionMenu();
      if (extensionsActive) send("extensions");
      break;
    case "confirm-extension":
      popup(
        "confirm",
        '<h2>Ajouter une extension locale ?</h2><p>Vérifie la source et les permissions du dossier avant de le sélectionner. L’extension pourra accéder aux sites de ce profil. Conserve son dossier sur le PC.</p><button data-do="cancel">Annuler</button><button class="primary" data-do="add-extension">Choisir le dossier</button>',
      );
      break;
    case "add-extension":
      send("add-extension");
      break;
    case "confirm-remove":
      popup(
        "confirm",
        '<h2>Retirer cette extension ?</h2><button data-do="cancel">Annuler</button><button class="primary" data-do="remove-extension" data-val="' +
          esc(v) +
          '">Retirer</button>',
      );
      break;
    case "remove-extension":
      send("remove-extension", { extension: v });
      break;
    case "permissions":
      permissionsMenu();
      break;
    case "deny-permission":
    case "reset-permission":
      cmd("permission", active(), {
        origin: modal.dataset.origin,
        kind: v,
        deny: a === "deny-permission",
      });
      break;
    case "devtools":
      if (web(active().url)) cmd("devtools");
      else toast("Ouvre d’abord une page web.");
      break;
    case "picture":
      if (web(active().url)) cmd("picture");
      else toast("Ouvre une vidéo sur une page web.");
      break;
    case "ask-page":
      popup(
        "ask",
        '<h2>Question sur cette page</h2><form id="ask-page"><input class="field" maxlength="500" placeholder="Que souhaites-tu savoir ?" required><button class="primary">Demander à ACE AI</button></form><p class="muted">La réponse s’appuie sur le texte extrait de cette page. Ollama est requis.</p>',
      );
      break;
    default:
      return false;
  }
  return true;
}
function workspaceMessage(m) {
  switch (m.event) {
    case "permission":
      toast(
        m.ok
          ? "Permission modifiée. Recharge la page."
          : "Permission indisponible.",
      );
      break;
    case "extensions":
      extensionRows = m.items;
      if (dialog === "extensions") extensionMenu();
      break;
    case "extension-result":
      if (m.ok) {
        extensionMenu();
        send("extensions");
      } else toast("Extension incompatible ou refusée par WebView2.");
      break;
    case "picture":
      if (!m.ok) toast("Vidéo indisponible. Essaie Alt+V pendant la lecture.");
      break;
    default:
      return false;
  }
  return true;
}

let personalWall = "",
  pendingWall = "",
  pendingColor = "";
document.addEventListener("click", (e) => {
  if (e.target.id === "pick-wall") document.querySelector("#wall-file").click();
});
document.querySelector("#wall-file").addEventListener("change", async (e) => {
  const input = e.target,
    file = input.files[0],
    form = document.querySelector(".custom form");
  input.value = "";
  if (!file || !form) return;
  if (
    file.size > 12 * 1024 * 1024 ||
    !["image/png", "image/webp", "image/jpeg"].includes(file.type)
  ) {
    toast("Choisis un fichier PNG, JPEG ou WebP de 12 Mo maximum.");
    return;
  }
  try {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, 1920 / image.width, 1440 / image.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(scale * image.width));
    canvas.height = Math.max(1, Math.round(scale * image.height));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    const sample = document.createElement("canvas");
    sample.width = sample.height = 20;
    const ctx = sample.getContext("2d");
    ctx.drawImage(image, 0, 0, 20, 20);
    const pixels = ctx.getImageData(0, 0, 20, 20).data;
    let rgb = [0, 0, 0],
      weight = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const pixel = Array.from(pixels.slice(i, i + 3)),
        score = 1 + Math.max(...pixel) - Math.min(...pixel);
      rgb = rgb.map((v, k) => v + pixel[k] * score);
      weight += score;
    }
    pendingColor =
      "#" +
      rgb
        .map((v) =>
          Math.round(55 + (v / weight) * 0.75)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("");
    image.close();
    if (!form.isConnected) return;
    const jpg = canvas.toDataURL("image/jpeg", 0.85);
    if (jpg.length > 4000000) throw Error();
    pendingWall = jpg;
    const field = form.elements.background;
    if (!field.querySelector('[value="custom"]'))
      field.add(new Option("Mon image", "custom"));
    field.value = "custom";
    form.querySelector("#pick-wall").textContent = "Image prête à enregistrer";
  } catch {
    toast("Impossible de lire cette image.");
  }
});
function aceMenu() {
  const t = active();
  const item = (action, label, symbol, key = "") =>
    '<button class="item" data-do="' +
    action +
    '">' +
    icon(symbol) +
    "<span>" +
    label +
    "</span>" +
    (key ? "<kbd>" + key + "</kbd>" : icon("chevron")) +
    "</button>";
  const quick = (action, label, symbol) =>
    '<button data-do="' +
    action +
    '">' +
    icon(symbol) +
    "<span>" +
    label +
    "</span></button>";
  popup(
    "menu",
    '<div class="menu-quick">' +
      quick("new", "Nouvel onglet", "top") +
      quick("new-window", "Nouvelle fenêtre", "window") +
      quick(
        t.private ? "normal" : "private",
        t.private ? "Onglet standard" : "Navigation privée",
        "private",
      ) +
      "</div>" +
      '<h2>Votre ACE</h2><section class="menu-group">' +
      item("passwords", "Mots de passe et saisie automatique", "key") +
      item("find-tabs", "Rechercher dans les onglets", "window", "Ctrl+Maj+A") +
      item("history", "Historique", "history", "Ctrl+H") +
      item("downloads", "Téléchargements", "download", "Ctrl+J") +
      item("bookmarks", "Favoris", "star", "Ctrl+Maj+B") +
      item("desk-board", "ACE Canvas", "space") +
      item("desk-mini", "ACE Mini", "window", "Ctrl+Maj+M") +
      item("sessions", "Sessions enregistrées", "folder") +
      item("tab-groups", "Groupes d’onglets", "space") +
      (hasOtherProfiles()
        ? item("profiles", "Profils existants", "space")
        : "") +
      item("extensions", "Extensions", "extension") +
      item("clear", "Effacer l’historique de navigation", "trash") +
      "</section>" +
      '<h2>Outils et actions</h2><section class="menu-group"><div class="menu-zoom">' +
      icon("search") +
      '<span>Zoom</span><button data-do="minus" title="Réduire">' +
      icon("minus") +
      '</button><button id="menu-zoom" title="Réinitialiser le zoom" data-do="reset">' +
      Math.round(t.zoom * 100) +
      ' %</button><button data-do="more" title="Agrandir">' +
      icon("plus") +
      '</button><button data-do="full" title="Plein écran · F11">' +
      icon("full") +
      "</button></div>" +
      (t.url ? item("print", "Imprimer", "printer", "Ctrl+P") : "") +
      (web(t.url)
        ? item("reader", "Mode lecture", "document") +
          item("capture-page", "Capturer la page", "edit")
        : "") +
      item("assistant", "Demander à ACE AI", "spark") +
      item(
        "split",
        secondary ? "Quitter la vue partagée" : "Vue partagée",
        "split",
      ) +
      (movable(t)
        ? item("move-window", "Déplacer vers une autre fenêtre", "window")
        : "") +
      (web(t.url)
        ? '<button class="item" data-do="analyze" data-val="translate">' +
          icon("globe") +
          "<span>Traduire la sélection</span></button>"
        : "") +
      item(
        "tab-position",
        s.vertical_tabs
          ? "Placer les onglets en haut"
          : "Placer les onglets sur le côté",
        s.vertical_tabs ? "top" : "panel",
      ) +
      item("aurora", "Aurora · modules et écrans", "panel") +
      item("customize-tools", "Personnaliser la barre d’outils", "panel") +
      item("palette", "Rechercher une commande", "command", "Ctrl+K") +
      item("tools", "Plus d’outils", "settings", "Ctrl+E") +
      "</section>" +
      '<div class="menu-bottom">' +
      quick(
        "quit-all",
        windowIds.length > 1 ? "Tout quitter" : "Quitter",
        "exit",
      ) +
      quick("settings", "Paramètres", "settings") +
      quick("menu-help", "Aide", "help") +
      "</div>",
  );
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-label", "Menu ACE");
  modal.setAttribute("aria-modal", "true");
  $('[data-do="menu"]').setAttribute("aria-expanded", "true");
  positionMenu();
  modal.scrollTop = 0;
}
function positionMenu() {
  overlay.style.setProperty(
    "--menu-top",
    Math.max(6, $("#toolbar").getBoundingClientRect().bottom + 4) + "px",
  );
}
