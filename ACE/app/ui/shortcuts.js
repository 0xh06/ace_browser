// Read just the PNG header. The cache can contain 16 px icons from older ACE versions.
function iconSize(data) {
  if (
    typeof data !== "string" ||
    data.length >= 88000 ||
    !data.startsWith("data:image/png;base64,iVBORw0KGgo")
  )
    return 0;
  try {
    const header = atob(data.slice(22, 54));
    const view = new DataView(
      Uint8Array.from(header, (c) => c.charCodeAt(0)).buffer,
    );
    const w = view.getUint32(16),
      h = view.getUint32(20);
    return view.getUint32(12) === 0x49484452 && Math.max(w, h) <= 1024
      ? Math.min(w, h)
      : 0;
  } catch {
    return 0;
  }
}

function siteImage(data, fallback) {
  const size = iconSize(data);
  if (size < 12) return fallback;
  return (
    '<img class="site-icon" style="--source-size:' +
    size +
    'px" alt="" src="' +
    esc(data) +
    '">' +
    "<span hidden>" +
    fallback +
    "</span>"
  );
}

document.addEventListener(
  "error",
  (e) => {
    if (!e.target.classList?.contains("site-icon")) return;
    const badge = e.target.closest(".badge");
    if (badge) badge.classList.replace("has-icon", "initial");
    const fallback = e.target.nextElementSibling;
    if (fallback) e.target.replaceWith(...fallback.childNodes);
    fallback?.remove();
  },
  true,
);

let iconRatio = 1;
function iconScale() {
  iconRatio = Math.max(1, window.devicePixelRatio || 1);
  document.documentElement.style.setProperty("--icon-scale", iconRatio);
}
iconScale();
window.addEventListener("resize", () => {
  const previous = iconRatio;
  iconScale();
  const tiles = $(".shortcuts");
  if (previous !== iconRatio && tiles && s)
    tiles.innerHTML = shortcutTiles(active());
});

function bestIcon(t) {
  const saved = !t.private && web(t.url) && s.siteIcons[new URL(t.url).origin];
  return iconSize(saved) > iconSize(t.icon) ? saved : t.icon;
}

function requestSiteIcon(t) {
  if (t.private || !web(t.url) || iconSize(bestIcon(t)) >= 96) return;
  const origin = new URL(t.url).origin;
  if (quickSites(s).some(([, url]) => new URL(url).origin === origin))
    cmd("site-icon", t, { url: t.url });
}

function shortcutTiles(t) {
  return quickSites(s, t.private)
    .map(([name, url]) => {
      const origin = new URL(url).origin;
      const stored = t.private ? null : s.siteIcons[origin];
      const image = iconSize(stored) >= 16 * iconRatio ? stored : null;
      const hue = Array.from(origin).reduce(
        (n, c) => (n * 31 + c.charCodeAt(0)) % 360,
        0,
      );
      return (
        '<button data-do="quick" data-val="' +
        esc(url) +
        '" title="' +
        esc(name + " · " + url) +
        '" class="shortcut">' +
        '<div class="badge ' +
        (image ? "has-icon" : "initial") +
        '" style="--hue:' +
        hue +
        '">' +
        siteImage(image, esc(Array.from(name)[0].toLocaleUpperCase())) +
        "</div><span>" +
        esc(name) +
        "</span></button>"
      );
    })
    .join("");
}

function refreshSites(t) {
  if (t.private || !web(t.url)) return;
  pruneIcons(s);
  const origin = new URL(t.url).origin;
  if (
    iconSize(t.icon) >= 12 &&
    iconSize(t.icon) >= iconSize(s.siteIcons[origin]) &&
    quickSites(s).some(([, url]) => new URL(url).origin === origin)
  ) {
    s.siteIcons[origin] = t.icon;
  }
  const tiles = $(".shortcuts");
  if (tiles && !active().private) tiles.innerHTML = shortcutTiles(active());
}

function customShortcuts() {
  pendingWall = "";
  const rows = Array.from({ length: 6 }, (_, i) => {
    const [label, url] = s.shortcuts[i] || ["", ""];
    return (
      '<div class="row pin-row"><input class="field" maxlength="32" aria-label="Nom ' +
      (i + 1) +
      '" placeholder="Nom" value="' +
      esc(label) +
      '"><input class="field" type="url" aria-label="Adresse ' +
      (i + 1) +
      '" placeholder="https://..." value="' +
      esc(url) +
      '"></div>'
    );
  });
  return (
    '<h2>Personnaliser l’accueil</h2><form><label>Fond d’écran <select name="background">' +
    Object.entries({
      alpine: "Alpes",
      waves: "Ondes",
      aurora: "Aurore",
      plain: "Uni",
      ...(personalWall ? { custom: "Mon image" } : {}),
    })
      .map(
        ([value, label]) =>
          '<option value="' +
          value +
          '"' +
          (s.wallpaper === value ? " selected" : "") +
          ">" +
          label +
          "</option>",
      )
      .join("") +
    '</select></label><button type="button" id="pick-wall">Importer une image</button><label class="auto-sites"><input type="checkbox" name="automatic" ' +
    (s.autoShortcuts ? "checked" : "") +
    "> Afficher les sites les plus visités</label>" +
    '<p class="muted">Les sites épinglés restent en premier. Laisse les lignes vides pour un accueil automatique. Les visites privées sont exclues.</p>' +
    rows.join("") +
    '<div class="row"><button type="button" data-do="cancel">Annuler</button><button class="primary">Enregistrer</button></div></form>'
  );
}

function saveShortcuts(form) {
  const pins = [];
  for (const row of form.querySelectorAll(".pin-row")) {
    const [name, link] = row.querySelectorAll("input");
    const url = link.value.trim(),
      label = name.value.trim();
    if (!url && !label) continue;
    if (!web(url)) {
      link.focus();
      toast("Indique une adresse qui commence par https:// ou http://.");
      return false;
    }
    pins.push([label || new URL(url).hostname, url]);
  }
  s.shortcuts = pins;
  s.wallpaper = form.elements.background.value;
  if (s.wallpaper === "custom" && pendingWall) {
    personalWall = pendingWall;
    s.wallColor = pendingColor;
    pendingWall = "";
    send("wallpaper", { image: personalWall });
  }
  s.autoShortcuts = form.elements.automatic.checked;
  pruneIcons(s);
  return true;
}
