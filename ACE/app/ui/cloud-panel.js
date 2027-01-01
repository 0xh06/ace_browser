(() => {
  "use strict";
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
  function globalOne() {
    popup(
      "cloud",
      "<h2>Recherche partagée</h2><p>Lecture des liens et du tableau chiffrés…</p>",
    );
    cloudCall("read", { slot: "links" }, (links) =>
      cloudCall("read", { slot: "board" }, (board) => {
        if (dialog !== "cloud") return;
        const rows = [links.data, board.data]
          .flatMap((data) => (Array.isArray(data) ? data : []))
          .filter((x) => x && typeof x === "object");
        popup(
          "one",
          "<h2>Recherche partagée</h2><input class='field' id='shared-q' aria-label='Recherche' placeholder='Liens et notes du groupe'><div id='shared-list'></div>",
        );
        const draw = () => {
          $("#shared-list").innerHTML =
            rows
              .filter((x) =>
                [x.title, x.url, x.text]
                  .join(" ")
                  .toLowerCase()
                  .includes($("#shared-q").value.toLowerCase()),
              )
              .slice(0, 60)
              .map((x) =>
                safePage(x)
                  ? btn(
                      "hub-link",
                      String(x.title || x.url),
                      "globe",
                      "",
                      x.url,
                    )
                  : "<p>" + esc(String(x.text || "")) + "</p>",
              )
              .join("") || "Aucun résultat.";
        };
        $("#shared-q").oninput = draw;
        draw();
        const button = document.createElement("button");
        button.textContent =
          "Inclure mes copies partagées (favoris, notes et projets)";
        modal.insertBefore(button, $("#shared-list"));
        button.onclick = () => {
          button.disabled = true;
          cloudCall("list", {}, (info) => {
            const copies = info.entries.filter((x) =>
              /^copy-[a-f0-9]{24}$/.test(x.slot),
            );
            const next = () => {
              if (!button.isConnected) return;
              if (!copies.length) {
                button.textContent =
                  "Copies incluses jusqu’à la fermeture du panneau";
                return;
              }
              const slot = copies.shift().slot;
              cloudCall("read", { slot }, (res) => {
                if (!button.isConnected) return;
                const data = res.data || {};
                for (const item of [
                  data.bookmarks,
                  data.notes,
                  ...(Array.isArray(data.projects)
                    ? data.projects.map((p) => p?.pages)
                    : []),
                ]) {
                  if (Array.isArray(item))
                    for (const row of item.slice(0, 2000)) {
                      if (
                        typeof row?.title === "string" ||
                        typeof row?.text === "string"
                      )
                        rows.push(row);
                    }
                }
                draw();
                next();
              });
            };
            next();
          });
        };
      }),
    );
  }
  optionalReady("cloud", { cloudMenu, globalOne });
})();
