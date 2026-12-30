"use strict";
const infinityTools = [
  ["desk-board", "ACE Infinity · tableau libre", "space"],
  ["inf-plan", "Agenda et rappels", "history"],
  ["inf-memory", "ACE Memory · recherche globale", "search"],
  ["inf-archive", "Enregistrer hors connexion", "download"],
  ["inf-library", "Bibliothèque hors connexion", "document"],
  ["inf-routines", "ACE Automations · routines", "spark"],
  ["inf-research", "ACE Research · comparer des sources", "search"],
];
const camera = { x: 0, y: 0, z: 1 };
let boardSaveTimer;
function queueBoardSave() {
  clearTimeout(boardSaveTimer);
  boardSaveTimer = setTimeout(() => {
    if (!sessionLocked) save();
  }, 350);
}
function infinityHome() {
  const defaults = ["desk-board", "inf-plan", "inf-memory"];
  return (s.pinnedTools.length ? s.pinnedTools : defaults)
    .map((id) => {
      const tool = deskTools.find((t) => t[0] === id);
      if (!tool) return "";
      return `<button data-do="${id}">${icon(tool[2])}${esc({ "desk-board": "Infinity", "inf-plan": "Agenda", "inf-memory": "Memory" }[id] || tool[1].split(" · ")[0])}</button>`;
    })
    .join("");
}
function miniButton(action, label, title = "") {
  return `<button data-do="${action}" title="${esc(title || label)}">${esc(label)}</button>`;
}
function boardControls() {
  return (
    miniButton("inf-less", "−", "Zoom arrière") +
    miniButton("inf-fit", "100 %", "Cadrer toutes les cartes") +
    miniButton("inf-more", "+", "Zoom avant") +
    miniButton("inf-center", "⌂", "Revenir à l’origine") +
    miniButton("relay-live", "Live") +
    miniButton("inf-plan", "Agenda")
  );
}
function paintBoard() {
  const el = $(".surface");
  if (!el) return;
  if (!s.board.length) Object.assign(camera, { x: 0, y: 0, z: 1 });
  el.style.transform = `translate(${camera.x}px,${camera.y}px) scale(${camera.z})`;
  const paper = $(".paper");
  paper.style.backgroundPosition = `${camera.x}px ${camera.y}px`;
  paper.style.backgroundSize = `${24 * camera.z}px ${24 * camera.z}px`;
  $(".boardbar [data-do=inf-fit]").textContent =
    Math.round(camera.z * 100) + " %";
  layout();
}
function zoomBoard(mult, x, y) {
  const paper = $(".paper");
  if (!paper) return;
  x ??= paper.clientWidth / 2;
  y ??= paper.clientHeight / 2;
  const z = Math.min(2.5, Math.max(0.16, camera.z * mult));
  camera.x = x - ((x - camera.x) * z) / camera.z;
  camera.y = y - ((y - camera.y) * z) / camera.z;
  camera.z = z;
  paintBoard();
}
function fitBoard() {
  const p = $(".paper");
  if (!p) return;
  const xs = s.board.map((c) => c.x),
    ys = s.board.map((c) => c.y);
  if (!xs.length) Object.assign(camera, { x: 0, y: 0, z: 1 });
  else {
    const left = Math.min(...xs),
      top = Math.min(...ys),
      w = Math.max(...xs) - left + 288,
      h = Math.max(...ys) - top + 222;
    const z = Math.max(
      0.05,
      Math.min(1, (p.clientWidth - 50) / w, (p.clientHeight - 50) / h),
    );
    Object.assign(camera, {
      x: (p.clientWidth - w * z) / 2 - left * z,
      y: (p.clientHeight - h * z) / 2 - top * z,
      z,
    });
  }
  paintBoard();
}
function placeCard(n) {
  const p = $(".paper");
  const cols = Math.max(
    1,
    Math.floor((p?.clientWidth || 960) / camera.z / 308),
  );
  const rows = Math.max(
    1,
    Math.floor((p?.clientHeight || 740) / camera.z / 246),
  );
  const i = n % (rows * cols),
    offset = 16 * (Math.floor(n / (rows * cols)) % 6);
  return {
    x: Math.round((24 - camera.x) / camera.z + (i % cols) * 308 + offset),
    y: Math.round(
      (24 - camera.y) / camera.z + Math.floor(i / cols) * 246 + offset,
    ),
  };
}
function dragCard(e, grip) {
  const c = s.board.find((x) => x.id === grip.dataset.move);
  if (!c || e.button !== 0) return;
  const { x, y } = c;
  grip.setPointerCapture(e.pointerId);
  const refresh = perFrame(layout);
  grip.onpointermove = (ev) => {
    c.x = Math.round(x + (ev.clientX - e.clientX) / camera.z);
    c.y = Math.round(y + (ev.clientY - e.clientY) / camera.z);
    Object.assign(grip.parentElement.style, {
      left: c.x + "px",
      top: c.y + "px",
    });
    refresh();
  };
  grip.onlostpointercapture = () => {
    grip.onpointermove = null;
    save();
  };
}
document.addEventListener("pointerdown", (e) => {
  const p = e.target.closest(".paper");
  if (
    !p ||
    !s.board.length ||
    e.target.closest(".card2,button") ||
    e.button !== 0
  )
    return;
  const { x, y } = camera;
  p.setPointerCapture(e.pointerId);
  const refresh = perFrame(() => {
    if (p.isConnected) paintBoard();
  });
  p.onpointermove = (ev) => {
    camera.x = x + ev.clientX - e.clientX;
    camera.y = y + ev.clientY - e.clientY;
    refresh();
  };
  p.onlostpointercapture = () => {
    p.onpointermove = null;
  };
});
document.addEventListener(
  "wheel",
  (e) => {
    const p = e.target.closest(".paper");
    if (!p || !s.board.length || (!e.ctrlKey && e.target.closest(".card2")))
      return;
    e.preventDefault();
    const r = p.getBoundingClientRect();
    if (e.ctrlKey)
      zoomBoard(Math.exp(-e.deltaY * 0.002), e.clientX - r.x, e.clientY - r.y);
    else {
      camera.x -= e.shiftKey ? e.deltaY : e.deltaX;
      camera.y -= e.shiftKey ? 0 : e.deltaY;
      paintBoard();
    }
  },
  { passive: false },
);
function cardTools(c) {
  const label =
    c.kind === "note"
      ? c.preview
        ? "Éditer"
        : "Aperçu"
      : c.kind === "pdf"
        ? "Annoter"
        : c.kind === "url" && canvasViews.has(c.id)
          ? "Pause"
          : "";
  return label
    ? `<button data-do="inf-card" data-val="${esc(c.id)}">${label}</button>`
    : "";
}
function markdownText(value) {
  return esc(value)
    .split("\n")
    .map((line) => {
      const t = line
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/^[-*] /, "• ");
      return t.startsWith("# ") ? `<h3>${t.slice(2)}</h3>` : t;
    })
    .join("<br>");
}
function markdownCard(c) {
  return '<div class="mdtext">' + markdownText(c.text) + "</div>";
}
function pdfCard(c) {
  return (
    btn("desk-openfile", c.text, "document", "", c.id) +
    '<div class="mdtext">' +
    (c.annotations || [])
      .map((a) => `<p><b>p. ${Number(a.page)}</b> ${esc(a.text)}</p>`)
      .join("") +
    "</div>"
  );
}
function annotate(c) {
  popup(
    "annotation",
    `<h2>${esc(c.text)}</h2><p>Notes de page conservées sur ce tableau. Le PDF original reste intact.</p><form id="pdf-note" data-card="${esc(c.id)}"><input class="field" type="number" name="page" min="1" max="99999" required placeholder="Page"><textarea class="field" maxlength="500" name="note" placeholder="Annotation" required></textarea><button class="primary">Ajouter</button></form>` +
      (c.annotations || [])
        .map((a, i) =>
          btn(
            "inf-unannotate",
            `p. ${a.page} · ${a.text}`,
            "trash",
            "",
            c.id + ":" + i,
          ),
        )
        .join(""),
  );
}
function planner() {
  const rows = [...s.tasks].sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      (a.due || Infinity) - (b.due || Infinity),
  );
  popup(
    "agenda",
    `<h2>Agenda</h2><form id="new-task"><input class="field" required maxlength="180" placeholder="Quelle est la prochaine étape ?"><label class="row">Rappel<input class="field" type="datetime-local" name="due"></label><button class="primary">Ajouter</button></form><p class="muted">Les rappels s’affichent dans ACE quand la fenêtre principale est ouverte.</p>` +
      rows
        .map(
          (t) =>
            `<div class="hub-row">${btn("inf-done", (t.done ? "✓ " : "○ ") + t.text, t.done ? "check" : "history", t.due ? new Date(t.due).toLocaleString(s.language) : "", t.id)}${btn("inf-delete-task", "Supprimer", "trash", "", t.id)}</div>`,
        )
        .join(""),
  );
}
function remind() {
  if (
    !s ||
    capture ||
    sessionLocked ||
    active().private ||
    !s.reminders ||
    windowIds[0] !== windowId
  )
    return;
  const t = s.tasks.find(
    (x) => !x.done && !x.notified && x.due && x.due <= Date.now(),
  );
  if (t) {
    t.notified = true;
    save();
    toast("Agenda · " + t.text);
  }
}
setInterval(remind, 15000);
function memoryRows(q, only = false) {
  const rows = s.library.map((x) => [
    "inf-read",
    x.title,
    x.text,
    "Hors connexion",
    x.id,
  ]);
  if (!only) {
    for (const x of s.notes)
      rows.push(["inf-show-note", x.text, x.quote || "", "Notes", x.id]);
    for (const x of s.board)
      if (x.kind !== "image")
        rows.push([
          "inf-locate",
          x.text,
          (x.annotations || []).map((a) => a.text).join(" "),
          "Infinity",
          x.id,
        ]);
    for (const x of s.tasks) rows.push(["inf-plan", x.text, "", "Agenda", ""]);
    for (const x of s.projects)
      rows.push([
        "desk-restore",
        x.name,
        x.pages.map((p) => p.title).join(" "),
        "Workspaces",
        x.id,
      ]);
    for (const x of s.bookmarks.filter(safePage))
      rows.push(["hub-link", x.title, x.url, "Favoris", x.url]);
    if (s.memoryOptIn)
      for (const x of s.history.filter(safePage))
        rows.push(["hub-link", x.title, x.url, "Historique", x.url]);
  }
  const norm = (x) => x.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const parts = norm(q).split(/\s+/).filter(Boolean);
  return (
    rows
      .filter((r) => {
        const key = norm(r[1] + " " + r[2]);
        return parts.every((k) => key.includes(k));
      })
      .slice(0, 60)
      .map((r) => btn(r[0], String(r[1]).slice(0, 100), "document", r[3], r[4]))
      .join("") || "<p>Aucun résultat.</p>"
  );
}
function memory(only) {
  popup(
    "memory",
    `<h2>${only ? "Bibliothèque hors connexion" : "ACE Memory"}</h2><input id="recall" class="field" placeholder="Rechercher" data-only="${only}">${only ? "" : setting("Inclure l’historique local", "memoryOptIn", onOff)}<div id="matches">${memoryRows("", only)}</div>`,
  );
}
document.addEventListener("input", (e) => {
  if (e.target.id === "recall")
    $("#matches").innerHTML = memoryRows(
      e.target.value,
      e.target.dataset.only === "true",
    );
});
function routines() {
  popup(
    "routines",
    `<h2>ACE Automations</h2><p>Crée une routine avec les pages standard de cette fenêtre. Tu pourras la relancer dans une fenêtre séparée.</p><form id="new-routine"><input class="field" required maxlength="50" placeholder="Nom de la routine"><label class="row">Après l’ouverture<select name="next"><option value="">Aucune action</option><option value="inf-plan">Agenda</option><option value="desk-ai">ACE AI</option><option value="desk-time">Timeline</option></select></label><button class="primary">Mémoriser ces pages</button></form>` +
      s.routines
        .map(
          (x) =>
            `<div class="hub-row">${btn("inf-run", x.name, "forward", x.pages.length + " pages", x.id)}${btn("inf-delete-routine", "Supprimer", "trash", "", x.id)}</div>`,
        )
        .join(""),
  );
}
function infinityForm(f, val) {
  if (!["pdf-note", "new-task", "new-routine"].includes(f.id)) return false;
  if (active().private) return true;
  if (f.id === "pdf-note") {
    const c = s.board.find((x) => x.id === f.dataset.card && x.kind === "pdf");
    if (c && f.elements.note.value.trim()) {
      c.annotations = [
        { page: Number(val), text: f.elements.note.value.trim() },
        ...(c.annotations || []),
      ].slice(0, 80);
      dismiss();
      render();
    }
  } else if (val && f.id === "new-task") {
    s.tasks.unshift({
      id: newItemId(),
      text: val,
      done: false,
      due: Date.parse(f.elements.due.value) || 0,
    });
    save();
    planner();
  } else if (val) {
    const pages = normalPages().slice(0, 20);
    if (!pages.length) {
      toast("Ouvre au moins une page standard.");
      return true;
    }
    s.routines.unshift({
      id: newItemId(),
      name: val,
      pages,
      next: f.elements.next.value,
    });
    save();
    routines();
  }
  return true;
}
function infinityAction(a, v) {
  if (!a.startsWith("inf-")) return false;
  if (active().private) {
    toast("Ouvre un onglet standard.");
    return true;
  }
  const c = s.board.find((x) => x.id === v),
    item = s.library.find((x) => x.id === v),
    task = s.tasks.find((x) => x.id === v),
    routine = s.routines.find((x) => x.id === v);
  switch (a) {
    case "inf-example":
      if (!s.board.length) {
        const notes = [
          "# Carnet de voyage\n**Étape 1**\n- Choisir un trajet\n- Repérer les sentiers\n- Préparer le sac",
          "# À emporter\n- Carte hors connexion\n- Gourde et lampe\n- Appareil photo",
          "# Budget\n**Transport** 48 €\n**Refuge** 36 €\n**Repas** 18 €",
        ];
        Object.assign(camera, { x: 0, y: 0, z: 1 });
        s.board = notes.map((text, i) => ({
          id: newItemId(),
          kind: "note",
          text,
          url: "",
          preview: true,
          x: 26 + 310 * i,
          y: 30 + (i % 2) * 40,
        }));
        render();
        fitBoard();
      }
      break;
    case "inf-less":
      zoomBoard(0.8);
      break;
    case "inf-more":
      zoomBoard(1.25);
      break;
    case "inf-center":
      Object.assign(camera, { x: 0, y: 0, z: 1 });
      paintBoard();
      break;
    case "inf-fit":
      fitBoard();
      break;
    case "inf-card":
      if (c?.kind === "pdf") annotate(c);
      else if (c?.kind === "note") {
        c.preview = !c.preview;
        render();
      } else if (canvasViews.has(v)) {
        send("drop", { id: canvasViews.get(v) });
        canvasViews.delete(v);
        render(false);
      }
      break;
    case "inf-unannotate": {
      const [id, i] = v.split(":"),
        pdf = s.board.find((x) => x.id === id);
      if (pdf?.annotations) {
        pdf.annotations.splice(+i, 1);
        render();
        annotate(pdf);
      }
      break;
    }
    case "inf-plan":
      planner();
      break;
    case "inf-done":
      if (task) {
        task.done = !task.done;
        save();
      }
      planner();
      break;
    case "inf-delete-task":
      s.tasks = s.tasks.filter((x) => x.id !== v);
      save();
      planner();
      break;
    case "inf-memory":
      memory(false);
      break;
    case "inf-library":
      memory(true);
      break;
    case "inf-research":
      askTabs();
      break;
    case "inf-archive":
      if (safePage(active())) cmd("archive", active(), { url: active().url });
      else toast("Ouvre une page web.");
      break;
    case "inf-read":
      if (item)
        popup(
          "offline",
          "<h2>" +
            esc(item.title) +
            "</h2>" +
            btn("hub-link", item.url, "globe", "", item.url) +
            btn("inf-erase", "Supprimer cette copie", "trash", "", item.id) +
            '<article class="mdtext">' +
            esc(item.text) +
            "</article>",
        );
      break;
    case "inf-erase":
      s.library = s.library.filter((x) => x.id !== v);
      save();
      memory(true);
      break;
    case "inf-show-note": {
      const n = s.notes.find((x) => x.id === v);
      if (n) popup("saved-note", "<h2>Note</h2>" + markdownCard(n));
      break;
    }
    case "inf-locate":
      if (c) {
        show("canvas");
        Object.assign(camera, { x: 30 - c.x, y: 30 - c.y, z: 1 });
        paintBoard();
      }
      break;
    case "inf-routines":
      routines();
      break;
    case "inf-delete-routine":
      s.routines = s.routines.filter((x) => x.id !== v);
      save();
      routines();
      break;
    case "inf-run":
      if (routine)
        popup(
          "run",
          "<h2>" +
            esc(routine.name) +
            "</h2>" +
            routine.pages.map((x) => "<p>" + esc(x.url) + "</p>").join("") +
            btn("inf-confirm", "Ouvrir ces pages", "window", "", v) +
            btn("cancel", "Annuler", "stop"),
        );
      break;
    case "inf-confirm":
      if (routine && validRows(routine.pages)) {
        send("restore-group", { groups: [routine.pages], after: routine.next });
      }
      break;
  }
  return true;
}
function infinityEvent(m) {
  if (m.event !== "archive") return false;
  const t = byId(m.id);
  if (!safePage(t) || t.url !== m.url || active().private) return true;
  if (!m.text?.trim()) {
    toast("Aucun texte disponible.");
    return true;
  }
  if (s.library.length >= 30 && !s.library.some((x) => x.url === m.url)) {
    toast("Supprime une copie avant d’en ajouter.");
    return true;
  }
  s.library = [
    {
      id: newItemId(),
      time: Date.now(),
      title: t.title,
      url: t.url,
      text: m.text.slice(0, 80000),
    },
    ...s.library.filter((x) => x.url !== t.url),
  ];
  save();
  toast("Texte enregistré hors connexion.");
  return true;
}
