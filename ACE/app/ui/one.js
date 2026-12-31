"use strict";
// The desktop suite only persists explicit choices. No transcripts or microphone
// data are included in the profile snapshot.
let oneVoice,
  oneCapture,
  oneSerial = 0,
  oneSlides = [],
  oneSlide = 0;
const oneApps = [
  ["lab-editor", "Intelligence", "spark", "Docs, réunions et données"],
  ["inf-research", "Research", "search", "Comparer 2 à 4 onglets"],
  ["search", "ACE Search", "search", "Index hors ligne"],
  ["desk-ai", "Assistant", "spark", "Ollama"],
  ["orb-vision", "Vision", "document", "Image"],
  ["lab-schedule", "Automate", "history", "Routines et veille"],
  ["lab-rooms", "Rooms · Meet", "sync", "Projet et appels"],
  ["lab-dev", "Creator", "edit", "Éditeur, SDK et mini-apps"],
  ["one-builder", "Builder", "plus", "Créer une recherche"],
  ["desk-board", "Infinity X", "space", "Bureau spatial"],
  ["desk-studio", "Studio", "edit", "Personnaliser"],
  ["orb-store", "Store", "extension", "Thèmes et extensions"],
  ["lab-apps", "Applications", "window", "Installer une page"],
  ["relay-cloud", "Cloud · Nexus", "sync", "Appareils et sauvegardes"],
  ["everywhere", "Flow", "forward", "Continuité et fichiers"],
  ["lab-global", "Recherche partagée", "search", "Liens et tableau du groupe"],
  ["orb-shield", "Shield", "private", "Protection"],
  ["hub-vault", "Vault", "lock", "Favoris privés"],
  ["orb-gaming", "Gaming", "pulse", "Jeux"],
  ["inf-plan", "Agenda", "history", "Tâches"],
  ["inf-memory", "Memory", "history", "Mémoire locale"],
  ["inf-library", "Offline", "folder", "Pages sauvegardées"],
  ["desk-tasks", "Ressources", "pulse", "Processus"],
  ["lab-voice", "Commande vocale", "music", "Sur cet appareil"],
];
function showRecording() {
  const button = $("#one-record");
  button.hidden = !oneCapture;
  button.textContent = oneCapture
    ? "● Terminer la capture (" + oneCapture.length + ")"
    : "";
}
function oneDashboard() {
  const tools = [...oneApps];
  if (s.oneAdaptive)
    tools.sort((a, b) => (s.oneUse[b[0]] || 0) - (s.oneUse[a[0]] || 0));
  popup(
    "one",
    '<small>10.0.0　 /　 ESPACE PERSONNEL</small><h2>ACE ONE</h2><input id="one-find" class="field" type="search" aria-label="Filtrer les outils" placeholder="Rechercher un outil…"><div class="one-grid">' +
      tools.map((row) => btn(...row)).join("") +
      "</div>" +
      setting("Utiliser ACE sans synchronisation", "oneLocal", onOff) +
      setting("Adapter les onglets actifs au matériel", "oneBudget", onOff) +
      setting("Classer selon mon utilisation", "oneAdaptive", onOff) +
      btn("lab-reset", "Effacer les habitudes", "trash"),
  );
  $("#one-find").oninput = (e) =>
    modal
      .querySelectorAll(".one-grid button")
      .forEach(
        (b) =>
          (b.hidden = !b.textContent
            .toLowerCase()
            .includes(e.target.value.toLowerCase().trim())),
      );
}
function oneModel() {
  const gb = navigator.deviceMemory || 0,
    cpus = navigator.hardwareConcurrency || 2;
  return gb >= 8 && cpus >= 12
    ? "qwen3:8b"
    : gb >= 4 && cpus >= 6
      ? "qwen3:4b"
      : "qwen3:1.7b";
}
function tableSummary(raw) {
  const lines = raw.trim().split(/\r?\n/);
  if (lines.length < 2) return "Ajoute une ligne d’en-têtes puis des valeurs.";
  const sep = ["\t", ";", ","].sort(
    (a, b) => lines[0].split(b).length - lines[0].split(a).length,
  )[0];
  const labels = lines.shift().split(sep);
  const totals = labels.map(() => ({ count: 0, total: 0 }));
  for (const line of lines) {
    const cells = line.split(sep);
    if (cells.length !== labels.length || line.includes('"'))
      return "Tableau simple attendu, sans guillemets et de largeur constante.";
    cells.forEach((cell, i) => {
      const n = Number(cell.trim().replace(",", "."));
      if (cell.trim() && Number.isFinite(n)) {
        totals[i].count++;
        totals[i].total += n;
      }
    });
  }
  return (
    lines.length +
    " lignes\n" +
    totals
      .map(
        ({ count, total }, i) =>
          labels[i] +
          " · " +
          (count
            ? count +
              " nombres · somme " +
              total +
              " · moyenne " +
              Number((total / count).toPrecision(8))
            : "texte"),
      )
      .join("\n")
  );
}
function oneEditor() {
  popup(
    "lab",
    '<h2>ACE Intelligence</h2><p>Texte, code ou tableau simple. Les documents restent en mémoire jusqu’à la fermeture du panneau.</p><form id="one-doc"><select class="field" name="mode" aria-label="Outil"><option value="write">Rédiger un document</option><option value="slides">Préparer une présentation</option><option value="meeting">Compte rendu de réunion</option><option value="code">Assistant de programmation</option><option value="table">Analyser un tableau CSV / TSV</option><option value="translate">Traduire en français</option></select><textarea class="field" maxlength="16000" rows="7" name="text" required placeholder="Sujet, texte, transcription ou code" aria-label="Source"></textarea><label class="row"><input type="checkbox" name="consent">Tous les participants acceptent la transcription et le résumé.</label><div class="row"><button type="button" id="listen">Sous-titres locaux</button><button type="button" id="interpret">Interpréter en français</button><button class="primary">Analyser</button></div></form><p id="one-state" role="status"></p><textarea class="field" id="one-output" rows="6" maxlength="32000" aria-label="Document modifiable" placeholder="Résultat ou texte libre. Sépare les diapositives avec une ligne ---"></textarea><div class="row"><button id="to-board">Épingler</button><button id="present">Présenter</button><button id="doc-save">Exporter .md</button></div>' +
      btn(
        "lab-model",
        "Choisir le modèle adapté à ce PC",
        "pulse",
        oneModel(),
      ) +
      "<p>Modèle actuel · " +
      esc(s.aiModel) +
      " · Ollama requis pour la génération. La taille recommandée est une estimation.</p>",
  );
  const f = $("#one-doc"),
    out = $("#one-output"),
    status = $("#one-state");
  const content = () => out.value.trim() || f.elements.text.value.trim();
  f.onsubmit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const mode = f.elements.mode.value;
    if (mode === "meeting" && !f.elements.consent.checked) {
      status.textContent = "Accord de tous les participants requis.";
      return;
    }
    if (mode === "table") {
      out.value = tableSummary(f.elements.text.value);
      return;
    }
    status.textContent = "Traitement local…";
    send("one-text", {
      mode,
      text: f.elements.text.value,
      model: s.aiModel,
      request: ++oneSerial,
    });
  };
  $("#listen").onclick = () => oneListen(f, false);
  $("#interpret").onclick = () => oneListen(f, true);
  f.elements.consent.onchange = () => {
    if (!f.elements.consent.checked) stopOneVoice();
  };
  $("#to-board").onclick = () => {
    if (content() && content().length <= 3000) {
      dismiss();
      boardAdd("note", content());
    } else status.textContent = "Entre 1 et 3 000 caractères par carte.";
  };
  $("#doc-save").onclick = () => {
    if (content()) send("one-export", { text: content() });
  };
  $("#present").onclick = () => {
    if (content()) {
      oneSlides = content().split(/^\s*---\s*$/m);
      oneSlide = 0;
      presentOne();
    }
  };
}
function presentOne() {
  popup(
    "lab",
    "<small>DIAPOSITIVE " +
      (oneSlide + 1) +
      " / " +
      oneSlides.length +
      '</small><article class="one-slide">' +
      esc(oneSlides[oneSlide]) +
      '</article><div class="row"><button id="prev">← Précédente</button><button id="next">Suivante →</button><button data-do="cancel">Fermer</button></div>',
  );
  $("#prev").onclick = () => {
    if (oneSlide) {
      oneSlide--;
      presentOne();
    }
  };
  $("#next").onclick = () => {
    if (oneSlide < oneSlides.length - 1) {
      oneSlide++;
      presentOne();
    }
  };
}
function stopOneVoice() {
  const recognizer = oneVoice;
  oneVoice = null;
  if (recognizer) {
    recognizer.abort();
    window.speechSynthesis?.cancel();
  }
}
async function oneListen(form, translate) {
  const status = $("#one-state");
  if (oneVoice) {
    stopOneVoice();
    status.textContent = "Micro arrêté.";
    return;
  }
  if (form && !form.elements.consent.checked) {
    status.textContent = "Accord de tous les participants requis.";
    return;
  }
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  try {
    const voice = new Speech();
    if (!("processLocally" in voice)) throw Error();
    voice.processLocally = true;
    voice.lang = translate ? "en-US" : "fr-FR";
    voice.continuous = !!form;
    voice.interimResults = true;
    voice.onerror = () =>
      (status.textContent =
        "Voix locale indisponible. Vérifie le microphone et le pack de langue.");
    voice.onend = () => {
      if (oneVoice === voice) oneVoice = null;
    };
    voice.onresult = (e) => {
      if (oneVoice !== voice || !status.isConnected) return;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript.trim();
        status.textContent = text;
        if (!e.results[i].isFinal) continue;
        if (!form) {
          stopOneVoice();
          oneCommand(text);
          return;
        }
        if (!form.elements.consent.checked) return stopOneVoice();
        form.elements.text.value = (
          form.elements.text.value +
          text +
          "\n"
        ).slice(0, 16000);
        if (translate)
          send("one-text", {
            mode: "interpret",
            text,
            model: s.aiModel,
            request: ++oneSerial,
          });
      }
    };
    voice.start();
    oneVoice = voice;
    status.textContent = "Micro actif · reclique pour arrêter.";
  } catch {
    status.textContent =
      "Reconnaissance locale indisponible ici. Saisis le texte ou la commande.";
  }
}
function oneCommand(text) {
  const phrase = text
    .toLowerCase()
    .replace(/[.?!]+$/, "")
    .trim();
  if (phrase.startsWith("recherche ")) {
    dismiss();
    runSearch(phrase.slice(10), "origin");
    return;
  }
  const row = oneApps.find((x) => x[1].toLowerCase() === phrase);
  const action =
    row?.[0] ||
    {
      accueil: "home",
      "nouvel onglet": "new",
      historique: "history",
      favoris: "bookmarks",
      paramètres: "settings",
    }[phrase];
  if (typeof action === "string") act(action);
  else
    $("#one-state").textContent =
      "Commande inconnue. Essaie « recherche Python ».";
}
function labEvent(m) {
  if (m.event === "one-watch") {
    oneWatchResult(m);
    return true;
  }
  if (m.event !== "one-text") return false;
  if (
    dialog !== "lab" ||
    !$("#one-output") ||
    m.request !== oneSerial ||
    active().private
  )
    return true;
  $("#one-state").textContent =
    m.error || "Résultat local · vérifie les informations.";
  if (!m.error) {
    $("#one-output").value =
      (m.mode === "interpret" ? $("#one-output").value + "\n" : "") + m.text;
    if (m.mode === "interpret" && window.speechSynthesis) {
      const voice = speechSynthesis
        .getVoices()
        .find((v) => v.localService && v.lang.startsWith("fr"));
      if (voice) {
        const u = new SpeechSynthesisUtterance(m.text);
        u.voice = voice;
        speechSynthesis.speak(u);
      }
    }
  }
  return true;
}

