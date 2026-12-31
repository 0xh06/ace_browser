"use strict";
const orbitTools = [
  ["orb-store", "ACE Store · thèmes et extensions", "extension"],
  ["orb-agent", "ACE Agent · actions confirmées", "spark"],
  ["orb-shield", "ACE Shield · bilan de la semaine", "private"],
  ["orb-gaming", "ACE Gaming · tableau de bord", "pulse"],
  ["orb-audio", "Égaliseur et volume de la page", "music"],
  ["orb-vision", "ACE Vision · analyser une image", "document"],
  ["orb-launcher", "Raccourcis de l’accueil", "edit"],
  ["orb-gate", "Windows Hello au démarrage", "lock"],
];
let profileGate = false,
  planSteps = [],
  samples = [];
const sceneNames = {
  dawn: "Aube",
  reef: "Récif",
  polar: "Polaire",
  ember: "Braise",
  void: "Éclipse",
};
function startOrbit(m) {
  profileGate = !!m.gate;
  if (!capture && m.interrupted && s.restore && s.tabs.length > 1)
    toast("Session récupérée · " + s.tabs.length + " onglets");
}
function orbitAppearance() {
  const space = s.spaceLooks?.[s.space];
  document.body.dataset.scene = Object.hasOwn(sceneNames, space) ? space : "";
  document.body.classList.toggle("tidy", !!s.compactHome);
  document.body.classList.toggle("quiet", !!s.quietMode);
  document.body.classList.toggle(
    "musicSky",
    !!s.musicSky &&
      s.tabs.some((t) => !t.private && t.playing) &&
      !active().private &&
      !savingEnergy(),
  );
}
function orbitSettings() {
  return (
    "<h2>Infinity</h2>" +
    btn("orb-launcher", "Raccourcis de l’accueil", "home") +
    btn("orb-store", "ACE Store", "extension") +
    btn("relay-cloud", "ACE Cloud et appareils", "sync") +
    setting("Accueil épuré", "compactHome", onOff) +
    setting("Rappels de l’agenda", "reminders", onOff) +
    setting("Inclure l’historique local", "memoryOptIn", onOff) +
    setting("Lire les réponses à voix haute", "voiceReply", onOff) +
    setting("Animation pendant la lecture", "musicSky", onOff) +
    setting("Onglets actifs par fenêtre", "maxAwake", {
      0: "Automatique",
      4: "4",
      8: "8",
      16: "16",
      32: "32",
    }) +
    btn("orb-gate", "Windows Hello au démarrage", "lock") +
    btn("orb-shield", "ACE Shield", "private")
  );
}
function orbitStore() {
  popup(
    "store",
    `<h2>ACE Store</h2><p>Choisis un décor pour l’espace ${esc(s.space)}.</p><div class="scene-grid">` +
      Object.entries(sceneNames)
        .map(
          ([k, n]) =>
            `<button data-do="orb-scene" data-val="${k}" data-scene="${k}" aria-pressed="${s.spaceLooks?.[s.space] === k}">${n}</button>`,
        )
        .join("") +
      miniButton("orb-default", "Fond global") +
      "</div>" +
      btn("desk-studio", "ACE Studio", "edit") +
      btn("desk-library", "Extensions intégrées", "extension") +
      btn("extensions", "Gérer mes extensions", "settings") +
      btn("orb-launcher", "Configurer l’accueil", "home"),
  );
}
function agentPanel() {
  popup(
    "agent",
    `<h2>ACE Agent</h2><p>Choisis jusqu’à cinq actions dans l’ordre proposé. Vérifie le plan avant de le lancer.</p><form id="agent-plan">` +
      Object.entries(agentOps)
        .map(
          ([key, [label]]) =>
            `<label class="row">${label}<input type="checkbox" value="${key}"></label>`,
        )
        .join("") +
      `<button class="primary">Vérifier le plan</button></form>`,
  );
}
const agentOps = {
  save: [
    "Enregistrer la fenêtre dans Workspaces",
    () => checkpoint("ACE Agent · " + new Date().toLocaleString()),
  ],
  pin: [
    "Ajouter la page à Infinity",
    () => {
      const t = active();
      if (safePage(t)) boardAdd("url", t.title, t.url);
    },
  ],
  sleep: ["Mettre les onglets inactifs en veille", () => suspendIdle(true)],
  clear: ["Vider le cache disque", () => send("empty-cache")],
  agenda: ["Afficher l’agenda", () => planner()],
};
function reviewPlan(steps) {
  if (!steps.length || !steps.every((k) => Object.hasOwn(agentOps, k))) return;
  if (
    (steps.includes("pin") && !safePage(active())) ||
    (steps.includes("save") && !normalPages().length)
  ) {
    toast("Ouvre une page standard.");
    return;
  }
  planSteps = steps.map((k) => ({ k, tab: s.active, url: active().url }));
  popup(
    "review",
    `<h2>Confirmer ces actions ?</h2><ol>${steps.map((k) => "<li>" + agentOps[k][0] + "</li>").join("")}</ol>` +
      btn("orb-confirm", "Lancer les actions", "forward") +
      btn("cancel", "Annuler", "stop"),
  );
}
function agentProposal(val) {
  if (
    !/^(enregistre|sauvegarde|ajoute|affiche|ouvre|mets|vide|save|open|show|clear|add|افتح|احفظ)/i.test(
      val,
    )
  )
    return false;
  const steps = Object.keys(agentOps).filter((k) =>
    ({
      save: /enregistre.*(session|fenêtre)|sauvegarde.*(session|fenêtre)|save.*(window|session)|احفظ الجلسة/i,
      pin: /ajoute.*(infinity|canvas)|add.*(infinity|canvas)/i,
      sleep: /veille|sleep/i,
      clear: /vide.*cache|clear.*cache/i,
      agenda: /agenda|planner|الأجندة/i,
    })[k].test(val),
  );
  if (!steps.length) return false;
  reviewPlan(steps);
  return true;
}
function assistantExtras() {
  return (
    btn("orb-agent", "Préparer des actions", "spark") +
    btn("orb-voice", "Dicter avec Windows", "music", "Win + H") +
    btn("orb-read", "Lire ou arrêter la lecture", "music") +
    btn("orb-vision", "Analyser une image", "document")
  );
}
function speakReply(text) {
  if (!window.speechSynthesis || !text) return toast("Aucune réponse à lire.");
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.slice(0, 4000));
  u.lang = s.language;
  const voice = speechSynthesis
    .getVoices()
    .find((x) => x.localService && x.lang.startsWith(s.language));
  if (!voice) return toast("Installe une voix Windows dans cette langue.");
  u.voice = voice;
  speechSynthesis.speak(u);
}
function performanceGraph(rows) {
  const visible = rows.filter((r) =>
    r.ids.some((id) => byId(id)?.private === active().private),
  );
  const bytes = visible.reduce((sum, r) => sum + r.bytes, 0),
    cpu = visible.reduce((sum, r) => sum + (r.cpu || 0), 0);
  if (!active().private) samples = [...samples, { bytes, cpu }].slice(-30);
  const data = active().private ? [{ bytes, cpu }] : samples;
  const max = Math.max(...data.map((x) => x.bytes), 1);
  return `<section class="meters"><b>${sizeLabel(bytes)}</b> · CPU ${cpu.toFixed(1)} %<div>${data.map((x) => `<i style="height:${Math.max(3, (x.bytes / max) * 100)}%" title="${sizeLabel(x.bytes)}"></i>`).join("")}</div><small>Mémoire des moteurs de rendu · ${data.length} relevés</small></section>`;
}
function enforceLimit() {
  if (!s || sessionLocked) return;
  const limit = s.oneBudget
    ? Math.min(
        onBattery ? 4 : 16,
        Math.max(
          3,
          Math.min(
            (navigator.deviceMemory || 4) * 2,
            navigator.hardwareConcurrency || 4,
          ),
        ),
      )
    : Number(s.maxAwake);
  if (!limit) return;
  const live = s.tabs.filter((t) => t.live && !t.asleep);
  let over = live.length - limit;
  if (over <= 0) return;
  for (const t of live.sort((a, b) => a.used - b.used)) {
    if (
      paneVisible(t.id) ||
      t.pin ||
      t.playing ||
      t.loading ||
      t.pdf ||
      t.progress != null ||
      Date.now() - t.used < 15000
    )
      continue;
    cmd("sleep", t);
    t.asleep = true;
    delete t.thumbnail;
    if (--over <= 0) break;
  }
  strip();
}
setInterval(enforceLimit, 12000);
function countBlock() {
  if (!s.weeklyShield || active().private) return;
  const day = Math.floor(Date.now() / 86400000);
  s.shieldWeek = (s.shieldWeek || []).filter((x) => x.day > day - 7);
  let row = s.shieldWeek.find((x) => x.day === day);
  if (row) row.n++;
  else s.shieldWeek.push({ day, n: 1 });
}
function reportWeek() {
  const day = Math.floor(Date.now() / 86400000);
  const data = Array.from(
    { length: 7 },
    (_, i) => s.shieldWeek?.find((x) => x.day === day - 6 + i)?.n || 0,
  );
  const max = Math.max(1, ...data);
  popup(
    "shield",
    "<h2>ACE Shield</h2>" +
      setting("Bilan des sept derniers jours", "weeklyShield", onOff) +
      (s.weeklyShield
        ? `<section class="meters"><b>${data.reduce((a, b) => a + b, 0)} blocages</b><div>${data.map((n) => `<i title="${n}" style="height:${Math.max(2, (100 * n) / max)}%"></i>`).join("")}</div><small>Jours UTC · du plus ancien à aujourd’hui</small></section>`
        : "<p>Sur activation, seuls les totaux quotidiens des requêtes bloquées en navigation standard sont conservés.</p>") +
      btn("hub-privacy", "Statistiques et listes de filtrage", "private") +
      btn("desk-security", "Données et confidentialité", "lock") +
      btn("hub-vault", "ACE Vault", "lock") +
      btn("passwords", "Mots de passe", "lock") +
      btn("hub-spaces", "Profils isolés", "space"),
  );
}
function audioPanel() {
  if (!web(active().url))
    return toast("Ouvre une page avec une vidéo ou de la musique.");
  popup(
    "mixer",
    `<h2>Son de cette page</h2><form id="sound-mix">${[
      ["volume", "Volume", 0, 100, 100],
      ["bass", "Graves", -10, 10, 0],
      ["high", "Aigus", -10, 10, 0],
    ]
      .map(
        ([k, n, min, max, v]) =>
          `<label class="row">${n}<input name="${k}" type="range" min="${min}" max="${max}" value="${active().mix?.[k] ?? v}"></label>`,
      )
      .join(
        "",
      )}<p>Les graves et aigus dépendent du lecteur et de l’origine du fichier.</p><button class="primary">Appliquer</button></form>` +
      btn("picture", "Vidéo flottante", "window") +
      btn("focus-mode", "Mode cinéma", "full"),
  );
}
function orbitAction(a, v) {
  if (!a.startsWith("orb-")) return false;
  if (active().private && !["orb-audio", "orb-gaming"].includes(a)) {
    toast("Ouvre un onglet standard.");
    return true;
  }
  switch (a) {
    case "orb-store":
      orbitStore();
      break;
    case "orb-scene":
    case "orb-default":
      s.spaceLooks = {
        ...s.spaceLooks,
        [s.space]: Object.hasOwn(sceneNames, v) ? v : "",
      };
      render();
      break;
    case "orb-gaming":
      popup(
        "gaming",
        "<h2>ACE Gaming</h2>" +
          boostOptions() +
          setting("Réduire les distractions", "quietMode", onOff) +
          btn("boost", "Processus et performances", "pulse") +
          btn("orb-audio", "Égaliseur et volume de la page", "music") +
          btn("hub-media", "Lecteurs multimédias", "music") +
          btn("hub-link", "Discord", "globe", "", "https://discord.com/app") +
          btn("hub-link", "Twitch", "globe", "", "https://www.twitch.tv/"),
      );
      break;
    case "orb-audio":
      audioPanel();
      break;
    case "orb-gate":
      popup(
        "gate",
        "<h2>Windows Hello</h2><p>ACE demandera Windows Hello avant d’afficher ce profil à chaque lancement. Ce verrou d’interface ne chiffre pas les fichiers du profil. Vérifie que tu peux utiliser Windows Hello avant de l’activer.</p>" +
          btn(
            "orb-authorize",
            profileGate ? "Désactiver le verrou" : "Activer le verrou",
            "lock",
          ) +
          btn("cancel", "Annuler", "stop"),
      );
      break;
    case "orb-authorize":
      send("profile-gate");
      break;
    case "orb-shield":
      reportWeek();
      break;
    case "orb-agent":
      agentPanel();
      break;
    case "orb-confirm": {
      const plan = planSteps;
      planSteps = [];
      if (
        !plan.length ||
        plan.some((x) => x.tab !== s.active || x.url !== active().url)
      )
        return true;
      for (const { k } of plan) agentOps[k][1]();
      break;
    }
    case "orb-read":
      if (window.speechSynthesis?.speaking) speechSynthesis.cancel();
      else speakReply(chatThread.findLast((x) => x.role === "bot")?.text);
      break;
    case "orb-voice":
      if (!$("#assistant-line input")) chatPanel();
      $("#assistant-line input")?.focus();
      toast("Appuie sur Windows + H pour dicter avec Windows.");
      break;
    case "orb-vision":
      popup(
        "vision",
        `<h2>ACE Vision</h2><p>Choisis une image ou une capture. Elle sera traitée par le modèle local gemma3:4b.</p><form id="vision"><input class="field" required maxlength="800" placeholder="Question" value="Décris cette image"><input type="file" accept="image/jpeg,image/png,image/webp" required><button class="primary">Analyser</button></form>` +
          btn("orb-model", "Télécharger gemma3:4b avec Ollama", "download"),
      );
      break;
    case "orb-model":
      send("model-install", { model: "gemma3:4b" });
      break;
    case "orb-launcher":
      popup(
        "launcher",
        `<h2>Accueil</h2><form id="launcher">${deskTools
          .filter(([id], i, list) => list.findIndex((x) => x[0] === id) === i)
          .map(
            ([id, title]) =>
              `<label class="row">${esc(title)}<input type="checkbox" value="${id}" ${(s.pinnedTools.length ? s.pinnedTools : ["desk-board", "inf-plan", "inf-memory"]).includes(id) ? "checked" : ""}></label>`,
          )
          .join(
            "",
          )}<button class="primary">Enregistrer jusqu’à cinq raccourcis</button></form>`,
      );
      break;
  }
  return true;
}
async function visionFile(file, question) {
  if (
    !file ||
    file.size > 12000000 ||
    !/^image\/(jpeg|png|webp)$/.test(file.type)
  )
    return toast("Image invalide ou trop grande.");
  const tab = s.active,
    request = ++chatRequest;
  try {
    const bitmap = await createImageBitmap(file),
      canvas = document.createElement("canvas"),
      z = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, bitmap.width * z);
    canvas.height = Math.max(1, bitmap.height * z);
    canvas
      .getContext("2d")
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    if (
      sessionLocked ||
      s.active !== tab ||
      active().private ||
      request !== chatRequest
    )
      return;
    chatThread.push({ role: "user", text: question });
    chatPanel();
    send("vision", {
      question,
      request,
      image: canvas.toDataURL("image/jpeg", 0.82).split(",")[1],
    });
  } catch {
    toast("Image illisible.");
  }
}
function orbitForm(f, val) {
  const checked = () =>
    [...f.querySelectorAll("input:checked")].map((x) => x.value);
  if (active().private && f.id !== "sound-mix") return false;
  switch (f.id) {
    case "launcher":
      s.pinnedTools = checked().slice(0, 5);
      dismiss();
      render();
      break;
    case "vision": {
      const file = f.querySelector('[type="file"]').files[0];
      dismiss();
      visionFile(file, val);
      break;
    }
    case "agent-plan": {
      const steps = checked();
      if (steps.length) reviewPlan(steps);
      break;
    }
    case "sound-mix":
      active().mix = Object.fromEntries(
        [...new FormData(f)].map(([k, n]) => [k, Number(n)]),
      );
      cmd("sound-mix", active(), active().mix);
      dismiss();
      break;
    default:
      return false;
  }
  return true;
}
function orbitEvent(m) {
  if (m.event === "profile-gate") {
    profileGate = m.enabled;
    toast(
      profileGate
        ? "Verrou au démarrage activé."
        : "Verrou au démarrage désactivé.",
    );
    return true;
  }
  if (m.event === "sound") {
    toast(
      m.ok
        ? "Réglages appliqués."
        : "Certains réglages sont indisponibles sur cette page.",
    );
    return true;
  }
  return false;
}
