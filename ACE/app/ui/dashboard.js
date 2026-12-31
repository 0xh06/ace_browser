"use strict";
function sendPolicy() {
  send("policy", {
    organize: s.oneSort,
    passwords: s.passwords,
    autofill: s.autofill,
    block: s.block_ads,
    exceptions: s.filterExceptions,
  });
}
function privacyDetail(t) {
  const site = !t.private && web(t.url) ? new URL(t.url).origin : "";
  const excluded = s.filterExceptions.includes(site);
  const hosts = Array.from(t.blockedHosts || [])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  return (
    (hosts.length
      ? '<ul class="blocked-hosts">' +
        hosts
          .map(
            ([host, count]) =>
              "<li>" + esc(host) + " <b>" + count + "</b></li>",
          )
          .join("") +
        "</ul>"
      : "") +
    (site && s.block_ads
      ? btn(
          "filter-site",
          (excluded ? "Réactiver" : "Suspendre") +
            " le filtre sur " +
            new URL(site).hostname,
          "private",
        )
      : "") +
    (s.filterExceptions.length && !t.private
      ? btn(
          "filter-reset",
          "Supprimer toutes les exceptions (" + s.filterExceptions.length + ")",
          "reload",
        )
      : "") +
    (t.private
      ? '<p class="muted">Les exceptions des sites standards ne s’appliquent pas en privé.</p>'
      : "")
  );
}
function sizeLabel(n) {
  if (n < 1024) return n + " o";
  return n < 1048576
    ? Math.round(n / 1024) + " Ko"
    : (n / 1048576).toFixed(1).replace(".", ",") + " Mo";
}
function transferRow(t, d) {
  const key = t.id + "/" + d.transfer + "/",
    known = d.total > 0,
    rate = d.speed || 0;
  const left =
    known && rate ? Math.max(1, Math.ceil((d.total - d.received) / rate)) : 0;
  const eta = left >= 60 ? Math.ceil(left / 60) + " min" : left + " s";
  const detail = [
    sizeLabel(d.received || 0) + (known ? " sur " + sizeLabel(d.total) : ""),
    d.paused ? "En pause" : rate ? sizeLabel(rate) + "/s" : "Calcul du débit…",
    !d.paused && left ? eta + " restantes" : "",
  ].filter(Boolean);
  return (
    '<div class="row transfer">' +
    icon("download") +
    '<div><strong class="ellipsis">' +
    esc(d.name || t.title) +
    '</strong><progress aria-label="Avancement" max="100" ' +
    (known ? 'value="' + Number(d.percent) + '"' : "") +
    "></progress><small>" +
    detail.join(" · ") +
    "</small></div>" +
    btn(
      "transfer",
      d.paused ? "Reprendre" : "Pause",
      "",
      "",
      key + (d.paused ? "resume" : "pause"),
    ) +
    btn("transfer", "Annuler", "", "", key + "cancel") +
    "</div>"
  );
}
function downloadRows(t) {
  const tabs = [...s.tabs, ...backgroundTabs.values()].filter(
    (tab) => tab.private === t.private,
  );
  const current = tabs.flatMap((tab) =>
    Array.from(tab.transfers?.values() || [], (d) => transferRow(tab, d)),
  );
  const finished = downloads.filter((d) => d.private === t.private);
  const source = tabs.find((tab) => tab.live && tab.url);
  return (
    (current.length ? "<h2>En cours</h2>" + current.join("") : "") +
    (finished.length
      ? "<h2>Cette session</h2>" +
        finished
          .map(
            (d) =>
              '<div class="row">' +
              icon("download") +
              '<span class="ellipsis">' +
              esc(d.name) +
              "</span><small>" +
              (d.ok ? "Terminé" : "Interrompu") +
              "</small></div>",
          )
          .join("")
      : current.length
        ? ""
        : '<p class="muted">Aucun fichier téléchargé pendant cette session.</p>') +
    (source && !chromiumEdition
      ? btn(
          "native-files",
          "Afficher les téléchargements WebView2",
          "folder",
          "",
          source.id,
        )
      : "")
  );
}
function downloadPage(t) {
  return '<div id="transfers">' + downloadRows(t) + "</div>";
}
function refreshDownloads() {
  const list = $("#transfers");
  if (!list) return;
  const focus = list.contains(document.activeElement)
    ? document.activeElement.dataset.val
    : null;
  list.innerHTML = downloadRows(active());
  if (focus)
    Array.from(list.querySelectorAll("button"))
      .find((b) => b.dataset.val === focus)
      ?.focus({ preventScroll: true });
}

const toolChoices = {
  forward: "Suivant",
  home: "Accueil",
  split: "Vue partagée",
  tools: "Outils ACE",
  extensions: "Extensions",
  downloads: "Téléchargements",
  protection: "Protection",
  "find-tabs": "Onglets ouverts",
};
function spaceColor() {
  if (s.matchWall) {
    if (s.wallpaper === "custom" && /^#[0-9a-f]{6}$/i.test(s.wallColor))
      return s.wallColor;
    return (
      {
        alpine: pref.matches ? "#38789f" : "#f58d7b",
        waves: "#4abac4",
        aurora: "#9986ec",
      }[s.wallpaper] || colors[0]
    );
  }
  const color = s.customColors[s.space];
  return /^#[0-9a-f]{6}$/i.test(color) ? color : colors[s.accent] || colors[0];
}
function applyTools() {
  for (const key of Object.keys(toolChoices)) {
    const button = $('#toolbar > [data-do="' + key + '"]');
    button.hidden = s.hiddenTools.includes(key);
  }
  document.documentElement.dataset.motion = s.motion;
}
function customizeTools() {
  popup(
    "customize-tools",
    '<h2>Barre d’outils</h2><p class="muted">Choisis les boutons visibles. Dans une fenêtre étroite, le menu ACE garde les commandes accessibles.</p>' +
      Object.entries(toolChoices)
        .map(
          ([key, name]) =>
            '<label class="row tool-choice"><span>' +
            name +
            '</span><input type="checkbox" data-tool="' +
            key +
            '" ' +
            (s.hiddenTools.includes(key) ? "" : "checked") +
            "></label>",
        )
        .join("") +
      '<div class="tool-footer"><button data-do="reset-tools">Réinitialiser</button><button class="primary" data-do="cancel">Terminé</button></div>',
  );
}
document.addEventListener("change", (e) => {
  const { tool } = e.target.dataset;
  if (tool && Object.hasOwn(toolChoices, tool)) {
    s.hiddenTools = s.hiddenTools.filter((x) => x !== tool);
    if (!e.target.checked) s.hiddenTools.push(tool);
    applyTools();
    save();
  }
  if (e.target.id === "space-color") {
    s.matchWall = false;
    s.customColors = { ...s.customColors, [s.space]: e.target.value };
    render();
  }
});