function oneLog(text) {
  s.oneJournal.unshift({ time: Date.now(), text });
  s.oneJournal.length = Math.min(100, s.oneJournal.length);
  save();
}
function oneAllowed(url) {
  return (
    safePage({ url }) &&
    url.startsWith("https://") &&
    !new URL(url).hash &&
    !new URL(url).search
  );
}
function recordOne(value) {
  if (!oneCapture || active().private || sessionLocked) return;
  const url = addressUrl(value);
  if (
    oneAllowed(url) &&
    oneCapture.length < 15 &&
    !oneCapture.some((x) => x.url === url)
  ) {
    oneCapture.push({ url, title: new URL(url).hostname });
    showRecording();
    toast("Routine · " + oneCapture.length + " page(s) autorisée(s)");
  }
}
function oneAutomation(recorded) {
  const pages =
    recorded ||
    oneCapture ||
    normalPages()
      .filter((x) => oneAllowed(x.url))
      .slice(0, 15);
  popup(
    "lab",
    "<h2>ACE Automate</h2><p>Choisis les pages HTTPS à rouvrir. Aucun formulaire, paramètre ou mot de passe enregistré. Les horaires locaux nécessitent ACE ouvert.</p>" +
      btn(
        "lab-record",
        oneCapture
          ? "Terminer la capture · " + pages.length
          : "Enregistrer les prochaines adresses",
        "history",
      ) +
      '<form id="lab-plan"><input name="title" class="field" maxlength="50" required placeholder="Commencer ma journée" aria-label="Nom de routine">' +
      pages
        .map(
          (p, i) =>
            '<label class="row"><input type="checkbox" name="page" value="' +
            i +
            '">' +
            esc(p.url) +
            "</label>",
        )
        .join("") +
      '<label class="row">Chaque jour (facultatif)<input name="at" type="time"></label><label class="row"><input type="checkbox" name="permit">Autoriser ces ouvertures à l’heure choisie</label><label class="row"><input type="checkbox" name="plan">Ouvrir aussi mon agenda</label><button class="primary">Créer</button></form>' +
      s.routines
        .map(
          (x) =>
            '<div class="hub-row">' +
            btn(
              "inf-run",
              x.name,
              "forward",
              x.at ? x.at + (x.permit ? " · actif" : " · suspendu") : "Manuel",
              x.id,
            ) +
            (x.at
              ? btn(
                  "lab-toggle",
                  x.permit ? "Suspendre" : "Autoriser",
                  "history",
                  "",
                  x.id,
                )
              : "") +
            btn("lab-delete", "Retirer", "trash", "", x.id) +
            "</div>",
        )
        .join("") +
      "<h2>Veille</h2><p>Lecture toutes les minutes sur les pages déjà ouvertes. Pas de rechargement automatique. Prix indicatif, première valeur suivie de € ou EUR.</p>" +
      (safePage(active()) && oneAllowed(active().url)
        ? btn("lab-watch", "Suivre le contenu de cette page", "history") +
          btn("lab-price", "Alerte de baisse de prix", "down")
        : "") +
      s.oneWatches
        .map((w, i) =>
          btn(
            "lab-unwatch",
            w.url,
            "trash",
            w.price ? "Prix" : "Contenu",
            String(i),
          ),
        )
        .join("") +
      setting(
        "Classer les nouveaux téléchargements par type",
        "oneSort",
        onOff,
      ) +
      "<h2>Journal local</h2>" +
      btn("lab-clear", "Effacer le journal", "trash") +
      s.oneJournal
        .map(
          (x) =>
            "<p>" +
            esc(new Date(x.time).toLocaleString() + " · " + x.text) +
            "</p>",
        )
        .join(""),
  );
  $("#lab-plan").onsubmit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const data = new FormData(e.target),
      chosen = data.getAll("page").map((i) => pages[i]);
    if (!chosen.length || !validRows(chosen))
      return toast("Coche au moins une page.");
    s.routines.unshift({
      id: newItemId(),
      name: data.get("title").trim(),
      pages: chosen,
      at: data.get("at"),
      permit: data.has("permit"),
      next: data.has("plan") ? "inf-plan" : "",
    });
    oneCapture = null;
    showRecording();
    oneLog("Routine créée · " + chosen.length + " page(s)");
    oneAutomation();
  };
}
function watchOne(w) {
  const tab = s.tabs.find(
    (t) => t.live && !t.asleep && safePage(t) && t.url === w.url,
  );
  if (tab) cmd("one-watch", tab, { url: w.url });
}
function oneWatchResult(m) {
  const tab = byId(m.id);
  if (
    !safePage(tab) ||
    tab.url !== m.url ||
    !m.text ||
    active().private ||
    sessionLocked
  )
    return;
  const price = m.text.match(
    /(\d+(?:[ \u00a0\u202f]\d{3})*(?:[,.]\d{1,2})?)\s*(?:€|EUR\b)/i,
  );
  let hash = 0;
  for (let i = 0; i < m.text.length; i++)
    hash = (Math.imul(hash, 31) + m.text.charCodeAt(i)) | 0;
  for (const w of s.oneWatches.filter((x) => x.url === m.url)) {
    if (w.price && !price) continue;
    const value = w.price
      ? Number(price[1].replace(/\s/g, "").replace(",", "."))
      : hash;
    const prev = w.value;
    w.value = value;
    if (prev != null && (w.price ? value < prev : value !== prev)) {
      const alert =
        (w.price
          ? "Baisse · " + prev + " → " + value + " €"
          : "Contenu modifié") +
        " · " +
        new URL(w.url).hostname;
      toast(alert);
      oneLog(alert);
    }
    if (value !== prev) save();
  }
}
let lastWatch = 0;
function oneTick(date = new Date()) {
  if (
    !s ||
    (windowIds[0] && windowIds[0] !== windowId) ||
    sessionLocked ||
    capture ||
    active().private
  )
    return;
  if (Date.now() - lastWatch > 59000) {
    lastWatch = Date.now();
    s.oneWatches.forEach(watchOne);
  }
  for (const r of s.routines) {
    if (
      !r.permit ||
      !r.at ||
      r.at !== date.toTimeString().slice(0, 5) ||
      r.last === date.toDateString()
    )
      continue;
    if (
      !validRows(r.pages) ||
      !r.pages.length ||
      r.pages.length > 15 ||
      !r.pages.every((p) => oneAllowed(p.url))
    )
      continue;
    r.last = date.toDateString();
    oneLog("Lancement autorisé · " + r.name);
    send("restore-group", {
      groups: [r.pages],
      after: r.next === "inf-plan" ? r.next : "",
    });
  }
}
setInterval(oneTick, 15000);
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
                ? btn("hub-link", String(x.title || x.url), "globe", "", x.url)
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
function labAction(a, v) {
  if (!a.startsWith("lab-")) return false;
  if (active().private || sessionLocked) return true;
  if (s.oneLocal && ["lab-global", "lab-rooms"].includes(a)) {
    toast("Désactive le mode local pour utiliser le relais.");
    return true;
  }
  const routine = s.routines.find((x) => x.id === v);
  switch (a) {
    case "lab-editor":
      oneEditor();
      break;
    case "lab-model":
      s.aiModel = oneModel();
      save();
      toast("Modèle choisi · " + s.aiModel);
      break;
    case "lab-schedule":
      oneAutomation();
      break;
    case "lab-record":
      if (oneCapture) {
        const captured = oneCapture;
        oneCapture = null;
        showRecording();
        oneAutomation(captured);
      } else {
        oneCapture = [];
        showRecording();
        toast("Capture active · reviens dans Automate pour terminer.");
      }
      break;
    case "lab-toggle":
      if (routine) {
        routine.permit = !routine.permit;
        oneLog(
          (routine.permit ? "Autorisation · " : "Suspension · ") + routine.name,
        );
      }
      oneAutomation();
      break;
    case "lab-delete":
      s.routines = s.routines.filter((r) => r.id !== v);
      oneLog("Routine retirée");
      oneAutomation();
      break;
    case "lab-clear":
      s.oneJournal = [];
      save();
      oneAutomation();
      break;
    case "lab-reset":
      s.oneUse = {};
      save();
      oneDashboard();
      break;
    case "lab-watch":
    case "lab-price": {
      const w = { url: active().url, price: a === "lab-price" };
      if (
        oneAllowed(w.url) &&
        s.oneWatches.length < 10 &&
        !s.oneWatches.some((x) => x.url === w.url && x.price === w.price)
      ) {
        s.oneWatches.push(w);
        oneLog("Veille activée · " + new URL(w.url).hostname);
        watchOne(w);
      }
      oneAutomation();
      break;
    }
    case "lab-unwatch":
      s.oneWatches.splice(Number(v), 1);
      oneLog("Veille retirée");
      oneAutomation();
      break;
    case "lab-global":
      globalOne();
      break;
    case "lab-rooms":
      popup(
        "cloud",
        "<h2>ACE Rooms</h2><p>Connexion au relais…</p>" +
          btn("relay-cloud", "Configurer ACE Cloud", "sync"),
      );
      cloudCall("list", {}, (r) => {
        if (dialog === "cloud" && web(r.origin))
          popup(
            "cloud",
            "<h2>ACE Rooms</h2><p>Associe le compagnon web du relais avec une invitation distincte. Ouvre ensuite Rooms pour collaborer.</p>" +
              btn(
                "hub-link",
                "Ouvrir le compagnon",
                "globe",
                new URL(r.origin).hostname,
                r.origin + "/",
              ) +
              btn("relay-cloud", "Gérer les invitations", "sync") +
              btn("relay-live", "Tableau du groupe", "space"),
          );
      });
      break;
    case "lab-dev":
      add(false, "https://ace-browser-rho.vercel.app/creator/");
      break;
    case "lab-apps":
      popup(
        "one",
        "<h2>Applications web</h2><p>Raccourcis du bureau ACE ONE</p>" +
          (oneAllowed(active().url)
            ? btn("lab-install", "Ajouter cette page", "plus")
            : "") +
          s.oneApps
            .map(
              (x, i) =>
                '<div class="hub-row">' +
                btn("hub-link", x.title, "globe", "", x.url) +
                btn("lab-remove", "Retirer", "trash", "", String(i)) +
                "</div>",
            )
            .join(""),
      );
      break;
    case "lab-install":
      if (
        oneAllowed(active().url) &&
        s.oneApps.length < 30 &&
        !s.oneApps.some((x) => x.url === active().url)
      ) {
        s.oneApps.push({
          title: active().title || active().url,
          url: active().url,
        });
        save();
      }
      labAction("lab-apps", "");
      break;
    case "lab-remove":
      s.oneApps.splice(Number(v), 1);
      save();
      labAction("lab-apps", "");
      break;
    case "lab-voice":
      popup(
        "lab",
        '<h2>Commande vocale</h2><p>Dis le nom d’un outil, « nouvel onglet », « favoris » ou « recherche » suivi du sujet.</p><form id="one-say"><input class="field" required aria-label="Commande"><button class="primary">Exécuter</button></form><button id="one-mic">Activer le micro</button><p id="one-state" role="status"></p>',
      );
      $("#one-mic").onclick = () => oneListen(null, false);
      $("#one-say").onsubmit = (e) => {
        e.preventDefault();
        e.stopPropagation();
        oneCommand(e.target.querySelector("input").value);
      };
      break;
  }
  return true;
}

