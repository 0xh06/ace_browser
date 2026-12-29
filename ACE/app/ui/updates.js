"use strict";

let updateNeedsConfirmation = false,
  updatesEnabled = false,
  webviewVersion = "Indisponible",
  executablePath = "",
  updateJournal = [],
  updateStatus = "idle",
  updateDetail = "",
  retryTimer,
  failedChecks = 0,
  nextVersion = "";

const updateLabels = {
  current: "ACE est à jour",
  ready: "Mise à jour prête",
  checkFailed: "Vérification impossible",
  downloadFailed: "Téléchargement ou vérification du fichier impossible",
  preparationFailed: "Préparation interrompue",
  waiting: "En attente de la fermeture des fenêtres",
  installFailed: "Échec de l’installation",
  reboot: "Redémarrage de Windows nécessaire",
  installed: "Installation réussie",
  relaunchFailed: "Installation réussie, relance manuelle nécessaire",
};
const msiHelp = {
  1602: "Installation annulée.",
  1603: "Consulte le journal Application de Windows, source MsiInstaller.",
  1618: "Attends la fin de l’autre installation avant de réessayer.",
  1619: "Télécharge à nouveau le fichier MSI depuis le site ACE.",
  1620: "Télécharge à nouveau le fichier MSI depuis le site ACE.",
  1625: "Contacte l’administrateur de ce PC.",
  1638: "Vérifie les versions d’ACE déjà installées sur ce PC.",
};

// Only these fields may leave the local journal via the clipboard.
function diagnostics() {
  const version = (v) =>
    typeof v === "string" && v.length <= 32 && /^\d+\.\d+\.\d+$/.test(v)
      ? v
      : "";
  const rows = (Array.isArray(updateJournal) ? updateJournal : [])
    .slice(0, 16)
    .filter(
      (r) =>
        r &&
        typeof r.outcome === "string" &&
        Object.hasOwn(updateLabels, r.outcome),
    )
    .map((r) => {
      const msi = Number.isInteger(r.msi) ? r.msi : null;
      const date =
        Number.isInteger(r.time) && r.time > 0 && r.time < 1e11
          ? new Date(r.time * 1000).toLocaleString("fr-FR")
          : "";
      const result =
        updateLabels[r.outcome] + (msi !== null ? " · MSI " + msi : "");
      const versions = [version(r.from), version(r.version)].filter(Boolean);
      return {
        version: version(r.version),
        result,
        date,
        detail: [...new Set(versions)].join(" → "),
        help: msiHelp[msi] || "",
        install: [
          "preparationFailed",
          "installFailed",
          "installed",
          "reboot",
          "relaunchFailed",
          "waiting",
        ].includes(r.outcome),
      };
    });
  const empty =
    updateJournal === null
      ? "Journal indisponible"
      : "Aucune vérification enregistrée";
  const mode = [
    "Installation Windows (MSI)",
    "Copie autonome (ACE.exe)",
    "Version de développement",
  ].includes(installMode)
    ? installMode
    : "Non déterminé";
  const published =
    version(nextVersion) ||
    rows.find((r) => r.version)?.version ||
    "Non vérifiée";
  const fields = [
    ["Version active", "{{VERSION}}"],
    ["Version publiée", published],
    ["Installation", mode],
    ["WebView2", webviewVersion],
  ];
  return { rows, empty, fields };
}
function aboutDiagnostics() {
  const { rows, empty, fields } = diagnostics();
  const install = rows.find((r) => r.install);
  const summary = (row, label) =>
    '<div class="update-result"><small>' +
    label +
    (row?.date ? " · " + row.date : "") +
    "</small><div>" +
    esc(row?.result || empty) +
    (row?.help ? " · " + esc(row.help) : "") +
    "</div></div>";
  return (
    '<div class="version-grid">' +
    fields
      .map(
        ([key, val]) =>
          "<div><small>" +
          key +
          "</small><strong>" +
          esc(val) +
          "</strong></div>",
      )
      .join("") +
    "</div>" +
    (executablePath
      ? '<div class="update-result"><small>Emplacement de cette copie</small><div class="install-path">' +
        esc(executablePath) +
        "</div></div>"
      : "") +
    summary(rows[0], "Dernier résultat") +
    (install && install !== rows[0]
      ? summary(install, "Dernière installation")
      : "") +
    '<div class="diagnostic-actions">' +
    btn("update-journal", "Ouvrir le journal", "history") +
    btn("update-copy", "Aperçu du diagnostic", "document") +
    "</div>"
  );
}
function showJournal() {
  const { rows, empty } = diagnostics();
  popup(
    "journal",
    "<h2>Journal des mises à jour</h2>" +
      '<p class="muted">Les 16 derniers événements de cette copie d’ACE sont conservés sur ce PC.</p>' +
      (rows
        .map(
          (r) =>
            '<div class="update-result"><small>' +
            esc([r.date, r.detail].filter(Boolean).join(" · ")) +
            "</small><div>" +
            esc(r.result) +
            "</div>" +
            (r.help ? "<small>" + esc(r.help) + "</small>" : "") +
            "</div>",
        )
        .join("") || "<p>" + empty + "</p>") +
      '<div class="diagnostic-actions">' +
      btn("update-copy", "Aperçu du diagnostic", "document") +
      btn("cancel", "Fermer", "stop") +
      "</div>",
  );
}
function previewDiagnostic() {
  const { rows, fields, empty } = diagnostics();
  const text = [
    "ACE",
    ...fields.map((pair) => pair.join(" · ")),
    ...(rows.length
      ? rows.map((r) =>
          [r.date, r.detail, r.result, r.help].filter(Boolean).join(" · "),
        )
      : [empty]),
  ].join("\n");
  popup(
    "journal",
    '<h2>Aperçu du diagnostic</h2><p class="muted">Seul ce texte sera copié. Aucun envoi automatique.</p>' +
      '<textarea id="diagnostic-preview" aria-label="Diagnostic" readonly></textarea>' +
      '<p role="status" id="diagnostic-status"></p><div class="diagnostic-actions">' +
      btn("update-copy-confirm", "Copier le diagnostic", "document") +
      btn("cancel", "Fermer", "stop") +
      "</div>",
  );
  $("#diagnostic-preview").value = text;
}
async function copyDiagnostic() {
  const area = $("#diagnostic-preview");
  if (!area) return;
  try {
    await navigator.clipboard.writeText(area.value);
    if (area.isConnected) dismiss();
    toast("Diagnostic copié");
  } catch {
    if (!area.isConnected) return;
    area.select();
    $("#diagnostic-status").textContent =
      "Appuie sur Ctrl+C pour copier le texte sélectionné.";
  }
}

