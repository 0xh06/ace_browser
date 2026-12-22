const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  target,
  restore,
  fresh,
  closeTab,
  snapshot,
  remember,
  quickSites,
} = require("../ui/model.js");
const { JSDOM } = require("jsdom");
const read = (name) => require("fs").readFileSync(name, "utf8");
function ui(t, initial = {}, braveApi = false, updates = false, profiles) {
  const messages = [];
  const html = read("ui/index.html")
    .replace("<!--MARK-->", read("assets/mark.svg"))
    .replace("/*SHORTCUTS*/", () => read("ui/shortcuts.js"))
    .replace("/*MODEL*/", () => read("ui/model.js"))
    .replace("/*SEARCH*/", () => read("ui/search.js"))
    .replace("/*FEATURES*/", () => read("ui/features.js"))
    .replace("/*WORKSPACE*/", () => read("ui/workspace.js"))
    .replace("/*UPDATES*/", () => read("ui/updates.js"))
    .replace("/*APP*/", () => read("ui/app.js"));
  const { window: w } = new JSDOM(html, {
    runScripts: "dangerously",
    beforeParse(w) {
      w.ipc = { postMessage: (m) => messages.push(JSON.parse(m)) };
      w.matchMedia = () => ({ matches: false });
      w.ResizeObserver = class {
        observe() {}
      };
      w.HTMLElement.prototype.scrollIntoView = () => {};
    },
  });
  t.after(() => w.close());
  w.aceReceive({ event: "init", state: initial, braveApi, updates, profiles });
  return {
    w,
    messages,
    last: () => messages.findLast((m) => m.action === "save")?.state,
    $: (x) => w.document.querySelector(x),
  };
}
test("Adresse complète et chemin", () =>
  assert.equal(target("example.com/docs"), "https://example.com/docs"));
test("Hôte local avec port", () =>
  assert.equal(target("localhost:1234/page"), "http://localhost:1234/page"));
test("Recherche encodée", () =>
  assert.equal(
    target("a + b", "bing"),
    "https://www.bing.com/search?q=a%20%2B%20b",
  ));
