"use strict";

let updatesEnabled = false,
  updateStatus = "idle",
  updateDetail = "",
  retryTimer,
  failedChecks = 0,
  nextVersion = "";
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
function updatePanel() {
  const text = {
    idle: "Vérifie si une nouvelle version est disponible.",
    checking: "Recherche de mises à jour…",
    downloading:
      "Téléchargement et vérification de la version " + nextVersion + "…",
    current: "ACE est à jour.",
    error:
      "Mise à jour impossible. " +
      (updateDetail || "Réessaie ou télécharge ACE depuis le site.") +
      (retryTimer ? " ACE réessaiera automatiquement." : ""),
    ready:
      "ACE " +
      nextVersion +
      " est prêt. " +
      (s.auto_updates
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
      (s.auto_updates
        ? " Installation à la fermeture de la dernière fenêtre."
        : "") +
      '</span><button class="primary" data-do="update-restart">Redémarrer</button>';
  if ($("#update-panel")) $("#update-panel").innerHTML = updatePanel();
  layout();
}
function autoCheck() {
  if (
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
  autoCheck();
  setInterval(autoCheck, 6 * 60 * 60 * 1000);
}

function updateAction(action, t) {
  switch (action) {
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
          '<h2>Redémarrer ACE ?</h2><p>Enregistre ton travail. Les onglets privés seront fermés et les téléchargements en cours peuvent être interrompus.</p><button data-do="cancel">Plus tard</button> <button class="primary" data-do="update-confirm">Redémarrer et installer</button>',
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
  updateStatus = m.status;
  updateDetail = m.detail || "";
  nextVersion = m.version || "";
  scheduleUpdateRetry();
  updateNotice();
}
