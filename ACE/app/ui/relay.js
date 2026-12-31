"use strict";
const relayTools = [
  ["everywhere", "ACE Continuity · appareils et transferts", "sync"],
  ["relay-cloud", "ACE Cloud · appareils et copies", "sync"],
  ["relay-live", "ACE Live · tableau partagé", "space"],
  ["relay-links", "ACE Flow 2 · liens du groupe", "forward"],
];
let relayRequest = 0,
  relayPending = null,
  remoteBoard = [],
  remoteRev = null,
  autoPublishAt = 0;
function cloudCall(op, args = {}, callback = null) {
  if (s.oneLocal) {
    toast("Mode local actif dans ACE ONE.");
    return;
  }
  if (active().private || sessionLocked || capture) return;
  if (relayPending && Date.now() - relayPending.time < 20000) {
    toast("Synchronisation en cours…");
    return;
  }
  relayPending = { request: ++relayRequest, time: Date.now(), callback };
  send("relay", { op, ...args, request: relayRequest });
}
function relayEvent(m) {
  if (m.event !== "relay") return false;
  if (m.request !== relayPending?.request) return true;
  const { callback } = relayPending;
  relayPending = null;
  if (active().private || sessionLocked) return true;
  if (m.error) {
    toast(m.error);
    return true;
  }
  if (m.response.unpaired) {
    remoteRev = null;
    remoteBoard = [];
    if (["cloud", "continuity", "transfer-panel"].includes(dialog)) pairMenu();
    return true;
  }
  callback?.(m.response);
  return true;
}
function pairMenu() {
  popup(
    "cloud",
    `<h2>ACE Cloud</h2><p>Entre ton lien de récupération ou une invitation de ton serveur ACE Cloud. Une invitation est valable dix minutes. Utilise uniquement un serveur de confiance.</p><form id="pair-cloud"><input class="field" autocomplete="off" required maxlength="36" placeholder="Nom de cet appareil"><input class="field" required type="password" autocomplete="off" name="invite" placeholder="Invitation ou lien de récupération"><button class="primary">Relier cet appareil</button></form>` +
      btn("desk-cloud", "Utiliser un dossier synchronisé", "folder"),
  );
}
function cloudMenu() {
  popup(
    "cloud",
    "<h2>ACE Cloud</h2><p>Connexion…</p>" +
      btn("relay-disconnect", "Déconnecter ce PC", "stop"),
  );
  cloudCall("list", {}, (r) => {
    if (dialog !== "cloud") return;
    const devices = r.devices.filter((x) => /^[a-f0-9]{24}$/.test(x.id));
    popup(
      "cloud",
      `<h2>ACE Cloud</h2><p>${esc(r.origin)}</p><p>Les appareils du groupe peuvent lire tes copies de favoris, notes, réglages, projets et sessions. La fusion reste manuelle.</p>` +
        btn("everywhere", "Continuity · pages et fichiers", "forward") +
        btn("everywhere-backup", "Lien de récupération de ce compte", "key") +
        btn("relay-publish", "Partager une copie chiffrée", "sync") +
        setting("Publier toutes les cinq minutes", "autoLive", onOff) +
        btn("relay-live", "ACE Live", "space") +
        btn("relay-links", "ACE Flow 2", "forward") +
        (r.owner
          ? btn("relay-invite", "Associer un appareil par QR code", "plus")
          : "") +
        devices
          .map((x) => {
            const slot = "copy-" + x.id,
              copy = r.entries.find((e) => e.slot === slot);
            return `<section class="note"><b>${esc(x.name)}${x.id === r.id ? " · ici" : ""}</b>${copy ? btn("relay-read", "Examiner la copie", "document", new Date(copy.stamp).toLocaleDateString(), slot) : ""}${(
              r.versions || []
            )
              .filter((e) => e.slot === slot && Number.isSafeInteger(e.rev))
              .map((e) =>
                btn(
                  "relay-old",
                  "Version " + e.rev,
                  "history",
                  new Date(e.stamp).toLocaleString(),
                  slot + ":" + e.rev,
                ),
              )
              .join(
                "",
              )}${r.owner && x.id !== r.id ? btn("relay-remove", "Révoquer", "trash", "", x.id) : ""}</section>`;
          })
          .join("") +
        btn("relay-disconnect", "Déconnecter ce PC", "stop"),
    );
  });
}
function publishOnline(auto) {
  cloudCall("list", {}, (r) => {
    const slot = "copy-" + r.id;
    cloudCall(
      "write",
      {
        slot,
        rev: r.entries.find((e) => e.slot === slot)?.rev || 0,
        data: deviceData(),
      },
      () => {
        if (!auto) toast("Copie publiée.");
      },
    );
  });
}
setInterval(() => {
  if (
    !s?.autoLive ||
    capture ||
    active().private ||
    sessionLocked ||
    windowIds[0] !== windowId ||
    Date.now() - autoPublishAt < 300000
  )
    return;
  autoPublishAt = Date.now();
  publishOnline(true);
}, 300000);
function liveCards(cards) {
  return cards
    .filter(
      (c) =>
        c &&
        typeof c.id === "string" &&
        /^[\w-]{1,90}$/.test(c.id) &&
        Number.isFinite(c.x) &&
        Number.isFinite(c.y) &&
        typeof c.text === "string" &&
        (c.kind === "note" || (c.kind === "url" && safePage(c))),
    )
    .slice(0, 40)
    .map((c) => ({
      kind: c.kind,
      text: c.text.slice(0, 3000),
      id: c.id,
      x: c.x,
      y: c.y,
      url: c.kind === "url" ? c.url : "",
    }));
}
function liveMenu() {
  popup("cloud", "<h2>ACE Live</h2><p>Lecture du tableau partagé…</p>");
  remoteRev = null;
  cloudCall("read", { slot: "board" }, (r) => {
    if (dialog !== "cloud") return;
    remoteBoard = liveCards(Array.isArray(r.data) ? r.data : []);
    remoteRev = r.rev;
    showLive();
  });
}
function showLive() {
  popup(
    "live",
    `<h2>ACE Live · v${Number(remoteRev)}</h2><p>Le groupe voit les notes et liens publiés. Les PDF et images restent sur cet appareil.</p>` +
      btn("relay-post", "Publier les notes et liens d’Infinity", "sync") +
      btn("relay-import", "Importer les nouvelles cartes", "plus") +
      btn("relay-live", "Actualiser", "reload") +
      remoteBoard
        .map(
          (c) =>
            `<div class="note"><p>${esc(c.text)}</p>${c.kind === "url" ? btn("hub-link", c.url, "globe", "", c.url) : ""}</div>`,
        )
        .join(""),
  );
}
setInterval(() => {
  if (
    dialog !== "live" ||
    !s ||
    active().private ||
    sessionLocked ||
    relayPending
  )
    return;
  cloudCall("read", { slot: "board" }, (r) => {
    if (dialog === "live" && r.rev !== remoteRev) {
      remoteBoard = liveCards(Array.isArray(r.data) ? r.data : []);
      remoteRev = r.rev;
      showLive();
    }
  });
}, 12000);
function relayForm(f, val) {
  if (f.id === "mobile-origin") {
    if (active().private || !validRelay(val))
      toast("Indique uniquement une origine HTTPS.");
    else {
      s.mobileOrigin = new URL(val).origin;
      dismiss();
      add(false, s.mobileOrigin + "/");
    }
    return true;
  }
  if (f.id === "share-text") {
    if (val && val.length <= 8000)
      cloudCall(
        "write",
        {
          slot: "parcel",
          rev: Number(f.dataset.rev),
          data: { kind: "text", text: val },
        },
        transferPanel,
      );
    return true;
  }
  if (f.id !== "pair-cloud") return false;
  const link = f.elements.invite.value.trim();
  f.elements.invite.value = "";
  cloudCall("claim", { link, name: val }, () => {
    s.continuity = false;
    s.autoLive = false;
    save();
    cloudMenu();
  });
  return true;
}
function relayAction(a, v) {
  if (!a.startsWith("relay-")) return false;
  if (active().private || capture) return true;
  switch (a) {
    case "relay-cloud":
      cloudMenu();
      break;
    case "relay-publish":
      publishOnline(false);
      break;
    case "relay-invite":
      cloudCall("invite", {}, (r) => {
        popup(
          "invitation",
          `<h2>Invitation privée</h2><p>Scanne ce code depuis ton téléphone sous dix minutes. Il donne accès au groupe.</p><img class="pair-qr" alt="Invitation" src="data:image/svg+xml;base64,${esc(r.qr)}"><input class="field" readonly value="${esc(r.link)}">` +
            btn("relay-cloud", "Terminé", "stop"),
        );
      });
      break;
    case "relay-remove":
      popup(
        "revoke",
        "<h2>Retirer cet appareil et sa copie ?</h2><p>Les données déjà téléchargées restent accessibles à l’appareil.</p>" +
          btn("relay-revoke", "Révoquer", "trash", "", v) +
          btn("cancel", "Annuler", "stop"),
      );
      break;
    case "relay-revoke":
      cloudCall("revoke", { device: v }, cloudMenu);
      break;
    case "relay-disconnect":
      popup(
        "disconnect",
        "<h2>Effacer la liaison locale ?</h2><p>Conserve un accès propriétaire. Une nouvelle invitation sera nécessaire.</p>" +
          btn("relay-forget", "Déconnecter", "stop") +
          btn("cancel", "Annuler", "stop"),
      );
      break;
    case "relay-forget":
      s.continuity = false;
      receivedText = "";
      s.autoLive = false;
      save();
      cloudCall("disconnect");
      break;
    case "relay-old": {
      const [slot, rev] = v.split(":");
      cloudCall("read", { slot, version: Number(rev) }, (r) =>
        previewCopy(r.data),
      );
      break;
    }
    case "relay-read":
      cloudCall("read", { slot: v }, (r) => previewCopy(r.data));
      break;
    case "relay-live":
      liveMenu();
      break;
    case "relay-post":
      popup(
        "post",
        "<h2>Remplacer le tableau partagé ?</h2><p>" +
          liveCards(s.board).length +
          " cartes seront publiées et remplaceront la version " +
          Number(remoteRev) +
          ".</p>" +
          btn("relay-write", "Remplacer", "sync") +
          btn("cancel", "Annuler", "stop"),
      );
      break;
    case "relay-write":
      if (remoteRev !== null)
        cloudCall(
          "write",
          { slot: "board", rev: remoteRev, data: liveCards(s.board) },
          liveMenu,
        );
      break;
    case "relay-import":
      s.board = mergeRows(s.board, remoteBoard, (x) => x.id, 40);
      show("canvas");
      fitBoard();
      break;
    case "relay-links":
    case "relay-send": {
      const page = shareable(active())
        ? { url: active().url, title: active().title.slice(0, 200) }
        : null;
      popup("cloud", "<h2>ACE Flow 2</h2>");
      cloudCall("read", { slot: "links" }, (r) => {
        if (dialog !== "cloud") return;
        const rows = Array.isArray(r.data)
          ? r.data.filter(safePage).slice(0, 50)
          : [];
        if (a === "relay-send" && page) {
          cloudCall(
            "write",
            { slot: "links", rev: r.rev, data: [page, ...rows].slice(0, 50) },
            () => relayAction("relay-links"),
          );
          return;
        }
        popup(
          "flow2",
          "<h2>ACE Flow 2</h2><p>Les 50 derniers liens du groupe.</p>" +
            (page
              ? btn("relay-send", "Envoyer cet onglet au groupe", "forward")
              : "") +
            rows
              .map((x) =>
                btn("hub-link", x.title, "globe", new URL(x.url).host, x.url),
              )
              .join(""),
        );
      });
      break;
    }
  }
  return true;
}