// A focused card moves independently of the viewport. Never consume arrows in the note editor.
document.addEventListener("keydown", (e) => {
  if (
    !s ||
    sessionLocked ||
    dialog ||
    active().view !== "canvas" ||
    active().private ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey
  )
    return;
  const header = e.target.closest?.("header[data-move]");
  if (!header || e.target !== header) return;
  const card = s.board.find((item) => item.id === header.dataset.move);
  if (!card) return;
  const step = e.shiftKey ? 80 : 12;
  switch (e.key) {
    case "ArrowLeft":
      card.x -= step;
      break;
    case "ArrowRight":
      card.x += step;
      break;
    case "ArrowDown":
      card.y += step;
      break;
    case "ArrowUp":
      card.y -= step;
      break;
    default:
      return;
  }
  e.preventDefault();
  const el = header.closest(".card2");
  el.style.left = card.x + "px";
  el.style.top = card.y + "px";
  const bounds = header.getBoundingClientRect(),
    paper = $(".paper").getBoundingClientRect();
  if (bounds.right > paper.right) camera.x -= bounds.right - paper.right;
  if (bounds.left < paper.left) camera.x += paper.left - bounds.left;
  if (bounds.bottom > paper.bottom) camera.y -= bounds.bottom - paper.bottom;
  if (bounds.top < paper.top) camera.y += paper.top - bounds.top;
  paintBoard();
  save();
});