test("Le dernier onglet fermé laisse une seule page vierge", () => {
  const s = restore();
  closeTab(s, s.active, [], 42);
  assert.equal(s.tabs.length, 1);
  assert.equal(s.active, 42);
});
test("Ni session, ni historique, ni réouverture des onglets privés", () => {
  const s = restore(),
    closed = [];
  const tab = { ...fresh(2, s.space, true), url: "https://example.com/" };
  s.tabs.push(tab);
  remember(s, tab);
  assert.equal(snapshot(s).tabs.length, 1);
  assert.deepEqual(s.history, []);
  closeTab(s, 2, closed, 3);
  assert.deepEqual(closed, []);
});
test("Les pages en chargement sont relancées à la réouverture", (t) => {
  const { w, messages } = ui(t);
  w.navigate("example.org");
  w.act("close");
  w.act("reopen");
  assert.equal(messages.filter((m) => m.action === "open").length, 2);
});
test("Raccourcis privés et fenêtres enfants restent privés", (t) => {
  const { w, messages, last, $ } = ui(t, {
    shortcuts: [["Exemple", "https://example.com/"]],
  });
  w.act("private");
  $(".shortcut").click();
  const first = messages.find((m) => m.action === "open");
  assert.equal(first.private, true);
  w.aceReceive({ event: "popup", id: first.id, url: "https://example.org/" });
  assert.equal(messages.findLast((m) => m.action === "open").private, true);
  assert.equal(last().tabs.length, 1);
});
test("Thème système et disposition appliqués immédiatement", (t) => {
  const { w, $, last } = ui(t);
  w.act("settings");
  const vert = $("[data-pref=vertical_tabs]");
  vert.value = "false";
  vert.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert.ok($("body").classList.contains("horizontal"));
  assert.equal(last().theme, "automatic");
  assert.equal(last().vertical_tabs, false);
});
test("Restauration et épingles", () => {
  let s = restore();
  s.restore = false;
  s.tabs.push({ ...fresh(3, s.space), pin: true, url: "https://example.com/" });
  assert.equal(snapshot(s).tabs.length, 1);
  assert.equal(restore(snapshot(s)).active, 3);
});
test("Dédoublonnage et limite de 300 visites", () => {
  const s = restore();
  for (let i = 0; i < 350; i++)
    remember(s, { url: "https://example.com/" + i });
  remember(s, { url: "https://example.com/100" });
  assert.equal(s.history.length, 300);
  assert.equal(s.history[0].url, "https://example.com/100");
  assert.equal(s.history.filter((h) => h.url.endsWith("/100")).length, 1);
});
test("Vue partagée avec deux sites", (t) => {
  const { w, messages } = ui(t);
  w.navigate("example.com");
  w.act("new");
  w.navigate("example.org");
  w.act("pair", 1);
  assert.equal(messages.findLast((m) => m.action === "layout").panes.length, 2);
});
test("Un titre est affiché en texte", (t) => {
  const { w, $ } = ui(t);
  w.aceReceive({ event: "title", id: 1, title: "<b>test</b>" });
  assert.equal($(".tab span").textContent, "<b>test</b>");
  assert.equal($(".tab b"), null);
});
test("Commandes et favoris", (t) => {
  const { w, last, $ } = ui(t);
  w.navigate("example.com");
  w.act("star");
  assert.equal(last().bookmarks.length, 1);
  w.act("palette");
  assert.ok($("#commands").children.length > 5);
});
test("Le volet sélectionné pilote l'adresse en vue partagée", (t) => {
  const { w, $ } = ui(t);
  w.navigate("example.com");
  w.act("new");
  w.navigate("example.org");
  w.act("pair", 1);
  w.aceReceive({ event: "focused", id: 1 });
  assert.equal($("#address").value, "https://example.com/");
  assert.equal(w.document.querySelectorAll(".pane").length, 2);
});
test("L'adresse affichée suit les redirections", (t) => {
  const { w, $ } = ui(t);
  w.navigate("example.com");
  w.aceReceive({
    event: "location",
    id: 1,
    url: "https://example.org/docs",
    back: true,
    forward: false,
  });
  assert.equal($("#address").value, "https://example.org/docs");
  assert.equal($("[data-do=back]").disabled, false);
});
test("Un espace ne montre que ses onglets", (t) => {
  const { w, $ } = ui(t, { spaces: ["Personnel", "Travail"] });
  w.navigate("example.org");
  w.act("space", 1);
  assert.equal($("#address").value, "");
  w.act("space", 0);
  assert.equal($("#address").value, "https://example.org/");
});
test("Plein écran et clavier", (t) => {
  const { w, messages } = ui(t);
  w.shortcut(122, false);
  assert.equal(messages.at(-1).action, "fullscreen");
  w.shortcut(75, false);
  assert.ok(w.document.querySelector("#commands"));
});
test("Adresses IP locales sans protocole", () => {
  assert.equal(
    target("192.168.1.10:8080/docs"),
    "http://192.168.1.10:8080/docs",
  );
  assert.equal(target("::1"), "http://[::1]/");
});

function type(w, input, value) {
  input.focus();
  input.value = value;
  input.dispatchEvent(new w.Event("input", { bubbles: true }));
}
function submit(w, form) {
  form.dispatchEvent(
    new w.Event("submit", { bubbles: true, cancelable: true }),
  );
}
const delay = () => new Promise((r) => setTimeout(r, 375));

