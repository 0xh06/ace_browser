function shortcutTiles(t) {
  return quickSites(s, t.private)
    .map(([name, url]) => {
      const origin = new URL(url).origin;
      const image = t.private ? null : s.siteIcons[origin];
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
        (image
          ? '<img src="' + esc(image) + '" alt="">'
          : esc(Array.from(name)[0].toLocaleUpperCase())) +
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
    t.icon?.startsWith("data:image/png;base64,") &&
    t.icon.length < 88000 &&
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
    pendingWall = "";
    send("wallpaper", { image: personalWall });
  }
  s.autoShortcuts = form.elements.automatic.checked;
  pruneIcons(s);
  return true;
}