function updateOptions() {
  if (profiles.key)
    return "<p>Ferme les profils supplémentaires et vérifie les mises à jour dans le profil principal.</p>";
  if (!updatesEnabled)
    return '<p class="muted">Mises à jour disponibles dans la version distribuée sous le nom ACE.exe.</p>';
  return (
    setting("Mises à jour automatiques", "auto_updates", {
      true: "Activées",
      false: "Désactivées",
    }) +
    '<p class="muted">ACE recherche une nouvelle version au démarrage puis toutes les six heures. Il la télécharge et vérifie sa signature avant de l’installer à la fermeture.</p>'
  );
}
let updatePercent = 0,
  updateRetry = false;
function updatePanel() {
  const text = {
    idle: "Vérifie si une nouvelle version est disponible.",
    checking: "Recherche de mises à jour…",
    downloading:
      (updateRetry ? "Nouvel essai · " : "Téléchargement · ") +
      "ACE " +
      nextVersion +
      " · " +
      updatePercent +
      " %",
    current:
      nextVersion && nextVersion !== "{{VERSION}}"
        ? "Cette copie est plus récente que la version publiée (" +
          nextVersion +
          ")."
        : "ACE est à jour.",
    error:
      "Mise à jour impossible. " +
      (updateDetail || "Réessaie ou télécharge ACE depuis le site.") +
      (retryTimer ? " ACE réessaiera automatiquement." : ""),
    ready:
      "ACE " +
      nextVersion +
      " est prêt. " +
      (updateNeedsConfirmation
        ? "Deux installations ont échoué. Vérifie le journal puis relance la mise à jour manuellement."
        : s.auto_updates
          ? "Installation à la fermeture de la dernière fenêtre."
          : "Redémarre pour installer la mise à jour."),
  };
  const action =
    updateStatus === "ready"
      ? btn("update-restart", "Redémarrer et mettre à jour", "reload")
      : ["checking", "downloading"].includes(updateStatus)
        ? ""
        : btn("update-check", "Vérifier les mises à jour", "reload");
  return (
    '<p role="status">' +
    esc(text[updateStatus]) +
    "</p>" +
    (updateStatus === "downloading"
      ? '<progress aria-label="Téléchargement de la mise à jour" max="100" value="' +
        updatePercent +
        '"></progress>'
      : "") +
    action +
    btn("update-site", "Téléchargement manuel", "download")
  );
}
function updateNotice() {
  const banner = $("#update-banner");
  banner.hidden = updateStatus !== "ready";
  banner.innerHTML = banner.hidden
    ? ""
    : "<span>ACE " +
      esc(nextVersion) +
      " est prêt." +
      (updateNeedsConfirmation
        ? " Installation en attente de confirmation."
        : s.auto_updates
          ? " Installation à la fermeture de la dernière fenêtre."
          : "") +
      '</span><button class="primary" data-do="update-restart">Redémarrer</button>';
  if ($("#update-panel")) $("#update-panel").innerHTML = updatePanel();
  if ($("#update-diagnostics"))
    $("#update-diagnostics").innerHTML = aboutDiagnostics();
  layout();
}
function autoCheck(explicit = false) {
  if (
    (explicit === true || !windowId || windowIds[0] === windowId) &&
    s?.auto_updates &&
    updatesEnabled &&
    !["ready", "downloading", "checking"].includes(updateStatus)
  )
    send("update-check");
}
function scheduleUpdateRetry() {
  clearTimeout(retryTimer);
  retryTimer = undefined;
  if (updateStatus === "error" && updatesEnabled && s.auto_updates) {
    const minutes = [1, 5, 30][Math.min(failedChecks++, 2)];
    retryTimer = setTimeout(autoCheck, minutes * 60 * 1000);
  } else if (["ready", "current", "idle"].includes(updateStatus)) {
    failedChecks = 0;
  }
}
window.addEventListener("online", () => {
  if (updateStatus === "error") autoCheck();
});