let lastStream = "",
  receivedText = "";
function shareable(t) {
  return (
    safePage(t) &&
    t.url.length <= 2000 &&
    !/#(?:ace=|[\w-]{43}\.[\w-]{43})/.test(t.url)
  );
}
function continuityRows(rows) {
  return (Array.isArray(rows) ? rows : [])
    .filter((x) => x && typeof x.url === "string" && shareable(x))
    .slice(0, 50);
}
function publishPage(t, automatic = false) {
  if (
    !shareable(t) ||
    active().private ||
    sessionLocked ||
    chromiumEdition ||
    capture
  )
    return;
  const page = {
    url: t.url,
    title: String(t.title || t.url).slice(0, 180),
    at: Date.now(),
  };
  cloudCall("read", { slot: "links" }, (r) => {
    if (
      automatic &&
      (!s.continuity || active() !== t || active().url !== page.url)
    )
      return;
    const rows = continuityRows(r.data).filter((p) => p.url !== page.url);
    cloudCall(
      "write",
      { slot: "links", rev: r.rev, data: [page, ...rows].slice(0, 50) },
      () => {
        if (!automatic) continuityPanel();
      },
    );
  });
}
function scheduleContinuity(t) {
  if (
    !s.continuity ||
    t !== active() ||
    !shareable(t) ||
    chromiumEdition ||
    capture
  )
    return;
  clearTimeout(scheduleContinuity.timer);
  scheduleContinuity.timer = setTimeout(() => {
    if (s.continuity && !relayPending && active() === t && !sessionLocked)
      publishPage(t, true);
  }, 1200);
}
function continuityPanel() {
  if (chromiumEdition) {
    popup(
      "companion",
      `<h2>ACE Continuity</h2><p>Ouvre le compagnon de ton relais HTTPS de confiance. Colle ensuite ton invitation dans le compagnon.</p>
   <form id="mobile-origin"><input class="field" required type="url" placeholder="https://cloud.exemple.org" value="${esc(s.mobileOrigin || "")}"><button class="primary">Ouvrir le compagnon</button></form>` +
        (s.mobileOrigin && shareable(active())
          ? btn(
              "everywhere-share",
              "Préparer la page dans le compagnon",
              "forward",
            )
          : ""),
    );
    return;
  }
  lastStream = "";
  popup(
    "continuity",
    `<h2>ACE Continuity</h2><p>Retrouve les 50 dernières pages partagées avec ton groupe. L’envoi automatique inclut les adresses et titres des pages consultées au premier plan, sauf en privé.</p>` +
      setting("Partager mes prochaines pages", "continuity", onOff) +
      (shareable(active())
        ? btn("everywhere-post", "Partager cette page", "forward")
        : "") +
      btn("everywhere-transfer", "Fichier ou presse-papiers", "download") +
      btn("relay-cloud", "Appareils, sauvegardes et invitation", "sync") +
      '<div id="handoff">Lecture des pages…</div>',
  );
  readStream();
}
function readStream() {
  cloudCall("read", { slot: "links" }, (r) => {
    const el = $("#handoff");
    if (!el || dialog !== "continuity" || lastStream === String(r.rev)) return;
    lastStream = String(r.rev);
    const rows = continuityRows(r.data);
    el.innerHTML =
      rows
        .map((x) =>
          btn(
            "hub-link",
            String(x.title || x.url),
            "globe",
            new URL(x.url).host,
            x.url,
          ),
        )
        .join("") || "<p>Pas encore de page partagée.</p>";
  });
}
setInterval(() => {
  if (
    dialog === "continuity" &&
    !document.hidden &&
    !relayPending &&
    !active().private &&
    !sessionLocked
  )
    readStream();
}, 5000);
function transferPanel() {
  popup("transfer-panel", "<h2>Transfert</h2><p>Lecture du dernier envoi…</p>");
  cloudCall("read", { slot: "parcel" }, (r) => {
    if (dialog !== "transfer-panel") return;
    const item = r.data;
    receivedText =
      item?.kind === "text" ? String(item.text).slice(0, 8000) : "";
    popup(
      "transfer-panel",
      `<h2>Transfert</h2><p>Le groupe entier peut lire le dernier envoi. Un nouvel envoi le remplace.</p>
   <form id="share-text"><input class="field" maxlength="8000" required placeholder="Colle le texte à partager"><button class="primary">Partager le texte</button></form>` +
        btn(
          "everywhere-file",
          "Choisir et envoyer un fichier · 2 Mio",
          "forward",
          "",
          r.rev,
        ) +
        (receivedText
          ? '<p style="white-space:pre-wrap;overflow-wrap:anywhere">' +
            esc(receivedText) +
            "</p>" +
            btn("everywhere-copy", "Copier ce texte", "edit")
          : item?.kind === "file"
            ? btn(
                "everywhere-save",
                "Enregistrer le fichier",
                "download",
                String(item.name),
                r.rev,
              )
            : "") +
        btn("everywhere-transfer", "Actualiser", "reload") +
        btn("everywhere", "Retour à Continuity", "back"),
    );
    $("#share-text").dataset.rev = String(r.rev);
  });
}
function everywhereAction(a, v) {
  if (a !== "everywhere" && !a.startsWith("everywhere-")) return false;
  if (active().private || capture || sessionLocked) return true;
  switch (a) {
    case "everywhere":
      continuityPanel();
      break;
    case "everywhere-share": {
      const page = active();
      if (!shareable(page) || !validRelay(s.mobileOrigin)) break;
      const token = btoa(
        String.fromCharCode(...new TextEncoder().encode(page.url)),
      );
      add(false, new URL(s.mobileOrigin).origin + "/#ace=" + token + ".0");
      break;
    }
    case "everywhere-post":
      publishPage(active());
      break;
    case "everywhere-transfer":
      transferPanel();
      break;
    case "everywhere-file":
    case "everywhere-save":
      cloudCall(
        a === "everywhere-file" ? "send-file" : "save-file",
        { rev: Number(v) },
        transferPanel,
      );
      break;
    case "everywhere-copy":
      navigator.clipboard.writeText(receivedText).then(
        () => toast("Texte copié."),
        () => toast("Autorisation de copie refusée."),
      );
      break;
    case "everywhere-backup":
      popup(
        "backup-link",
        "<h2>Remplacer le lien de récupération ?</h2><p>Ce lien secret donne accès au compte de cet appareil. Conserve-le hors ligne. Sa première utilisation déconnecte cet appareil.</p>" +
          btn("everywhere-confirm", "Créer le lien", "key") +
          btn("cancel", "Annuler", "stop"),
      );
      break;
    case "everywhere-confirm":
      cloudCall("backup", {}, (r) =>
        popup(
          "backup-link",
          '<h2>Récupération · usage unique</h2><p>Conserve ce lien hors ligne et colle-le dans le champ d’invitation lors de la récupération.</p><input class="field" readonly value="' +
            esc(r.link) +
            '">',
        ),
      );
      break;
  }
  return true;
}
function validRelay(value) {
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      u.pathname === "/" &&
      !u.search &&
      !u.hash &&
      !u.username &&
      !u.password
    );
  } catch {
    return false;
  }
}
