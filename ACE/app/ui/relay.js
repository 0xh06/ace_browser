"use strict";
const relayTools = [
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
    if (dialog === "cloud") pairMenu();
    return true;
  }
  callback?.(m.response);
  return true;
}
function pairMenu() {
  popup(
    "cloud",
    `<h2>ACE Cloud</h2><p>Entre une invitation de ton serveur ACE Cloud. Elle est valable dix minutes. Utilise uniquement un serveur de confiance.</p><form id="pair-cloud"><input class="field" autocomplete="off" required maxlength="36" placeholder="Nom de cet appareil"><input class="field" required type="password" autocomplete="off" name="invite" placeholder="Invitation HTTPS"><button class="primary">Relier cet appareil</button></form>` +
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
  if (f.id !== "pair-cloud") return false;
  const link = f.elements.invite.value.trim();
  f.elements.invite.value = "";
  cloudCall("claim", { link, name: val }, () => {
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
      const page = safePage(active())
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