test("Brave par défaut et respect des préférences existantes", () => {
  assert.equal(restore().search_engine, "brave");
  assert.equal(
    restore({ search_engine: "duckduckgo" }).search_engine,
    "duckduckgo",
  );
  assert.equal(restore({ search_engine: "unknown" }).search_engine, "brave");
  assert.equal(
    target(" été & + "),
    "https://search.brave.com/search?q=%C3%A9t%C3%A9%20%26%20%2B",
  );
  assert.equal(
    target("a=b", "startpage"),
    "https://www.startpage.com/sp/search?query=a%3Db",
  );
  assert.equal(target("example.org", "startpage"), "https://example.org/");
});
test("Sélecteur de moteur, saisie et recherche depuis l'accueil", (t) => {
  const { w, $, last, messages } = ui(t);
  type(w, $("#search input"), "pomme");
  $("[data-do=engines]").click();
  assert.equal(w.document.querySelectorAll("[data-do=engine]").length, 5);
  $("[data-do=engine][data-val=startpage]").click();
  assert.equal(last().search_engine, "startpage");
  assert.equal($("#search input").value, "pomme");
  submit(w, $("#search"));
  assert.equal(
    messages.find((m) => m.action === "open").url,
    "https://www.startpage.com/sp/search?query=pomme",
  );
});
test("Adresses, identifiants et liens internes exclus des suggestions réseau", () => {
  const { canSuggest } = require("../ui/model.js");
  for (const q of [
    "a",
    "192.168.1.1",
    "localhost",
    "http://abc.fr",
    "abc@abc.fr",
    "ace://settings",
    "example.org",
    "123456",
    "a".repeat(101),
  ])
    assert.equal(canSuggest(q), false);
  assert.equal(canSuggest("météo à Paris"), true);
});
test("Suggestions locales dédoublonnées au clavier sans appel réseau", async (t) => {
  const h = { title: "Exemple", url: "https://example.org/" };
  const { w, $, messages } = ui(t, { history: [h], bookmarks: [h] });
  type(w, $("#address"), "exemple");
  assert.equal($("#dialog").children.length, 1);
  await delay();
  assert.ok(!messages.some((m) => m.action === "suggest"));
  for (const key of ["ArrowDown", "Enter"])
    $("#address").dispatchEvent(
      new w.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    );
  assert.equal(messages.find((m) => m.action === "open").url, h.url);
});
test("Réponses tardives ignorées et suggestions en ligne recherchées comme texte", async (t) => {
  const { w, $, messages } = ui(t, {
    suggestions: "online",
    search_engine: "google",
  });
  const input = $("#search input");
  type(w, input, "pari");
  type(w, input, "paris");
  await delay();
  const requests = messages.filter((m) => m.action === "suggest");
  assert.equal(requests.length, 1);
  assert.equal(requests[0].query, "paris");
  const reply = {
    ...requests[0],
    event: "suggestions",
    items: ["paris", "example.org", "<b>Paris</b>"],
  };
  w.aceReceive(reply);
  assert.equal($("#dialog").children.length, 2);
  assert.equal($("#dialog b"), null);
  type(w, input, "paris fr");
  w.aceReceive(reply);
  assert.ok($("#overlay").hidden);
  await delay();
  w.aceReceive({
    ...reply,
    request: messages.findLast((m) => m.action === "suggest").request,
  });
  $('#dialog button[data-val="example.org"]').click();
  assert.equal(
    messages.find((m) => m.action === "open").url,
    "https://www.google.com/search?q=example.org",
  );
});
test("Les onglets privés n'affichent et n'envoient aucune suggestion", async (t) => {
  const { w, $, messages } = ui(t, {
    suggestions: "online",
    history: [{ title: "Paris", url: "https://example.org/" }],
  });
  type(w, $("#address"), "paris");
  w.act("private");
  type(w, $("#search input"), "paris");
  await delay();
  assert.ok($("#overlay").hidden);
  assert.ok(!messages.some((m) => m.action === "suggest"));
});
test("Suggestions coupées dans les paramètres", async (t) => {
  const { w, $, messages, last } = ui(t, {
    suggestions: "online",
    history: [{ title: "Paris", url: "https://example.org/" }],
  });
  w.act("settings");
  const menu = $("[data-pref=suggestions]");
  menu.value = "off";
  menu.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert.equal(last().suggestions, "off");
  type(w, $("#address"), "paris");
  await delay();
  assert.ok($("#overlay").hidden);
  assert.ok(!messages.some((m) => m.action === "suggest"));
});
test("ACE Search sans clé ouvre Brave et propose les cinq moteurs", (t) => {
  const { w, $, messages } = ui(t);
  w.navigate("ace://search");
  assert.equal(w.document.querySelectorAll(".providers button").length, 5);
  type(w, $("#ace-search input"), "mon test");
  submit(w, $("#ace-search"));
  assert.equal(
    messages.find((m) => m.action === "open").url,
    target("mon test"),
  );
  assert.ok(!messages.some((m) => m.action === "search"));
});
test("ACE Search affiche le dernier résultat, garde les résultats hors session et gère les erreurs", (t) => {
  const { w, $, messages, last } = ui(t, { search_engine: "ace" }, true);
  w.navigate("premier essai");
  const first = messages.find((m) => m.action === "search");
  w.navigate("nouvel essai");
  const second = messages.findLast((m) => m.action === "search");
  const items = [
    {
      url: "https://example.org/",
      title: "<i>Titre</i>",
      description: "Contenu",
    },
    { url: "file:///abc", title: "ignoré" },
  ];
  w.aceReceive({ ...first, event: "results", items });
  assert.equal($(".hit"), null);
  w.aceReceive({ ...second, event: "results", items });
  assert.equal($("#hits").children.length, 1);
  assert.equal($(".hit strong").textContent, "<i>Titre</i>");
  w.act("pin", 1);
  assert.doesNotMatch(JSON.stringify(last()), /nouvel essai|Contenu/);
  w.navigate("troisième essai");
  w.aceReceive({
    ...messages.findLast((m) => m.action === "search"),
    event: "results",
    items: null,
  });
  $("[data-do=fallback]").click();
  assert.equal(
    messages.find((m) => m.action === "open").url,
    target("troisième essai"),
  );
});