function startUpdateChecks() {
  if (!updatesEnabled) return;
  // Only the first window initiates a check. Timers transfer to the next open window.
  if (windowId <= 1) autoCheck();
  setInterval(autoCheck, 6 * 60 * 60 * 1000);
}

function updateAction(action, t) {
  switch (action) {
    case "update-journal":
      showJournal();
      break;
    case "update-copy":
      previewDiagnostic();
      break;
    case "update-check":
      if (updatesEnabled) send("update-check", { manual: true });
      break;
    case "update-site":
      add(t.private, "https://ace-browser-rho.vercel.app/download/");
      break;
    case "update-restart":
      if (updateStatus === "ready")
        popup(
          "restart",
          '<h2>Redémarrer ACE ?</h2><p>Enregistre ton travail dans toutes les fenêtres. ACE fermera les fenêtres de ce profil, y compris les onglets privés. Les téléchargements en cours peuvent être interrompus.</p><button data-do="cancel">Plus tard</button> <button class="primary" data-do="update-confirm">Redémarrer et installer</button>',
        );
      break;
    case "update-confirm":
      if (updateStatus === "ready") {
        save();
        send("update-restart");
      }
      break;
    default:
      return false;
  }
  return true;
}

function updateMessage(m) {
  if (Object.hasOwn(m, "journal")) updateJournal = m.journal;
  updatePercent = Math.max(
    0,
    Math.min(100, Math.round(Number(m.percent) || 0)),
  );
  updateRetry = m.retry === true;
  if (
    updateStatus === "downloading" &&
    m.status === updateStatus &&
    m.version === nextVersion
  ) {
    const panel = $("#update-panel");
    if (panel) panel.innerHTML = updatePanel();
    return;
  }
  updateNeedsConfirmation = m.manualOnly === true;
  updateStatus = m.status;
  updateDetail = m.detail || "";
  nextVersion = m.version || "";
  scheduleUpdateRetry();
  updateNotice();
}