test("Aucun site imposé, migration des anciens raccourcis et conservation des choix", () => {
  assert.deepEqual(quickSites(restore()), []);
  const personal = ["Mon projet", "https://example.net/docs"];
  const old = ["GitHub", "https://github.com/"];
  const state = restore({ shortcuts: [old, personal] });
  assert.deepEqual(quickSites(state), [personal]);
  assert.deepEqual(
    quickSites(restore({ shortcuts: [old], autoShortcuts: true })),
    [old],
  );
});
test("Six sites maximum, fréquence puis récence, sans chemins ni visites privées", () => {
  const s = restore();
  for (let i = 0; i < 8; i++)
    remember(s, { url: "https://site" + i + ".example/page" });
  remember(s, { url: "https://site0.example/page" });
  remember(s, { url: "https://site0.example/autre?x=1" });
  remember(s, { url: "https://secret.example/private", private: true });
  assert.equal(quickSites(s).length, 6);
  assert.deepEqual(quickSites(s)[0], [
    "site0.example",
    "https://site0.example/",
  ]);
  assert.equal(quickSites(s)[1][0], "site7.example");
  assert.deepEqual(quickSites(s, true), []);
  assert.equal(
    quickSites(s).some(([name]) => name === "secret.example"),
    false,
  );
  s.history[0].time = 1;
  assert.equal(quickSites(s)[0][0], "site0.example");
  s.autoShortcuts = false;
  assert.deepEqual(quickSites(s), []);
});
test("Icônes locales, navigation, réouverture et suppression de l’historique", (t) => {
  const { w, $, last } = ui(t);
  assert.equal($(".shortcut"), null);
  const url = "https://example.org/docs",
    icon = "data:image/png;base64,AAAA";
  w.navigate(url);
  w.aceReceive({ event: "finish", id: 1, url });
  const history = last().history;
  w.aceReceive({ event: "icon", url: "https://wrong.example/", id: 1, icon });
  assert.deepEqual(last().siteIcons, {});
  w.aceReceive({ event: "icon", id: 1, url, icon });
  w.act("new");
  assert.equal($(".shortcut img").src, icon);
  // SQLite retains history across saves where only the tab or icon changed.
  const reloaded = ui(t, { ...last(), history });
  assert.equal(reloaded.$(".shortcut img").src, icon);
  $(".shortcut").click();
  assert.equal($("#address").value, "https://example.org/");
  w.act("confirm");
  w.act("new");
  assert.equal($(".shortcut"), null);
  assert.deepEqual(last().siteIcons, {});
});
test("Une seule épingle manuelle suffit et l’automatisation peut être coupée", (t) => {
  const { w, $, last } = ui(t);
  w.act("custom");
  $(".pin-row input[type=url]").value = "https://example.org/path";
  $("[name=automatic]").checked = false;
  submit(w, $("#dialog form"));
  assert.equal(last().autoShortcuts, false);
  assert.equal($(".shortcut span").textContent, "example.org");
  assert.equal($(".shortcut").dataset.val, "https://example.org/path");
  assert.equal(last().shortcuts.length, 1);
});

test("Mise à jour au démarrage, notification et redémarrage confirmé", (t) => {
  const { w, $, messages } = ui(t, {}, false, true);
  assert.equal(messages.filter((m) => m.action === "update-check").length, 1);
  w.aceReceive({ event: "update", status: "ready", version: "0.5.0" });
  assert.equal($("#update-banner").hidden, false);
  assert.match($("#update-banner").textContent, /0\.5\.0/);
  $("#update-banner button").click();
  assert.ok(!messages.some((m) => m.action === "update-restart"));
  $("[data-do=update-confirm]").click();
  assert.equal(messages.at(-1).action, "update-restart");
});
test("Vérification manuelle indépendante du mode automatique", (t) => {
  const { w, $, messages, last } = ui(t, { auto_updates: false }, false, true);
  assert.ok(!messages.some((m) => m.action === "update-check"));
  w.act("about");
  $("[data-do=update-check]").click();
  assert.equal(messages.at(-1).manual, true);
  w.aceReceive({ event: "update", status: "error" });
  assert.match($("#update-panel").textContent, /impossible/);
  const sel = $("[data-pref=auto_updates]");
  sel.value = "true";
  sel.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert.equal(last().auto_updates, true);
  assert.equal(messages.filter((m) => m.action === "update-check").length, 2);
});
test("ACE relance la mise à jour après une panne et annule la temporisation si elle aboutit", (t) => {
  const { w, $, messages } = ui(t, {}, false, true);
  w.act("about");
  const timers = new Map();
  w.setTimeout = (fn, delay) => {
    timers.set(delay, fn);
    return delay;
  };
  w.clearTimeout = (id) => timers.delete(id);
  w.aceReceive({ event: "update", status: "error", detail: "Hors ligne <b>!" });
  assert.equal($("#update-panel b"), null);
  assert.match($("#update-panel").textContent, /Hors ligne/);
  assert.ok(timers.has(60000));
  w.dispatchEvent(new w.Event("online"));
  assert.equal(messages.at(-1).action, "update-check");
  w.aceReceive({ event: "update", status: "checking" });
  assert.ok(!timers.has(60000));
  w.aceReceive({ event: "update", status: "error" });
  assert.ok(timers.has(300000));
  timers.get(300000)();
  assert.equal(messages.filter((m) => m.action === "update-check").length, 3);
  w.aceReceive({ event: "update", status: "ready", version: "0.7.0" });
  assert.ok(!timers.has(300000));
  w.dispatchEvent(new w.Event("online"));
  assert.equal(messages.filter((m) => m.action === "update-check").length, 3);
});
test("Une panne en mode manuel ne déclenche pas de vérification automatique", (t) => {
  const { w, messages } = ui(t, { auto_updates: false }, false, true);
  w.aceReceive({ event: "update", status: "error" });
  w.dispatchEvent(new w.Event("online"));
  assert.ok(!messages.some((m) => m.action === "update-check"));
});
test("La désactivation retire la mise à jour en attente", (t) => {
  const { w, $, messages, last } = ui(t, {}, false, true);
  w.act("settings");
  w.aceReceive({ event: "update", status: "ready", version: "0.5.0" });
  const sel = $("[data-pref=auto_updates]");
  sel.value = "false";
  sel.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert.equal(last().auto_updates, false);
  assert.equal(messages.find((m) => m.action === "update-mode").enable, false);
  w.aceReceive({ event: "update", status: "idle" });
  assert.equal($("#update-banner").hidden, true);
});

test("Import HTML et JSON vérifié, dédoublonné et sans liens locaux", (t) => {
  const { w, $ } = ui(t);
  assert.equal(
    w.importBookmarks(
      '<a href="https://example.com">Nom</a><a href="file:///test">Fichier</a><a href="https://example.com/">Doublon</a>',
      "html",
    ),
    1,
  );
  assert.equal(
    w.importBookmarks(
      JSON.stringify({
        roots: {
          bar: {
            children: [
              { name: "Favori", url: "https://site.fr/" },
              { name: "privé", url: "https://abc:xyz@site.fr/" },
            ],
          },
        },
      }),
      "json",
    ),
    1,
  );
  assert.equal(
    w.importBookmarks(
      JSON.stringify({
        children: [{ title: "Firefox", uri: "https://mozilla.org/" }],
      }),
      "json",
    ),
    1,
  );
  w.act("bookmarks");
  assert.match($("#list").textContent, /Firefox/);
  assert.equal($("#list").querySelectorAll(".row").length, 3);
});
test("Focus, Peek et retour au site sans historiser l’aperçu", (t) => {
  const { w, $, messages, last } = ui(t);
  w.navigate("example.com");
  w.aceReceive({ event: "peek", id: 1, url: "https://example.org/" });
  assert.equal($("#sidecar").hidden, false);
  assert.equal(messages.findLast((m) => m.action === "layout").panes.length, 2);
  assert.equal(last().tabs.length, 1);
  w.act("close-side");
  assert.ok(messages.find((m) => m.action === "drop" && m.id === 2));
  w.shortcut(77, false);
  assert.ok($("body").classList.contains("focus-mode"));
  w.shortcut(27, false);
  assert.ok(!$("body").classList.contains("focus-mode"));
});
test("ACE AI ignore les réponses périmées et affiche le texte sans HTML", (t) => {
  const { w, $, messages } = ui(t);
  w.navigate("example.com");
  w.act("analyze", "summary");
  const m = messages.findLast((m) => m.action === "assistant");
  w.aceReceive({ ...m, event: "assistant", request: 55, text: "Périmé" });
  assert.doesNotMatch($("#sidecar").textContent, /Périmé/);
  w.aceReceive({ ...m, event: "assistant", text: "<i>Résultat</i>" });
  assert.equal($("#sidecar i"), null);
  assert.match($("#sidecar").textContent, /Résultat/);
});
test("Pas de capture ni de traduction automatique en privé", (t) => {
  const { w, messages } = ui(t, { auto_translate: true });
  w.act("private");
  w.navigate("example.org");
  w.aceReceive({ event: "finish", id: 2, url: "https://example.org/" });
  w.act("new");
  assert.ok(
    !messages.some((m) => ["thumbnail", "assistant"].includes(m.action)),
  );
});
test("Island respecte le mode privé et signale les téléchargements", (t) => {
  const { w, $ } = ui(t);
  w.navigate("example.org");
  w.aceReceive({ event: "audio", id: 1, playing: true });
  w.aceReceive({ event: "progress", id: 1, percent: 42 });
  assert.match($("#island").textContent, /42 %/);
  w.act("private");
  assert.ok($("#island").hidden);
});
test("Boost affiche les processus partagés et protège la lecture audio", (t) => {
  const { w, $ } = ui(t);
  w.navigate("example.org");
  w.act("new");
  w.navigate("example.com");
  w.aceReceive({ event: "audio", id: 1, playing: true });
  w.act("boost");
  w.aceReceive({ event: "memory", rows: [{ ids: [1, 2], bytes: 31457280 }] });
  assert.match($("#dialog").textContent, /30 Mo · partagés/);
  assert.equal($('[data-do="snooze"]'), null);
});
test("Les PDF locaux restent hors de la session enregistrée", (t) => {
  const { w, last, $, messages } = ui(t);
  w.shortcut(79, false);
  const m = messages.at(-1);
  assert.equal(m.action, "open-pdf");
  w.aceReceive({ event: "pdf", id: m.id, name: "privé.pdf" });
  assert.equal($("#address").value, "ace://pdf");
  assert.doesNotMatch(JSON.stringify(last()), /privé.pdf|ace:\/\/pdf/);
});
test("Synchronisation facultative limitée aux favoris", (t) => {
  const local = { title: "Local", url: "https://local@example.org/" };
  const { w, messages, last } = ui(t, {
    bookmarks: [{ title: "Page", url: "https://page.org/" }, local],
  });
  assert.ok(!messages.some((m) => m.action === "sync"));
  w.act("sync-choose");
  const m = messages.at(-1);
  assert.equal(m.action, "sync-choose");
  assert.equal(m.items.length, 1);
  assert.equal(m.items[0].title, "Page");
  assert.deepEqual(Object.keys(m).sort(), [
    "action",
    "base",
    "generation",
    "items",
  ]);
  w.aceReceive({
    event: "synced",
    generation: m.generation,
    items: [...m.items, { title: "Ajout", url: "https://autre.fr/" }],
  });
  assert.equal(last().bookmarks.length, 3);
  assert.ok(last().bookmarks.some((b) => b.url === local.url));
});
test("Les doublons respectent les onglets actifs et épinglés", (t) => {
  const { w, messages } = ui(t, {
    space: "Personnel",
    active: 1,
    tabs: [1, 2, 3].map((id) => ({
      id,
      space: "Personnel",
      url: "https://ace.test/",
      title: "Page",
      pin: id === 3,
    })),
  });
  w.act("duplicates");
  w.act("close-duplicates");
  assert.deepEqual(
    messages.filter((m) => m.action === "drop").map((m) => m.id),
    [2],
  );
});
test("Les profils existants restent accessibles sans formulaire de création", (t) => {
  const { w, messages, $ } = ui(t, {}, false, false, {
    key: "",
    items: [
      { key: "", name: "Principal" },
      { key: "p-test", name: "<b>Travail</b>" },
    ],
  });
  w.act("settings");
  $("main [data-do=profiles]").click();
  assert.ok($("#dialog").textContent.includes("<b>Travail</b>"));
  assert.equal($("#dialog b, #dialog form, #dialog input"), null);
  $("#dialog [data-do=launch-profile]").click();
  assert.deepEqual(messages.at(-1), {
    action: "launch-profile",
    key: "p-test",
  });
  w.act("menu");
  $(".menu-quick [data-do=profiles]").click();
  assert.equal($("#overlay").className, "profiles");
  assert.equal($("#dialog form"), null);
});
test("Un seul profil ne propose ni sélecteur ni création de profil", (t) => {
  const { w, messages, $ } = ui(t, {}, false, false, {
    key: "",
    items: [{ key: "", name: "Principal" }],
  });
  for (const action of ["settings", "tools", "palette", "menu"]) {
    w.act(action);
    assert.equal(
      $("[data-do=profiles], #create-profile, #profile-button"),
      null,
    );
  }
  w.shortcut(78, false);
  assert.equal(w.document.querySelectorAll("#top-tabs-list .tab").length, 2);
  w.shortcut(78, true);
  assert.equal(
    messages.findLast((m) => m.action === "title").title,
    "Navigation privée — ACE",
  );
  assert.ok(!messages.some((m) => m.action.includes("profile")));
});
test("Économie d’énergie sans miniatures", (t) => {
  const { w, $ } = ui(t, { saver: true });
  assert.ok($("body").classList.contains("saver"));
  w.act("extensions");
  assert.equal($('[data-do="confirm-extension"]'), null);
});
test("Permission bornée au site actif et aux onglets standards", (t) => {
  const { w, messages } = ui(t);
  w.add(false, "https://example.org/path");
  w.act("permissions");
  w.act("deny-permission", "camera");
  assert.equal(messages.at(-1).origin, "https://example.org");
  assert.equal(messages.at(-1).deny, true);
  w.add(true, "https://example.org/");
  w.act("permissions");
  assert.equal(messages.filter((x) => x.action === "permission").length, 1);
});
test("Plein écran vidéo, redimensionnement et retour avec Échap", (t) => {
  const { w, messages, $ } = ui(t);
  w.navigate("example.org");
  const frames = () =>
    messages.filter((m) => m.action === "fullscreen").map((m) => m.enabled);
  const panes = () => messages.findLast((m) => m.action === "layout").panes;
  w.aceReceive({ event: "web-fullscreen", id: 1, enabled: true });
  w.aceReceive({ event: "web-fullscreen", id: 1, enabled: true });
  assert.deepEqual(frames(), [true]);
  assert.deepEqual(panes(), [
    { id: 1, fullscreen: true, x: 0, y: 0, w: w.innerWidth, h: w.innerHeight },
  ]);
  w.innerWidth = 1520;
  w.dispatchEvent(new w.Event("resize"));
  assert.equal(panes()[0].w, 1520);
  w.aceReceive({ event: "key", id: 1, code: 27, shift: false });
  w.aceReceive({ event: "web-fullscreen", id: 1, enabled: false });
  assert.deepEqual(frames(), [true, false]);
  assert.ok(
    messages.some((m) => m.action === "exit-web-fullscreen" && m.id === 1),
  );
  assert.ok(!$("body").classList.contains("web-fullscreen"));
});
test("F11 reste indépendant du plein écran du lecteur", (t) => {
  const { w, messages } = ui(t);
  w.navigate("example.org");
  w.shortcut(122, false);
  w.aceReceive({ event: "web-fullscreen", id: 1, enabled: true });
  w.aceReceive({ event: "web-fullscreen", id: 1, enabled: false });
  assert.deepEqual(
    messages.filter((m) => m.action === "fullscreen").map((m) => m.enabled),
    [true],
  );
  w.shortcut(122, false);
  assert.equal(messages.at(-1).enabled, false);
});
test("Le plein écran respecte la vue partagée et les onglets en arrière-plan", (t) => {
  const { w, messages } = ui(t);
  w.navigate("example.org");
  w.add(false, "https://example.com/");
  const panes = () => messages.findLast((m) => m.action === "layout").panes;
  w.aceReceive({ event: "web-fullscreen", id: 1, enabled: true });
  assert.equal(messages.at(-1).action, "exit-web-fullscreen");
  w.act("pair", "1");
  w.aceReceive({ event: "web-fullscreen", id: 1, enabled: true });
  assert.deepEqual(
    panes().map((p) => p.id),
    [1],
  );
  w.aceReceive({ event: "web-fullscreen", id: 2, enabled: false });
  assert.equal(panes().length, 1);
  w.aceReceive({ event: "web-fullscreen", id: 1, enabled: false });
  assert.deepEqual(
    panes().map((p) => p.id),
    [2, 1],
  );
});
test("Peek et les onglets fermés libèrent le plein écran", (t) => {
  const { w, $, messages } = ui(t);
  w.navigate("example.org");
  w.aceReceive({ event: "peek", id: 1, url: "https://example.com/" });
  w.aceReceive({ event: "web-fullscreen", id: 2, enabled: true });
  w.aceReceive({ event: "key", id: 2, code: 27, shift: false });
  assert.equal($("#sidecar").hidden, false);
  w.act("close-side");
  w.aceReceive({ event: "web-fullscreen", id: 1, enabled: true });
  w.aceReceive({ event: "close", id: 1 });
  assert.ok(!$("body").classList.contains("web-fullscreen"));
  assert.equal(
    messages.findLast((m) => m.action === "fullscreen").enabled,
    false,
  );
});
test("Menu ACE, zoom et commandes de fenêtre", (t) => {
  const { w, $, messages } = ui(t);
  w.navigate("example.org");
  w.act("menu");
  assert.equal($("#overlay").className, "menu");
  assert.equal($(".menu-quick").children.length, 3);
  $(".menu-quick [data-do='split']").click();
  assert.equal($("#overlay").className, "split");
  w.act("menu");
  $(".menu-zoom [data-do=more]").click();
  assert.equal($("#menu-zoom").textContent, "110 %");
  $("#menu-zoom").click();
  assert.equal($("#menu-zoom").textContent, "100 %");
  $(".menu-bottom [data-do=settings]").click();
  assert.equal($("#address").value, "ace://settings");
  w.aceReceive({ event: "window-state", maximized: true });
  assert.equal($("#caption [data-do=maximize]").title, "Restaurer");
  for (const action of ["minimize", "maximize", "quit"]) {
    $("#caption [data-do=" + action + "]").click();
    assert.equal(messages.at(-1).action, action);
  }
});
test("Changer de moteur dans la barre conserve la saisie", (t) => {
  const { w, $, last, messages } = ui(t);
  type(w, $("#address"), "voyage en Italie");
  $("#engine-switch").click();
  $("#dialog [data-val=google]").click();
  assert.equal($("#address").value, "voyage en Italie");
  assert.equal(last().search_engine, "google");
  assert.equal($("#engine-switch .provider-badge").textContent, "G");
  $("#go-address").click();
  assert.equal(
    messages.findLast((m) => m.action === "open").url,
    "https://www.google.com/search?q=voyage%20en%20Italie",
  );
});
test("Sélection d’un onglet ouvert depuis la barre et disposition mémorisée", (t) => {
  const { w, $, last, messages } = ui(t);
  assert.ok($("body").classList.contains("horizontal"));
  w.navigate("https://example.org/");
  w.add();
  type(w, $("#address"), "example");
  $("#dialog [data-do=select]").click();
  assert.equal($("#address").value, "https://example.org/");
  assert.equal(messages.filter((m) => m.action === "open").length, 1);
  w.act("tab-position");
  assert.equal(last().vertical_tabs, true);
  assert.ok($("#tabs .tab.active"));
  w.act("tab-position");
  assert.ok($("#top-tabs-list .tab.active"));
});
test("Le menu n’efface rien sans confirmation", (t) => {
  const { w, $ } = ui(t);
  w.act("menu");
  $(".menu-group [data-do=clear]").click();
  assert.equal($("#overlay").className, "clear");
  assert.ok($("#dialog [data-do=confirm]"));
});
