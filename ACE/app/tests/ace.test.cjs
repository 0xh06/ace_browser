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
  localMatches,
} = require("../ui/model.js");
const { JSDOM } = require("jsdom");
const read = (name) => require("fs").readFileSync(name, "utf8");
function png(size) {
  const { Resvg } = require("@resvg/resvg-js");
  const image = new Resvg(read("assets/mark.svg"), {
    fitTo: { mode: "width", value: size },
  });
  return "data:image/png;base64," + image.render().asPng().toString("base64");
}
function ui(
  t,
  initial = {},
  braveApi = false,
  updates = false,
  profiles,
  windowInfo = {},
) {
  const messages = [];
  const html = read("ui/index.html")
    .replace("<!--LICENSE-->", () => read("../../LICENSE"))
    .replace("<!--MARK-->", read("assets/mark.svg"))
    .replace("/*SHORTCUTS*/", () => read("ui/shortcuts.js"))
    .replace("/*MODEL*/", () => read("ui/model.js"))
    .replace("/*WINDOWS*/", () => read("ui/windows.js"))
    .replace("/*CATALOG*/", () =>
      read("../../ace-website/app/public/origin/catalog.js"),
    )
    .replace("/*ORIGIN*/", () =>
      read("../../ace-website/app/public/origin/engine.js"),
    )
    .replace("/*ONE*/", () =>
      ["one", "editor", "cloud-panel"]
        .map((p) => read("ui/" + p + ".js"))
        .join("\n"),
    )
    .replace("/*SEARCH*/", () => read("ui/search.js"))
    .replace("/*PRODUCTIVITY*/", () => read("ui/productivity.js"))
    .replace("/*CLEAN*/", () => read("ui/clean.js"))
    .replace("/*INFINITY*/", () => read("ui/infinity.js"))
    .replace("/*AURORA*/", () => read("ui/aurora.js"))
    .replace("/*ORBIT*/", () => read("ui/orbit.js"))
    .replace("/*RELAY*/", () => read("ui/relay.js"))
    .replace("/*INFINITY-CSS*/", () => read("ui/infinity.css"))
    .replace("/*AURORA-CSS*/", () => read("ui/aurora.css"))
    .replace("/*DESK*/", () => read("ui/desk.js"))
    .replace("/*SERVICES*/", () => read("ui/services.js"))
    .replace("/*LANGUAGES*/", () => read("ui/languages.js"))
    .replace("/*DESK-STYLE*/", () => read("ui/desk-style.css"))
    .replace("/*HUB*/", () => read("ui/hub.js"))
    .replace("/*GLASS*/", () => read("ui/glass.css"))
    .replace("/*DASHBOARD*/", () => read("ui/dashboard.js"))
    .replace("/*FEATURES*/", () => read("ui/features.js"))
    .replace("/*WORKSPACE*/", () => read("ui/workspace.js"))
    .replace("/*UPDATES*/", () => read("ui/updates.js"))
    .replace("/*APP*/", () => read("ui/app.js"))
    .replaceAll("{{VERSION}}", require("../package.json").version);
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
  w.aceReceive({
    event: "init",
    state: initial,
    braveApi,
    updates,
    profiles,
    ...windowInfo,
  });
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
test("La restauration tolère une session partielle et préserve les espaces des onglets valides", () => {
  const s = restore({
    spaces: null,
    sidebar_width: "inconnue",
    tabs: [
      null,
      { id: 1, space: "Bureau", url: "https://example.org/", live: true },
      { id: 1, space: "Bureau", url: "https://example.net/" },
      { id: 3, private: true, space: "Privé" },
    ],
  });
  assert.deepEqual(s.spaces, ["Bureau"]);
  assert.equal(s.sidebar_width, 244);
  assert.equal(s.tabs.length, 2);
  assert.equal(new Set(s.tabs.map((t) => t.id)).size, 2);
  assert.ok(!s.tabs[0].live);
  assert.equal(restore({ tabs: {}, spaces: [] }).space, "Personnel");
});
test("Désactiver la restauration empêche le retour des onglets ordinaires des autres fenêtres", () => {
  const s = restore({
    restore: false,
    tabs: [
      { ...fresh(1, "Personnel"), url: "https://example.org/" },
      { ...fresh(2, "Personnel"), pin: true, url: "https://example.net/" },
    ],
  });
  assert.deepEqual(
    s.tabs.map((t) => t.id),
    [2],
  );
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
  assert.equal(w.document.querySelectorAll("[data-do=engine]").length, 6);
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
test("Le logo fournit le A dans la barre latérale, l’accueil et ACE Search", (t) => {
  const { w, $ } = ui(t, {}, true);
  function check(selector) {
    const name = $(selector + " .ace-name");
    assert.equal(name.getAttribute("aria-label"), "ACE");
    assert.equal(name.querySelectorAll("svg").length, 1);
    assert.equal(name.querySelector("span").textContent, "CE");
  }
  check("#brand");
  check(".wordmark");
  w.act("bar-engines");
  check('[data-do="bar-engine"][data-val="origin"]');
  w.act("cancel");
  w.navigate("ace://search");
  check(".results h1");
  check(".tab.active");
  assert.equal($(".results h1").getAttribute("aria-label"), "ACE Search");
  w.welcome();
  check(".welcome-art");
});
test("ACE Search sans clé reste local et propose les cinq moteurs externes", (t) => {
  const { w, $, messages } = ui(t);
  w.navigate("ace://search");
  assert.equal(w.document.querySelectorAll(".providers button").length, 5);
  type(w, $("#ace-search input"), "mon test");
  submit(w, $("#ace-search"));
  assert.ok(!messages.some((m) => m.action === "open"));
  assert.match($("#hits").textContent, /Aucun résultat/);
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
    icon = png(32);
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
test("Un logo HD reste net après le retour tardif de la petite icône", (t) => {
  const { w, $, last, messages } = ui(t);
  const url = "https://example.org/",
    small = png(16),
    hd = png(96);
  w.navigate(url);
  w.aceReceive({ event: "finish", id: 1, url });
  assert.equal(messages.filter((m) => m.action === "site-icon").length, 1);
  const event = { event: "icon", id: 1, url };
  w.aceReceive({ ...event, icon: small });
  w.aceReceive({ ...event, enhanced: true, url: url + "old", icon: hd });
  assert.equal(last().siteIcons["https://example.org"], small);
  w.aceReceive({ ...event, enhanced: true, icon: hd });
  w.aceReceive({ ...event, icon: small });
  assert.equal($(".tab img").src, hd);
  w.act("new");
  assert.equal($(".shortcut img").src, hd);
  const reloaded = ui(t, { ...last(), shortcuts: [["Exemple", url]] });
  assert.equal(reloaded.$(".shortcut img").src, hd);
  reloaded.$(".shortcut img").dispatchEvent(new reloaded.w.Event("error"));
  assert.equal(reloaded.$(".badge.initial").textContent, "E");
});
test("Les raccourcis changent de résolution entre écrans sans agrandir une icône de 16 px", (t) => {
  const { w, $ } = ui(t, {
    shortcuts: [["Exemple", "https://example.org/"]],
    siteIcons: { "https://example.org": png(16) },
  });
  assert.ok($(".badge img"));
  w.devicePixelRatio = 2;
  w.dispatchEvent(new w.Event("resize"));
  assert.equal($(".badge.initial").textContent, "E");
  w.devicePixelRatio = 1;
  w.dispatchEvent(new w.Event("resize"));
  assert.ok($(".badge img"));
});
test("Les visites privées ne demandent et ne mémorisent aucun logo HD", (t) => {
  const url = "https://example.org/";
  const { w, messages, last } = ui(t, { shortcuts: [["Exemple", url]] });
  w.act("private");
  w.navigate(url);
  const id = messages.findLast((m) => m.action === "open").id;
  w.aceReceive({ event: "finish", id, url });
  w.aceReceive({ event: "icon", id, url, icon: png(64) });
  assert.ok(!messages.some((m) => m.action === "site-icon"));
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
test("Le diagnostic distingue une vérification réussie du dernier échec MSI et exclut les données personnelles", async (t) => {
  const { w, $ } = ui(t, {}, false, true, undefined, {
    webviewVersion: "142.0.100.20",
    executable: "C:\\Users\\secret\\ACE.exe",
  });
  let copy;
  Object.defineProperty(w.navigator, "clipboard", {
    value: {
      writeText: async (text) => {
        copy = text;
      },
    },
  });
  w.act("about");
  w.aceReceive({
    event: "update",
    status: "current",
    detail: "compte secret",
    journal: [
      { time: 1234567890, from: "0.6.5", version: "0.6.5", outcome: "current" },
      {
        time: 1234567800,
        from: "0.6.4",
        version: "0.6.5",
        outcome: "installFailed",
        msi: 1618,
        url: "https://secret.example",
      },
      {
        from: "https://secret.example",
        version: "secret",
        outcome: "ready",
        msi: "secret",
      },
      { outcome: "<img src=secret>" },
    ],
  });
  assert.match($("#update-diagnostics").textContent, /MSI 1618/);
  $("[data-do=update-journal]").click();
  assert.match($("#dialog").textContent, /autre installation/);
  $("#dialog [data-do=update-copy]").click();
  assert.equal(copy, undefined);
  assert.match($(".install-path").textContent, /secret/);
  const preview = $("#diagnostic-preview").value;
  assert.match(preview, /WebView2 · 142\.0\.100\.20/);
  $("#dialog [data-do=update-copy-confirm]").click();
  await Promise.resolve();
  assert.equal(copy, preview);
  assert.match(copy, /0\.6\.4 → 0\.6\.5 · Échec de l’installation · MSI 1618/);
  assert.doesNotMatch(copy, /secret|http|<img/);
});
test("La restauration du profil conserve les trois onglets, les cinq favoris et le moteur", (t) => {
  const tabs = [1, 2, 3].map((id) => ({
    id,
    title: "Onglet " + id,
    url: "https://example.test/" + id,
    space: "Personnel",
  }));
  const bookmarks = [1, 2, 3, 4, 5].map((id) => ({
    title: "Favori " + id,
    url: "https://example.test/" + id,
  }));
  const state = {
    tabs,
    bookmarks,
    active: 1,
    search_engine: "bing",
    auto_updates: false,
  };
  const { w, last } = ui(t, state);
  w.save();
  const saved = last();
  assert.equal(saved.search_engine, "bing");
  assert.deepEqual(
    saved.tabs.map((tab) => tab.url),
    tabs.map((tab) => tab.url),
  );
  const loaded = snapshot(restore(state));
  assert.deepEqual(loaded.bookmarks, bookmarks);
  assert.equal(loaded.auto_updates, false);
});
test("Un journal endommagé reste consultable et le texte peut être copié à la main", async (t) => {
  const { w, $ } = ui(t);
  w.act("about");
  w.aceReceive({ event: "update", status: "idle", journal: null });
  w.act("update-copy");
  w.act("update-copy-confirm");
  await Promise.resolve();
  assert.match($("#diagnostic-status").textContent, /Ctrl\+C/);
  assert.match($("#dialog textarea").value, /Journal indisponible/);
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
test("Deux téléchargements du même onglet restent indépendants jusqu’au dernier fichier", (t) => {
  const { w, $, messages } = ui(t);
  w.navigate("example.org");
  const progress = (transfer, percent) =>
    w.aceReceive({ event: "progress", id: 1, transfer, percent });
  progress(1, 30);
  progress(2, 74);
  assert.match($("#island").textContent, /2 téléchargements/);
  progress(1, null);
  w.aceReceive({ event: "download", id: 1, name: "un.txt", ok: true });
  assert.match($("#island").textContent, /74 %/);
  w.act("new");
  w.aceReceive({ event: "suspended", id: 1, ok: true });
  assert.ok(messages.some((m) => m.action === "wake" && m.id === 1));
  progress(2, null);
  assert.equal($('#island [data-do="file-progress"]'), null);
});
test("Une version de test distingue la version publiée de la copie active", (t) => {
  const { w, $ } = ui(t, {}, false, true);
  w.act("about");
  w.aceReceive({
    event: "update",
    status: "current",
    version: "0.8.0",
    journal: null,
  });
  assert.match($("#update-panel").textContent, /plus récente/);
  assert.match($("#update-diagnostics").textContent, /0\.8\.0/);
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
  $(".menu-group [data-do=profiles]").click();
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
  assert.equal(messages.at(-1).action, "new-window");
  assert.equal(w.document.querySelectorAll("#top-tabs-list .tab").length, 1);
  w.shortcut(78, true);
  assert.equal(
    messages.findLast((m) => m.action === "title").title,
    "Navigation privée — ACE",
  );
  assert.ok(!messages.some((m) => m.action.includes("profile")));
});
test("Un changement de couleur dans un autre espace respecte l’espace courant", (t) => {
  const { w, $ } = ui(
    t,
    {
      spaces: ["Personnel", "Travail"],
      space: "Travail",
      accents: { Personnel: 1, Travail: 2 },
      accent: 1,
    },
    false,
    false,
    undefined,
    { windowId: 2 },
  );
  const color = () =>
    w.document.documentElement.style.getPropertyValue("--accent");
  assert.equal(color(), "#56bf90");
  w.aceReceive({
    event: "shared",
    source: 1,
    patch: { accent: 3, accents: { Personnel: 3, Travail: 2 } },
  });
  assert.equal(color(), "#56bf90");
  w.act("space", "0");
  assert.equal(color(), "#ac89fa");
  assert.match($("#space").textContent, /Personnel/);
});
test("Une seconde fenêtre réutilise la vérification en cours et prend le relais après fermeture", (t) => {
  const { w, messages } = ui(t, {}, false, true, undefined, {
    windowId: 2,
    blankWindow: true,
  });
  const checks = () =>
    messages.filter((m) => m.action === "update-check").length;
  assert.equal(checks(), 0);
  w.aceReceive({ event: "windows", ids: [1, 2] });
  w.autoCheck();
  assert.equal(checks(), 0);
  w.aceReceive({ event: "windows", ids: [2] });
  w.autoCheck();
  assert.equal(checks(), 1);
});
test("Une erreur d’écriture ne fait pas oublier les modifications des favoris", (t) => {
  const { w, messages } = ui(t, {}, false, false, undefined, { windowId: 1 });
  w.navigate("https://favori.test/");
  w.act("star");
  w.aceReceive({
    event: "save-error",
    baseline: { bookmarks: null },
    message: "Disque plein",
  });
  w.save();
  const retry = messages.findLast((m) => m.action === "save");
  assert.deepEqual(retry.edits.bookmarks, ["https://favori.test/"]);
  assert.equal(retry.state.bookmarks[0].url, "https://favori.test/");
  w.act("star");
  w.aceReceive({
    event: "save-error",
    baseline: { bookmarks: retry.state.bookmarks },
    message: "Disque plein",
  });
  w.save();
  const removal = messages.findLast((m) => m.action === "save");
  assert.deepEqual(removal.edits.bookmarks, ["https://favori.test/"]);
  assert.deepEqual(removal.state.bookmarks, []);
});
test("Nouvelle fenêtre standard, moteur partagé et disposition indépendante", (t) => {
  const { w, $, messages, last } = ui(
    t,
    { vertical_tabs: true },
    false,
    false,
    undefined,
    { windowId: 2, blankWindow: true },
  );
  assert.equal(w.document.activeElement, $("#address"));
  assert.equal(last().tabs.length, 1);
  assert.equal(last().tabs[0].url, "");
  w.aceReceive({
    event: "shared",
    source: 1,
    patch: {
      search_engine: "bing",
      vertical_tabs: false,
      bookmarks: [{ url: "https://ace.test/", title: "Projet" }],
    },
  });
  assert.ok(!$("body").classList.contains("horizontal"));
  assert.equal($("#engine-switch .provider-badge").dataset.provider, "bing");
  w.act("bookmarks");
  assert.match($("#list").textContent, /Projet/);
  w.act("menu");
  $(".menu-quick [data-do=new-window]").click();
  assert.equal(messages.at(-1).action, "new-window");
});
test("Un transfert refusé conserve la source, aucun transfert d’onglet privé", (t) => {
  const { w, $, messages, last } = ui(t, {}, false, false, undefined, {
    windowId: 1,
  });
  w.aceReceive({ event: "windows", ids: [1, 2] });
  w.navigate("https://ace.test/");
  w.act("move-window");
  $("#dialog [data-do=move-to]").click();
  assert.equal(messages.at(-1).target, 2);
  w.aceReceive({ event: "error", message: "Fenêtre fermée" });
  assert.equal(last().tabs[0].url, "https://ace.test/");
  w.act("private");
  w.navigate("https://private.test/");
  w.act("menu");
  assert.equal($("#dialog [data-do=move-window]"), null);
  w.act("move-to", $(".tab.active").dataset.id + "/2");
  assert.equal(messages.filter((m) => m.action === "move-tab").length, 1);
  assert.ok(last().tabs.every((x) => x.url !== "https://private.test/"));
});
test("L’onglet transféré reste actif sans requête ni réouverture de la source", (t) => {
  const source = ui(t, {}, false, false, undefined, { windowId: 1 });
  const dest = ui(t, {}, false, false, undefined, { windowId: 2 });
  source.w.navigate("https://ace.test/");
  const tab = source.last().tabs[0];
  dest.w.aceReceive({ event: "tab-in", tab, revision: 1 });
  source.w.aceReceive({ event: "tab-out", id: tab.id, revision: 1 });
  assert.equal(dest.last().tabs[0].url, tab.url);
  assert.equal(dest.last().active, tab.id);
  assert.ok(!dest.messages.some((m) => m.action === "open"));
  assert.equal(source.last().tabs[0].url, "");
  source.w.act("reopen");
  assert.equal(source.messages.filter((m) => m.action === "open").length, 1);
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
  $(".menu-group [data-do='split']").click();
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

test("La même page ouverte, favorite et visitée donne une seule action Entrée", (t) => {
  const url = "https://atlas.example/";
  const { w, $, messages } = ui(t, {
    bookmarks: [{ title: "Atlas", url: "https://ATLAS.example" }],
    history: [{ title: "Atlas ancien", url }],
  });
  w.navigate(url);
  w.add();
  type(w, $("#address"), "atlas");
  assert.equal($("#dialog").querySelectorAll("button").length, 1);
  assert.equal($("#dialog [aria-selected=true]").dataset.do, "select");
  assert.match($("#dialog").textContent, /Onglet ouvert/);
  $("#address").dispatchEvent(
    new w.KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    }),
  );
  assert.equal($("#address").value, url);
  assert.equal(messages.filter((m) => m.action === "open").length, 1);
});
test("Titre exact avant résultat partiel et aucune proposition privée ou d’un autre espace", () => {
  const s = restore({
    tabs: [
      fresh(1, "Personnel"),
      { ...fresh(3, "Travail"), url: "https://atlas.work/" },
    ],
    spaces: ["Personnel", "Travail"],
    active: 1,
    bookmarks: [
      { title: "Atlas des oiseaux", url: "https://partial.example/" },
    ],
    history: [
      { title: "Atlas", url: "https://exact.example/" },
      { title: "Atlas", url: "https://user:secret@hidden.example/" },
    ],
  });
  // A private tab can only be opened after restoration.
  s.tabs.push({
    ...fresh(2, "Personnel", true),
    url: "https://atlas.private/",
  });
  assert.deepEqual(
    localMatches(s, "ATLAS").map((x) => x.url),
    ["https://exact.example/", "https://partial.example/"],
  );
  s.active = 2;
  assert.deepEqual(localMatches(s, "Atlas"), []);
});
test("Échap annule la requête distante sans perdre le texte ni ouvrir un site", async (t) => {
  const { w, $, messages } = ui(t, { suggestions: "online" });
  type(w, $("#address"), "oiseaux de mer");
  $("#address").dispatchEvent(
    new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
  );
  await delay();
  assert.equal($("#address").value, "oiseaux de mer");
  assert.ok($("#overlay").hidden);
  assert.ok(!messages.some((m) => ["suggest", "open"].includes(m.action)));
});
test("Ctrl+L sélectionne l’adresse et une notification de page ne remplace pas la saisie pendant le choix du moteur", (t) => {
  const { w, $ } = ui(t);
  w.navigate("https://example.org/docs");
  w.aceReceive({ event: "key", code: 76, id: 1, shift: false });
  const input = $("#address");
  assert.equal(w.document.activeElement, input);
  assert.deepEqual(
    [input.selectionStart, input.selectionEnd],
    [0, input.value.length],
  );
  type(w, input, "vol pour Paris");
  $("#engine-switch").click();
  w.aceReceive({ event: "title", id: 1, title: "Page chargée" });
  $("#dialog [data-val=bing]").click();
  assert.equal(input.value, "vol pour Paris");
  assert.equal(w.document.activeElement, input);
});
test("Alt+F, tabulation circulaire et retour du focus", (t) => {
  const { w, $ } = ui(t);
  const press = (key, opts = {}) =>
    w.document.activeElement.dispatchEvent(
      new w.KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...opts,
      }),
    );
  press("f", { altKey: true, code: "KeyF" });
  const buttons = [...$("#dialog").querySelectorAll("button")];
  assert.ok(buttons.length > 12);
  for (const b of buttons) {
    assert.equal(w.document.activeElement, b);
    press("Tab");
  }
  assert.equal(w.document.activeElement, buttons[0]);
  press("Tab", { shiftKey: true });
  assert.equal(w.document.activeElement, buttons.at(-1));
  press("Escape");
  assert.equal(w.document.activeElement, $("[data-do=menu]"));
  assert.equal($("#dialog").hasAttribute("aria-modal"), false);
});
test("Un refus du lecteur laisse ACE utilisable et F11 peut quitter les deux niveaux", (t) => {
  const { w, messages, $ } = ui(t);
  w.navigate("example.org");
  w.aceReceive({ event: "web-fullscreen", id: 1, enabled: false });
  assert.ok(!$("body").classList.contains("web-fullscreen"));
  assert.ok(!messages.some((m) => m.action === "fullscreen"));
  w.shortcut(122, false);
  w.aceReceive({ event: "web-fullscreen", id: 1, enabled: true });
  w.aceReceive({ event: "key", id: 1, code: 122 });
  w.aceReceive({ event: "web-fullscreen", id: 1, enabled: false });
  assert.deepEqual(
    messages.filter((m) => m.action === "fullscreen").map((m) => m.enabled),
    [true, false],
  );
});
test("Dix cycles vidéo dans le volet secondaire conservent la vue, la lecture et F11", (t) => {
  const { w, messages, $ } = ui(t);
  w.navigate("example.org");
  w.add(false, "https://example.com/");
  w.act("pair", "1");
  w.shortcut(122, false);
  const panes = () =>
    messages.findLast((m) => m.action === "layout").panes.map((p) => p.id);
  const before = panes();
  messages.length = 0;
  for (let i = 0; i < 10; i++) {
    w.aceReceive({ event: "web-fullscreen", id: 1, enabled: true });
    w.aceReceive({ event: "focused", id: 1 });
    assert.deepEqual(panes(), [1]);
    w.aceReceive({ event: "key", id: 1, code: 27 });
    w.aceReceive({ event: "web-fullscreen", id: 1, enabled: false });
    assert.deepEqual(panes(), before);
    assert.equal($("#address").value, "https://example.com/");
  }
  assert.ok(
    !messages.some((m) =>
      [
        "open",
        "fullscreen",
        "media-toggle",
        "drop",
        "sleep",
        "reload",
      ].includes(m.action),
    ),
  );
  w.shortcut(122, false);
  assert.equal(messages.at(-1).enabled, false);
});

test("La progression reste distincte de la vérification finale", (t) => {
  const { w, $ } = ui(t, {}, false, true);
  w.act("about");
  for (const percent of [0, 50, 99]) {
    w.aceReceive({
      event: "update",
      status: "downloading",
      version: "1.2.0",
      percent,
    });
    assert.equal($("#update-panel progress").value, percent);
    assert.equal($("#update-panel [data-do=update-restart]"), null);
  }
  w.aceReceive({
    event: "update",
    status: "downloading",
    version: "1.2.0",
    percent: 0,
    retry: true,
  });
  assert.match($("#update-panel").textContent, /Nouvel essai/);
  w.aceReceive({ event: "update", status: "ready", version: "1.2.0" });
  assert.ok($("#update-panel [data-do=update-restart]"));
});
test("Les boutons pilotent le bon téléchargement et restent privés", (t) => {
  const { w, $, messages } = ui(t);
  w.navigate("example.org");
  const progress = {
    event: "progress",
    id: 1,
    transfer: 7,
    name: "<secret>.pdf",
    percent: 25,
    total: 4096,
    speed: 1024,
    received: 1024,
  };
  w.aceReceive(progress);
  w.aceReceive({ ...progress, transfer: 8, name: "second", total: -1 });
  w.act("downloads");
  assert.match($("#transfers").textContent, /1 Ko\/s · 3 s/);
  assert.equal($("#transfers secret"), null);
  assert.equal(
    $("#transfers .transfer:nth-of-type(2) progress").hasAttribute("value"),
    false,
  );
  $("#transfers [data-do=transfer]").click();
  assert.deepEqual(messages.at(-1), {
    action: "transfer",
    id: 1,
    transfer: 7,
    command: "pause",
  });
  w.aceReceive({ ...progress, paused: true, speed: 0 });
  assert.match($("#transfers").textContent, /En pause/);
  $("#transfers [data-do=transfer]").click();
  assert.equal(messages.at(-1).command, "resume");
  w.aceReceive({ ...progress, percent: null });
  assert.doesNotMatch($("#transfers").textContent, /secret/);
  w.act("private");
  w.act("downloads");
  assert.doesNotMatch($("#transfers").textContent, /second/);
});
test("Recherche entre fenêtres sans restaurer de session ni révéler les onglets privés", (t) => {
  const { w, $, messages } = ui(
    t,
    { restore: false },
    false,
    false,
    undefined,
    { windowId: 1 },
  );
  w.navigate("example.org");
  w.act("private");
  w.navigate("secret.test");
  w.aceReceive({ event: "windows", ids: [1, 2] });
  w.aceReceive({ event: "request-tabs", source: 2, request: 7 });
  const result = messages.at(-1);
  assert.equal(result.action, "tab-list");
  assert.equal(result.tabs.length, 1);
  assert.doesNotMatch(JSON.stringify(result), /secret/);
  w.shortcut(65, true);
  assert.ok(!messages.some((m) => m.action === "list-tabs"));
  assert.doesNotMatch($("#tab-results").textContent, /example.org/);
  w.act("normal");
  w.shortcut(65, true);
  const { request } = messages.at(-1);
  w.aceReceive({
    event: "tab-list",
    source: 2,
    request,
    tabs: [
      { id: 20, title: "Crème", url: "https://other.test", space: "Travail" },
    ],
  });
  const input = $("#tab-query");
  input.value = "creme travail";
  input.dispatchEvent(new w.Event("input", { bubbles: true }));
  assert.match($("#tab-results").textContent, /Crème/);
  $("#tab-results button").click();
  assert.deepEqual(messages.at(-1), {
    action: "activate-tab",
    target: 2,
    id: 20,
  });
});
test("Filtre limité à l’origine et aucune exception proposée en privé", (t) => {
  const { w, $, messages, last } = ui(t);
  w.navigate("https://example.org/path?a=1");
  w.aceReceive({ event: "blocked", id: 1, host: "tracker.test" });
  w.act("protection");
  assert.match($("#dialog").textContent, /tracker.test/);
  $("[data-do=filter-site]").click();
  assert.deepEqual(last().filterExceptions, ["https://example.org"]);
  assert.deepEqual(
    messages.findLast((m) => m.action === "policy").exceptions,
    last().filterExceptions,
  );
  w.act("private");
  w.navigate("https://example.org/");
  w.act("protection");
  assert.equal($("#dialog [data-do=filter-site]"), null);
  assert.doesNotMatch($("#dialog").textContent, /tracker.test/);
});
test("Les réglages de remplissage et de mot de passe sont indépendants", (t) => {
  const { w, $, messages } = ui(t);
  w.act("passwords");
  for (const [key, value] of [
    ["passwords", "true"],
    ["autofill", "false"],
  ]) {
    const select = $("[data-pref=" + key + "]");
    select.value = value;
    select.dispatchEvent(new w.Event("change", { bubbles: true }));
  }
  const policy = messages.findLast((m) => m.action === "policy");
  assert.equal(policy.passwords, true);
  assert.equal(policy.autofill, false);
});
test("Couleur de l’espace, animations et barre d’outils sont mémorisées", (t) => {
  const { w, $, last } = ui(t);
  w.act("settings");
  const color = $("#space-color");
  color.value = "#1473bb";
  color.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert.equal(last().customColors.Personnel, "#1473bb");
  const motion = $("[data-pref=motion]");
  motion.value = "off";
  motion.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert.equal($("html").dataset.motion, "off");
  w.act("customize-tools");
  $("[data-tool=downloads]").click();
  assert.ok($("#toolbar [data-do=downloads]").hidden);
  assert.ok(last().hiddenTools.includes("downloads"));
  w.act("reset-tools");
  assert.ok(!$("#toolbar [data-do=downloads]").hidden);
});
test("ACE Boost indique la charge du processus et protège les transferts", (t) => {
  const { w, $, messages } = ui(t);
  w.navigate("example.org");
  w.act("new");
  w.aceReceive({ event: "progress", id: 1, transfer: 5, percent: 50 });
  w.act("boost");
  w.aceReceive({
    event: "memory",
    rows: [{ ids: [1], bytes: 2097152, cpu: 12.4 }],
  });
  assert.match($("#dialog").textContent, /CPU 12,4 %/);
  w.act("snooze-idle");
  assert.ok(!messages.some((m) => m.action === "sleep"));
});
test("La synchronisation reprend les modifications faites pendant une fusion", (t) => {
  const { w, $, messages } = ui(t);
  w.act("sync-choose");
  const first = messages.at(-1);
  w.aceReceive({
    event: "synced",
    generation: first.generation,
    items: [],
    choose: true,
  });
  w.act("sync-now");
  const round = messages.findLast((m) => m.action === "sync");
  w.navigate("example.org");
  w.act("star");
  w.aceReceive({ event: "synced", generation: round.generation, items: [] });
  const next = messages.findLast((m) => m.action === "sync");
  assert.ok(next.generation > round.generation);
  assert.equal(next.items.length, 1);
  w.aceReceive({
    event: "synced",
    generation: next.generation,
    items: next.items,
  });
  w.act("sync-settings");
  assert.match($("#sync-status").textContent, /Dernière synchronisation/);
});

test("Les sessions regroupent les fenêtres standard et excluent les onglets privés", (t) => {
  const { w, last, messages } = ui(t, {}, false, false, undefined, {
    windowId: 1,
  });
  w.navigate("example.org");
  w.add(true, "https://secret.test/");
  w.aceReceive({ event: "windows", ids: [1, 2] });
  w.collectGroup("Travail");
  const { request } = messages.findLast((m) => m.action === "list-tabs");
  w.aceReceive({
    event: "tab-list",
    source: 2,
    request,
    tabs: [{ url: "https://two.test/" }],
  });
  assert.equal(last().sessions[0].groups.length, 2);
  assert.ok(!JSON.stringify(last().sessions).includes("secret.test"));
  w.act("open-session", "0");
  assert.equal(messages.at(-1).groups[1][0].url, "https://two.test/");
});
test("Une session restaurée ne charge que l’onglet choisi", (t) => {
  const { messages } = ui(t, {}, false, false, undefined, {
    savedTabs: [
      { url: "https://one.test/" },
      { url: "https://two.test/", selected: true },
    ],
  });
  assert.deepEqual(
    messages.filter((m) => m.action === "open").map((m) => m.url),
    ["https://two.test/"],
  );
});
test("La barre des favoris regroupe les dossiers et disparaît en privé", (t) => {
  const { w, $ } = ui(t, {
    bookmarks: [{ url: "https://example.org/", title: "Test" }],
  });
  w.act("toggle-bar");
  w.act("folder-edit", "0");
  $("#choose-folder input").value = "Travail";
  $("#choose-folder").requestSubmit();
  assert.match($("#favorites-bar").textContent, /Travail/);
  $("#favorites-bar button").click();
  assert.equal($('[data-do="bar-visit"]').textContent, "Test");
  w.act("private");
  assert.equal($("#favorites-bar").hidden, true);
});
test("Le dernier transfert libère l’onglet fermé", (t) => {
  const { w, messages } = ui(t);
  w.navigate("example.org");
  const progress = (transfer, percent) =>
    w.aceReceive({ event: "progress", id: 1, transfer, percent });
  progress(8, 20);
  progress(9, 30);
  w.act("close");
  assert.ok(messages.some((m) => m.action === "detach" && m.id === 1));
  for (const transfer of [8, 9]) {
    progress(transfer, null);
    w.aceReceive({ event: "download", id: 1, ok: true, name: "test" });
    assert.equal(
      messages.filter((m) => m.action === "drop" && m.id === 1).length,
      transfer - 8,
    );
  }
});
test("Le mode lecture échappe le contenu et accepte les raccourcis personnalisés", (t) => {
  const { w, $, messages } = ui(t, { bindings: ["default-browser", "reader"] });
  w.navigate("example.org");
  w.shortcut(113, true);
  const req = messages.findLast((m) => m.action === "reader");
  w.aceReceive({ ...req, event: "reader", text: "<i>texte</i>" });
  assert.equal($("#reader-view article p").textContent, "<i>texte</i>");
  w.act("reader-close");
  assert.equal($("#reader-view"), null);
});
test("ACE AI utilise uniquement les onglets standard choisis", (t) => {
  const { w, $, messages } = ui(t, { aiModel: "qwen3:8b" });
  w.navigate("example.org");
  w.add(true, "https://hidden.test/");
  w.add(false, "https://other.test/");
  w.act("ask-tabs");
  $("#ask-tabs input").value = "Comparer";
  $("#ask-tabs [type=checkbox]").checked = true;
  $("#ask-tabs").requestSubmit();
  const msg = messages.findLast((m) => m.action === "assistant");
  assert.equal(msg.model, "qwen3:8b");
  assert.equal(msg.tabs.length, 2);
  assert.ok(!JSON.stringify(msg).includes("hidden.test"));
});
test("Une traduction conserve les formulaires et les modifications de la page", (t) => {
  const dom = new JSDOM(
    "<p> Hello </p><p>World</p><form>Secret</form><div contenteditable>Privé</div>",
    { url: "https://site.test/", runScripts: "outside-only" },
  );
  const w = dom.window;
  t.after(() => w.close());
  w.HTMLElement.prototype.getClientRects = () => [{}];
  const run = w.eval(read("ui/translate-page.js")),
    url = w.location.href;
  assert.deepEqual(Array.from(run("read", url, 2).rows), ["Hello", "World"]);
  assert.equal(run("apply", url, 1, ["A", "B"]), 0);
  assert.equal(run("apply", url + "other", 2, ["A", "B"]), null);
  w.document.querySelectorAll("p")[1].textContent = "Autre";
  assert.equal(run("apply", url, 2, ["<b>Bonjour</b>", "Monde"]), 1);
  assert.equal(w.document.querySelector("b"), null);
  run("restore", url);
  assert.equal(w.document.querySelector("p").textContent, " Hello ");
  assert.equal(w.document.querySelectorAll("p")[1].textContent, "Autre");
});
test("YouTube utilise la transcription, jamais les commentaires", (t) => {
  const dom = new JSDOM(
    '<p>Commentaire</p><ytd-transcript-segment-renderer><span class="segment-text">Bonjour</span></ytd-transcript-segment-renderer>',
    { url: "https://www.youtube.com/watch?v=abc", runScripts: "outside-only" },
  );
  t.after(() => dom.window.close());
  assert.equal(dom.window.eval(read("ui/transcript.js")).text, "Bonjour");
});

test("Le code du compte ACE ne part ni dans les réglages ni dans les prochaines synchronisations", (t) => {
  const { w, messages, $, last } = ui(t);
  w.act("account-create");
  $("#account-form input").value = "Famille";
  $("#account-form").requestSubmit();
  const req = messages.findLast((m) => m.action === "account-create");
  assert.equal(req.name, "Famille");
  const code = "X".repeat(43);
  w.aceReceive({
    event: "synced",
    generation: req.generation,
    items: [],
    account: "Famille",
    code,
    choose: true,
  });
  assert.equal($("#link-code").value, code);
  assert.equal(last().syncAccount, "Famille");
  w.act("sync-settings");
  assert.equal($("#link-code"), null);
  assert.equal($('[data-do="sync-choose"]'), null);
  w.act("sync-now");
  assert.ok(!JSON.stringify(messages).includes(code));
});
test("Une erreur de liaison ne démarre aucune synchronisation en clair", (t) => {
  const { w, messages, $ } = ui(t);
  w.act("account-link");
  $("#account-form input").value = "Y".repeat(43);
  $("#account-form").requestSubmit();
  const req = messages.findLast((m) => m.action === "account-link");
  assert.ok(req);
  w.aceReceive({ event: "sync-error", generation: req.generation });
  w.syncNow();
  assert.ok(
    !messages.some((m) => m.action === "sync" || m.action === "sync-choose"),
  );
  assert.equal($("#account-form"), null);
});

test("La mémoire des miniatures est bornée à quatre onglets", (t) => {
  const { w } = ui(t, { previews: true });
  for (let i = 0; i < 20; i++) {
    w.add(false, "https://example.org/" + i);
    w.aceReceive({
      event: "thumbnail",
      id: w.eval("active().id"),
      url: "https://example.org/" + i,
      image: "png",
    });
  }
  assert.equal(w.eval("s.tabs.filter(t=>t.thumbnail).length"), 4);
});

test("Accueil, météo volontaire et mois du calendrier", (t) => {
  const { w, $, messages, last } = ui(t);
  assert.ok($("#hub-clock"));
  assert.ok(!messages.some((m) => m.action === "weather"));
  w.act("hub-calendar");
  assert.ok($(".days .today"));
  w.act("hub-month", "1");
  assert.equal($(".days .today"), null);
  w.act("hub-widgets");
  $("#weather-city input").value = "Casablanca";
  $("#weather-city").requestSubmit();
  assert.equal(last().weatherCity, "Casablanca");
  assert.equal(messages.filter((m) => m.action === "weather").length, 1);
  w.aceReceive({
    event: "weather",
    city: "Casablanca",
    data: { city: "Casablanca", temp: 20, code: 0 },
  });
  assert.match($("#conditions").textContent, /20 °C/);
  w.add(true);
  assert.equal($("#conditions"), null);
  assert.equal($("#hub-clock"), null);
});
test("Notes et citations restent locales, le privé et les résultats périmés sont exclus", (t) => {
  const { w, $, last, messages } = ui(t);
  w.navigate("https://example.org");
  w.act("hub-notes");
  $("#hub-note textarea").value = "Mon brouillon";
  $("#hub-note").requestSubmit();
  assert.equal(last().notes[0].text, "Mon brouillon");
  w.act("hub-mark");
  const cmd = messages.findLast((m) => m.action === "highlight");
  w.aceReceive({ ...cmd, event: "highlight", quote: "<img src=x>" });
  assert.equal(last().notes[0].quote, "<img src=x>");
  assert.equal($(".note img"), null);
  w.add(true, "https://test.invalid/");
  w.aceReceive({ ...cmd, event: "highlight", quote: "autre" });
  w.act("hub-notes");
  w.act("hub-flow");
  assert.equal($("#hub-note"), null);
  assert.equal(last().notes.length, 2);
  assert.ok(!messages.some((m) => m.action.startsWith("flow-")));
});
test("Vault exige une vérification, ignore les réponses tardives et ouvre en privé", (t) => {
  const { w, $, messages, last } = ui(t);
  const items = [{ url: "https://secret.example/", title: "Test" }];
  w.act("hub-unlock");
  const request = messages.at(-1).request;
  w.dismiss();
  w.aceReceive({ event: "vault", request, items });
  assert.equal($("[data-do=hub-private]"), null);
  w.act("hub-unlock");
  w.aceReceive({ event: "vault", request: messages.at(-1).request, items });
  $("[data-do=hub-private]").click();
  assert.ok(w.eval("active().private"));
  assert.doesNotMatch(JSON.stringify(last()), /secret.example/);
});
test("Le budget ne compte chaque processus qu’une fois et épargne les médias", (t) => {
  const { w, messages } = ui(t, { ramBudget: "512" });
  for (let i = 0; i < 4; i++) w.add(false, "https://example.org/" + i);
  w.eval(
    "for(const t of s.tabs){t.loading=false;t.used=Date.now()-30000} s.tabs[1].playing=true;s.tabs[2].progress=10",
  );
  const ids = w.eval("s.tabs.slice(1).map(t=>t.id)");
  w.aceReceive({ event: "memory", rows: [{ ids, bytes: 400 * 1048576 }] });
  assert.ok(!messages.some((m) => m.action === "sleep"));
  w.aceReceive({ event: "memory", rows: [{ ids, bytes: 550 * 1048576 }] });
  assert.deepEqual(
    messages.filter((m) => m.action === "sleep").map((m) => m.id),
    [ids[2]],
  );
});
test("Gaming suit le signal Windows sans écraser les préférences", (t) => {
  const { w, $, messages } = ui(t, { gameMode: "auto" });
  assert.ok(messages.some((m) => m.action === "gaming"));
  w.aceReceive({ event: "gaming", on: true });
  assert.ok($("body").classList.contains("saver"));
  w.aceReceive({ event: "gaming", on: false });
  assert.ok(!$("body").classList.contains("saver"));
});
test("Les sources accompagnent la réponse IA, l’historique est facultatif et effaçable", (t) => {
  const { w, $, messages, last } = ui(t, { chatHistory: true });
  w.navigate("https://a.test");
  w.add(false, "https://b.test");
  w.eval('analyze("multi","Pourquoi ?",s.tabs.map(({id,url})=>({id,url})))');
  const a = messages.findLast((x) => x.action === "assistant");
  w.aceReceive({ ...a, event: "assistant", text: "Réponse [1]" });
  assert.equal(last().chats.length, 1);
  assert.equal(w.document.querySelectorAll(".sources button").length, 2);
  w.act("hub-forget");
  assert.equal(last().chats.length, 0);
});
test("Nettoyage ciblé des liens, conservation des signatures et de l’encodage", (t) => {
  const { w, messages } = ui(t);
  w.navigate("https://example.org/?a=x%20y&utm_source=ads&gclid=abc&a=b#part");
  assert.equal(
    messages.findLast((m) => m.action === "open").url,
    "https://example.org/?a=x%20y&a=b#part",
  );
  const signed = "https://example.org/?utm_medium=abc&X-Amz-Signature=123";
  assert.equal(w.stripTracking(signed), signed);
  w.eval("s.cleanLinks=false");
  w.navigate("https://example.org/?fbclid=13");
  assert.equal(
    messages.findLast((m) => m.action === "open").url,
    "https://example.org/?fbclid=13",
  );
});
test("Statistiques et lecteurs respectent les frontières de navigation privée", (t) => {
  const { w, $, messages } = ui(t);
  w.navigate("https://music.test/");
  const id = w.eval("s.active");
  w.aceReceive({ event: "blocked", id, host: "public.test" });
  w.aceReceive({ event: "audio", id, playing: true });
  w.act("hub-media");
  $('#dialog [data-val$="/toggle"]').click();
  assert.ok(messages.some((m) => m.action === "media-toggle" && m.id === id));
  w.dismiss();
  w.add(true, "https://p.test");
  w.aceReceive({
    event: "blocked",
    id: w.eval("s.active"),
    host: "secret.test",
  });
  w.act("hub-media");
  assert.equal($('#dialog [data-val$="/toggle"]'), null);
  w.dismiss();
  w.switchTo(id);
  w.act("hub-privacy");
  assert.match($("#dialog").textContent, /public\.test/);
  assert.doesNotMatch($("#dialog").textContent, /secret\.test/);
});
test("Classement proposé avant application et séparation des profils", (t) => {
  const { w, last, messages } = ui(t);
  w.navigate("https://github.com/");
  w.add(false, "https://youtube.com/");
  w.act("hub-topics");
  assert.equal(last().tabs[0].group, "");
  w.act("hub-classify");
  assert.equal(last().tabs[0].group, "Développement");
  assert.equal(last().tabs[1].group, "Musique et vidéo");
  w.act("hub-profile", "work");
  assert.equal(messages.at(-1).kind, "work");
});

test("Canvas conserve ses notes et libère les vues en quittant", (t) => {
  const { w, $, last, messages } = ui(t);
  w.navigate("https://example.org/a");
  w.act("desk-add");
  assert.ok($(".board"));
  w.act("desk-note");
  const el = $(".card2 textarea");
  el.value = "Important";
  el.dispatchEvent(new w.Event("input", { bubbles: true }));
  el.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert.equal(last().board[1].text, "Important");
  $("[data-do=desk-live]").click();
  const id = messages.findLast((m) => m.action === "open").id;
  w.act("new");
  assert.ok(messages.some((m) => m.action === "drop" && m.id === id));
  w.add(true);
  w.act("desk-board");
  assert.equal($(".board"), null);
});
test("Split garde quatre pages visibles et protège les quatre de la veille", (t) => {
  const { w, $, messages } = ui(t);
  for (let i = 0; i < 4; i++) w.add(false, "https://example.org/" + i);
  w.act("desk-grid");
  $("#desk-grid").requestSubmit();
  assert.equal(w.document.querySelectorAll(".pane").length, 4);
  w.eval("s.tabs.forEach(t=>{t.used=1;t.loading=false})");
  w.suspendIdle(true);
  assert.ok(!messages.some((m) => m.action === "sleep"));
  w.aceReceive({ event: "focused", id: w.eval("gridIds[2]") });
  w.render(false);
  assert.equal(w.document.querySelectorAll(".pane").length, 4);
  w.act("split");
  assert.equal(w.document.querySelectorAll(".pane").length, 1);
});
test("Timeline et projets excluent les adresses privées et les identifiants", (t) => {
  const { w, last, messages } = ui(t, { recordTime: true });
  w.add(true, "https://secret.test");
  w.add(false, "https://a:b@test.org");
  w.add(false, "https://ok.test");
  w.checkpoint();
  w.checkpoint("Bureau");
  const state = last();
  assert.equal(state.timeline[0].pages.length, 1);
  w.act("desk-restore", state.projects[0].id);
  assert.equal(messages.at(-1).groups[0][0].url, "https://ok.test");
});
test("Réglages recherchables et changement de langue sans traduire les notes", async (t) => {
  const { w, $ } = ui(t);
  w.act("settings");
  w.filterPrefs("Batterie");
  assert.ok(
    $(".pref-items [data-pref=battery]").closest("label").hidden === false,
  );
  const select = $("[data-pref=language]");
  select.value = "ar";
  select.dispatchEvent(new w.Event("change", { bubbles: true }));
  await Promise.resolve();
  assert.equal(w.document.documentElement.lang, "ar");
  assert.match($(".page h1").textContent, /الإعدادات/);
});
test("Un dossier cloud ne reçoit ni historique ni onglet privé", (t) => {
  const { w, messages } = ui(t, {
    syncOn: true,
    syncAccount: "A",
    deviceName: "Test",
    history: [{ url: "https://secret.test/", title: "secret" }],
  });
  w.publishDevice();
  const d = messages.findLast((m) => m.action === "device-publish").data;
  assert.equal(d.id.length, 32);
  assert.equal(d.history, undefined);
  assert.equal(d.tabs, undefined);
  assert.equal(d.chats, undefined);
  w.add(true);
  const before = messages.length;
  w.publishDevice();
  assert.equal(messages.length, before);
});
test("Les actions de la conversation nécessitent une confirmation", (t) => {
  const { w, $ } = ui(t);
  w.act("desk-ai");
  $("#assistant-line input").value = "Ouvre les paramètres";
  $("#assistant-line").requestSubmit();
  assert.equal($("#overlay").className, "proposal");
  assert.equal($("#pref-search"), null);
  $("[data-do=desk-run]").click();
  assert.ok($("#pref-search"));
});
test("Verrouiller masque les panneaux et ne déverrouille que sur réponse native", (t) => {
  const { w, $, messages } = ui(t);
  w.aceReceive({ event: "lock", locked: true });
  $("#unlock").click();
  assert.equal(messages.at(-1).action, "unlock");
  assert.ok($("body").classList.contains("locked"));
  w.aceReceive({ event: "lock", locked: false });
  assert.ok($("#lock-screen").hidden);
});
test("Les cookies affichés ne persistent pas et les permissions sont bornées au site", (t) => {
  const { w, messages, last } = ui(t);
  w.navigate("https://example.org/");
  w.act("permissions");
  w.act("desk-once", "camera");
  assert.equal(messages.at(-1).origin, "https://example.org");
  assert.equal(messages.at(-1).action, "temporary");
  w.act("desk-cookies");
  assert.equal(messages.at(-1).action, "cookies");
  assert.equal(last().siteCookies, undefined);
});
test("Un projet distingue deux onglets de même adresse et restaure la mosaïque", (t) => {
  const { w, $, last } = ui(t);
  w.add(false, "https://example.org/");
  w.add(false, "https://example.org/");
  w.act("desk-grid");
  $("#desk-grid").elements.width.value = "66";
  $("#desk-grid").requestSubmit();
  w.checkpoint("Double");
  const x = last().projects[0];
  assert.equal(new Set(x.grid).size, 2);
  const restored = ui(t, {}, false, false, undefined, {
    savedTabs: x.pages,
    project: x,
  });
  assert.equal(restored.w.document.querySelectorAll(".pane").length, 2);
  assert.equal(restored.w.eval("gridRatio"), 66);
});
test("Recherche de visites en français, anglais et arabe par jour local", (t) => {
  const day = new Date();
  day.setDate(day.getDate() - 1);
  day.setHours(12, 0, 0, 0);
  const { w } = ui(t, {
    history: [
      {
        url: "https://example.org/",
        title: "Cuisine Cooking الطبخ",
        time: +day / 1000,
      },
    ],
  });
  for (const q of [
    "Sites de cuisine visités hier",
    "Cooking sites visited yesterday",
    "مواقع الطبخ التي زرتها أمس",
  ])
    assert.equal(w.findVisits(q).length, 1, q);
  assert.equal(w.findVisits("Cooking today").length, 0);
});
test("Une sauvegarde locale restaure Canvas sans importer de PDF ni de carte invalide", (t) => {
  const { w, $ } = ui(t);
  w.act("desk-board");
  w.act("desk-note");
  const copy = w.deviceData(true);
  const other = ui(t);
  other.w.previewCopy({
    ...copy,
    board: [{ kind: "note", id: '"><img>', text: "Erreur" }],
  });
  assert.equal(other.$("[data-do=desk-accept-copy]"), null);
  other.w.previewCopy(copy);
  other.$("[data-do=desk-accept-copy]").click();
  assert.equal(other.last().board.length, 1);
  assert.ok($(".card2 textarea"));
});
test("La bibliothèque attend la confirmation de l’installation", (t) => {
  const disabled = ui(t);
  disabled.w.act("desk-install-yes", "reading");
  assert.ok(!disabled.messages.some((m) => m.action === "add-extension"));
  const { w, $, messages } = ui(
    t,
    { extensions: true },
    false,
    false,
    undefined,
    { extensions: true },
  );
  w.act("desk-library");
  $("[data-do=desk-install][data-val=reading]").click();
  assert.ok(!messages.some((m) => m.action === "add-extension"));
  $("[data-do=desk-install-yes]").click();
  assert.equal(
    messages.findLast((m) => m.action === "add-extension").builtin,
    "reading",
  );
});

test("Infinity déplace le point de vue, zoome et rend le Markdown sans interpréter les balises", (t) => {
  const { w, $ } = ui(t);
  w.act("desk-board");
  w.act("desk-note");
  const note = $(".card2 textarea");
  note.value = "# Étape\n**A** <img src=x>";
  note.dispatchEvent(new w.Event("input", { bubbles: true }));
  $("[data-do=inf-card]").click();
  assert.equal($(".mdtext h3").textContent, "Étape");
  assert.equal($(".mdtext strong").textContent, "A");
  assert.equal($(".mdtext img"), null);
  w.act("inf-more");
  assert.equal(w.eval("camera.z"), 1.25);
  w.act("inf-center");
  assert.equal(w.eval("camera.z"), 1);
});
test("Agenda persiste les rappels et ne les révèle pas en privé", (t) => {
  const { w, $, last } = ui(t);
  w.act("inf-plan");
  $("#new-task input").value = "Train";
  $("#new-task").requestSubmit();
  assert.equal(last().tasks[0].text, "Train");
  $("[data-do=inf-done]").click();
  assert.ok(last().tasks[0].done);
  w.act("cancel");
  w.add(true);
  w.act("inf-plan");
  assert.equal($("#new-task"), null);
});
test("Memory exclut l’historique par défaut et refuse les captures d’une page qui a changé", (t) => {
  const { w, $, messages } = ui(t, {
    history: [
      {
        url: "https://example.org",
        title: "Ancienne adresse",
        time: Date.now() / 1000,
      },
    ],
  });
  assert.ok(!w.memoryRows("ancienne").includes("Ancienne adresse"));
  w.navigate("https://example.com/");
  w.act("inf-archive");
  const m = messages.findLast((x) => x.action === "archive");
  w.aceReceive({
    ...m,
    event: "archive",
    url: "https://example.org/",
    text: "À ignorer",
  });
  assert.equal(w.eval("s.library.length"), 0);
  w.aceReceive({ ...m, event: "archive", text: "Bonjour hors ligne" });
  w.act("inf-memory");
  $("#recall").value = "bonjour";
  $("#recall").dispatchEvent(new w.Event("input", { bubbles: true }));
  $("[data-do=inf-read]").click();
  assert.match($(".mdtext").textContent, /Bonjour hors ligne/);
});
test("Agent attend l’accord et abandonne un plan si l’adresse a changé", (t) => {
  const { w, $, messages } = ui(t);
  w.navigate("https://example.org/");
  w.agentProposal("Enregistre ma fenêtre et vide le cache");
  assert.ok($("[data-do=orb-confirm]"));
  assert.equal(w.eval("s.projects.length"), 0);
  w.navigate("https://example.net/");
  w.act("orb-confirm");
  assert.equal(w.eval("s.projects.length"), 0);
  w.agentProposal("Enregistre ma fenêtre et vide le cache");
  $("[data-do=orb-confirm]").click();
  assert.equal(w.eval("s.projects.length"), 1);
  assert.equal(messages.filter((x) => x.action === "empty-cache").length, 1);
});
test("Automations retire les pages privées et valide la routine avant restauration", (t) => {
  const { w, $, messages } = ui(t);
  w.add(true, "https://private.example");
  w.add(false, "https://public.example");
  w.act("inf-routines");
  $("#new-routine input").value = "Matin";
  $("#new-routine").requestSubmit();
  $("[data-do=inf-run]").click();
  assert.equal(messages.filter((x) => x.action === "restore-group").length, 0);
  $("[data-do=inf-confirm]").click();
  assert.equal(messages.at(-1).groups[0].length, 1);
});
test("Live ne partage ni les pièces jointes ni les adresses contenant des identifiants", (t) => {
  const { w, messages } = ui(t);
  const card = {
    kind: "url",
    text: "Test",
    id: "a",
    x: 2,
    y: 3,
    url: "https://site.test/",
  };
  const cards = w.liveCards([
    card,
    { ...card, url: "https://a:b@site.test/" },
    { ...card, kind: "pdf" },
    { ...card, kind: "image" },
  ]);
  assert.equal(cards.length, 1);
  w.add(true);
  w.act("relay-live");
  assert.ok(!messages.some((x) => x.action === "relay"));
});
test("Distinction entre la publication volontaire et la fusion dans ACE Cloud", (t) => {
  const { w, $, messages } = ui(t);
  w.act("relay-cloud");
  const req = messages.at(-1);
  assert.equal(req.op, "list");
  w.aceReceive({
    event: "relay",
    request: req.request,
    response: { id: "a", devices: [], entries: [], owner: true },
  });
  assert.ok($("[data-do=relay-invite]"));
  assert.ok(!messages.some((x) => x.op === "write"));
});
test("Le verrou au démarrage nécessite une vérification native", (t) => {
  const { w, $, messages } = ui(t);
  w.act("orb-gate");
  assert.equal(w.eval("profileGate"), false);
  $("[data-do=orb-authorize]").click();
  assert.equal(messages.at(-1).action, "profile-gate");
  assert.equal(w.eval("profileGate"), false);
  w.aceReceive({ event: "profile-gate", enabled: true });
  assert.equal(w.eval("profileGate"), true);
});
test("Le budget d’onglets protège les pages visibles et la lecture audio", (t) => {
  const { w, messages } = ui(t, { maxAwake: 1 });
  for (let i = 0; i < 4; i++) w.add(false, "https://example.org/" + i);
  w.eval(
    "s.tabs.forEach(t=>{t.used=1;t.loading=false});s.tabs[1].playing=true",
  );
  w.enforceLimit();
  const ids = messages.filter((m) => m.action === "sleep").map((m) => m.id);
  assert.ok(ids.length > 0);
  assert.ok(!ids.includes(w.eval("s.tabs[1].id")));
  assert.ok(!ids.includes(w.eval("s.active")));
});

test("La barre conserve les nœuds non modifiés et réagit au regroupement", (t) => {
  const { w, $ } = ui(t);
  w.add(false, "https://a.example");
  w.add(false, "https://b.example");
  const first = $(".tab"),
    id = first.dataset.id;
  w.eval("active().title='Mis à jour';strip()");
  assert.equal($(".tab"), first);
  assert.equal($(".tab.active span").textContent, "Mis à jour");
  w.eval("active().group='Documentation';strip()");
  assert.ok(
    [...w.document.querySelectorAll(".label")].some(
      (e) => e.textContent === "Documentation",
    ),
  );
  assert.equal($(".tab").dataset.id, id);
});
test("L’exemple Infinity se crée sur un tableau vide et préserve ensuite les cartes", (t) => {
  const { w, $, last } = ui(t);
  w.act("desk-board");
  $("[data-do=inf-example]").click();
  assert.equal(last().board.length, 3);
  w.act("inf-example");
  assert.equal(last().board.length, 3);
});

test("Aurora · la grille et la sélection survivent au changement d’espace et de fenêtre", (t) => {
  const { w, last } = ui(t, {
    spaces: ["A", "B"],
    space: "A",
    active: 2,
    tabs: [1, 2, 3].map((id) => ({
      id,
      space: id === 3 ? "B" : "A",
      url: "https://example.org/" + id,
    })),
  });
  w.eval("gridIds=[1,2]; secondary=1; gridRatio=62;render()");
  w.chooseSpace(1);
  assert.equal(w.eval("s.active"), 3);
  w.chooseSpace(0);
  assert.equal(w.eval("s.active"), 2);
  assert.equal(w.eval("secondary"), 1);
  assert.equal(w.eval("gridRatio"), 62);
  const second = ui(t, last(), false, false, undefined, { windowId: 5 });
  assert.equal(second.w.eval("secondary"), 5000001);
  assert.equal(second.w.eval("gridRatio"), 62);
  w.act("private");
  assert.ok(!JSON.stringify(last().spaceLayouts).includes('"active":4'));
});
test("Aurora · l’activité respecte groupes, épingles et onglets privés", (t) => {
  const { w } = ui(t, { activityGroups: true });
  assert.equal(w.activityGroup({ playing: true }), "En lecture");
  assert.equal(w.activityGroup({ playing: true, private: true }), "Onglets");
  assert.equal(w.activityGroup({ progress: 1, group: "Projet" }), "Projet");
  assert.equal(w.activityGroup({ asleep: true, pin: true }), "Épinglés");
  assert.equal(w.activityGroup({ asleep: true }), "En veille");
});
test("Aurora · modules, écrans et mode ultra-léger", (t) => {
  const { w, $, messages, last } = ui(t);
  $(".aurora-badge").click();
  assert.equal(messages.at(-1).action, "screens");
  w.aceReceive({
    event: "screens",
    items: [{ width: 2560, height: 1440, scale: 1.25, current: true }],
  });
  $("#screen-list button").click();
  assert.equal(messages.at(-1).side, 0);
  w.act("aurora-up", "find-tabs");
  assert.equal(last().toolbarOrder[0], "find-tabs");
  w.act("aurora-toggle", "split");
  assert.ok($('#toolbar [data-do="split"]').hidden);
  const lite = $('[data-pref="performanceMode"]');
  lite.value = "eco";
  lite.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert.ok(w.document.body.classList.contains("ultra"));
  assert.equal($(".moment"), null);
  assert.equal(w.adaptiveDelay({}), 1);
});
test("Aurora · une seule mise à jour en attente par image", (t) => {
  const { w } = ui(t);
  const frames = [];
  let paints = 0;
  w.requestAnimationFrame = (cb) => frames.push(cb);
  const update = w.perFrame(() => paints++);
  for (let i = 0; i < 200; i++) update();
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.equal(paints, 1);
  update();
  assert.equal(frames.length, 1);
});

test("Aurora · Chromium présente les réglages pris en charge", (t) => {
  const { w, $ } = ui(t, {}, false, false, undefined, {
    runtime: "chromium",
    webviewVersion: "156.0.8078.159",
  });
  w.act("settings");
  assert.ok($('[data-pref="performanceMode"]'));
  assert.equal($('[data-pref="block_ads"]'), null);
  assert.equal(w.eval("s.suspend"), false);
  w.act("about");
  assert.match($("main").textContent, /Chromium 156/);
  w.act("menu");
  assert.ok($('#dialog [data-do="passwords"]').hidden);
  assert.ok(!$('#dialog [data-do="aurora"]').hidden);
});

test("Continuity · partage volontaire et exclusion des sessions privées et invitations", (t) => {
  const { w, $, messages } = ui(t);
  w.navigate("https://example.org/");
  w.act("everywhere");
  const request = messages.at(-1);
  assert.equal(request.slot, "links");
  w.aceReceive({
    event: "relay",
    request: request.request,
    response: {
      rev: 1,
      data: [
        { url: "https://site.example/", title: "Mobile" },
        { url: "https://other.example/", private: true },
        { url: "javascript:alert(1)" },
      ],
    },
  });
  assert.equal($("#handoff").querySelectorAll("button").length, 1);
  assert.equal(
    messages.some((m) => m.op === "write"),
    false,
  );
  w.act("everywhere-post");
  w.aceReceive({
    event: "relay",
    request: messages.at(-1).request,
    response: { rev: 1, data: [] },
  });
  assert.equal(messages.at(-1).op, "write");
  assert.equal(messages.at(-1).data[0].url, "https://example.org/");
  assert.equal(
    w.shareable({
      url: "https://example.org/#" + "a".repeat(43) + "." + "b".repeat(43),
    }),
    false,
  );
  w.act("private");
  const n = messages.length;
  w.act("everywhere");
  assert.ok(!messages.slice(n).some((m) => m.action === "relay"));
});
test("Continuity · vérifie l’origine du compagnon avant la transmission", (t) => {
  const { w } = ui(t);
  for (const x of [
    "https://user:a@site.test",
    "http://server.test",
    "https://site.test/path",
    "https://site.test/#secret",
  ])
    assert.equal(w.validRelay(x), false);
  assert.equal(w.validRelay("https://mobile.example.org"), true);
});

test("ONE : recherche locale, carnet, routine et outil personnalisé", async (t) => {
  const { w, $, messages, last } = ui(t, {
    search_engine: "origin",
    suggestions: "online",
  });
  type(w, $("#search input"), "python");
  await delay();
  assert.match($("#dialog").textContent, /Python/);
  submit(w, $("#search"));
  assert.match($(".hit strong").textContent, /Python/);
  assert.ok(
    !messages.some((m) => ["suggest", "search", "open"].includes(m.action)),
  );
  w.act("origin-routine");
  assert.ok(last().routines[0].pages[0].url.startsWith("https://"));
  w.act("cancel");
  w.act("origin-brief");
  assert.match(last().board.at(-1).text, /python.org/);
  w.act("one");
  w.act("one-builder");
  const inputs = w.document.querySelectorAll("#origin-tool input");
  type(w, inputs[0], "Code");
  type(w, inputs[1], "site:python.org");
  submit(w, $("#origin-tool"));
  w.act("one-open", "0");
  assert.match($(".hit small").textContent, /python.org/);
  w.navigate("2*(3+4)");
  assert.match($("#hits").textContent, /14/);
});

test("Intelligence : consentement, calcul et synthèse locale", (t) => {
  const { w, $, messages } = ui(t);
  w.act("lab-editor");
  const f = $("#one-doc");
  f.elements.text.value = "Quantité;Prix\n1;10,5\n2;12";
  f.elements.mode.value = "table";
  submit(w, f);
  assert.match($("#one-output").value, /22.5/);
  f.elements.mode.value = "meeting";
  submit(w, f);
  assert.ok(!messages.some((m) => m.action === "one-text"));
  f.elements.consent.checked = true;
  submit(w, f);
  const request = messages.findLast((m) => m.action === "one-text");
  assert.equal(request.mode, "meeting");
  w.aceReceive({
    event: "one-text",
    request: request.request,
    text: "Compte rendu",
  });
  assert.equal($("#one-output").value, "Compte rendu");
});
test("Automate : permissions, exécution unique, journal et baisse de prix", (t) => {
  const { w, $, messages, last } = ui(t);
  w.navigate("https://example.org/");
  w.act("lab-schedule");
  const f = $("#lab-plan");
  f.elements.title.value = "Matin";
  f.elements.at.value = "08:15";
  f.elements.page.checked = true;
  submit(w, f);
  const id = last().routines[0].id;
  w.oneTick(new Date(2026, 0, 1, 8, 15));
  assert.ok(!messages.some((m) => m.action === "restore-group"));
  w.act("lab-toggle", id);
  w.oneTick(new Date(2026, 0, 1, 8, 15));
  w.oneTick(new Date(2026, 0, 1, 8, 15));
  assert.equal(messages.filter((m) => m.action === "restore-group").length, 1);
  w.act("lab-price");
  const watch = messages.findLast((m) => m.action === "one-watch");
  for (const text of ["Prix 320,50 €", "Prix 315,00 €"])
    w.aceReceive({ ...watch, event: "one-watch", text });
  assert.match(last().oneJournal[0].text, /Baisse/);
});

test("ONE : mode local, classement facultatif et cartes au clavier", (t) => {
  const { w, $, last, messages } = ui(t, { oneAdaptive: true });
  w.navigate("ace://one");
  const local = $('[data-pref="oneLocal"]');
  local.value = "true";
  local.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert.equal(last().search_engine, "origin");
  assert.equal(last().oneLocal, true);
  w.act("lab-global");
  assert.ok(!messages.some((m) => m.action === "relay"));
  w.act("cancel");
  w.boardAdd("note", "Ma carte");
  const header = $(".card2 header[data-move]");
  const before = last().board[0].x;
  header.dispatchEvent(
    new w.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
  );
  assert.equal(last().board[0].x, before + 12);
});

test("ONE : capture volontaire des adresses publiques et arrêt explicite", (t) => {
  const { w, $ } = ui(t);
  w.act("lab-record");
  assert.equal($("#one-record").hidden, false);
  w.navigate("https://example.org/a?q=secret");
  w.navigate("https://example.org/path");
  w.navigate("https://example.org/path");
  w.act("lab-record");
  assert.equal($("#one-record").hidden, true);
  assert.equal(w.document.querySelectorAll("#lab-plan [name=page]").length, 1);
  assert.ok(!$("#lab-plan").textContent.includes("secret"));
});
test("Intelligence : micro simulé, accord et arrêt à la fermeture", (t) => {
  const { w, $ } = ui(t);
  let started = false;
  w.SpeechRecognition = class {
    processLocally = false;
    start() {
      assert.equal(this.processLocally, true);
      started = true;
    }
    abort() {
      started = false;
    }
  };
  w.act("lab-editor");
  $("#listen").click();
  assert.equal(started, false);
  $("#one-doc").elements.consent.checked = true;
  $("#listen").click();
  assert.equal(started, true);
  w.act("cancel");
  assert.equal(started, false);
});

test("Turbo · décharge après confirmation et rouvre seulement à la demande", (t) => {
  const { w, messages } = ui(t, { performanceMode: "balanced" });
  w.add(false, "https://example.org/a");
  const id = w.eval("s.active");
  w.add(false, "https://example.org/b");
  w.eval("s.tabs[1].used=1; s.tabs[1].loading=false");
  w.suspendIdle();
  assert.ok(messages.some((m) => m.action === "sleep" && m.id === id));
  w.suspendIdle();
  assert.ok(!messages.some((m) => m.action === "drop"));
  w.aceReceive({ event: "suspended", id, ok: true, discardable: true });
  w.eval("s.tabs[1].suspendedAt=Date.now()-29*60000");
  w.suspendIdle();
  assert.ok(!messages.some((m) => m.action === "drop"));
  w.eval("s.tabs[1].suspendedAt-=61000");
  w.suspendIdle();
  w.suspendIdle();
  assert.equal(
    messages.filter((m) => m.action === "drop" && m.id === id).length,
    1,
  );
  w.aceReceive({ event: "location", id, url: "https://example.org/obsolete" });
  w.switchTo(id);
  assert.equal(
    messages.filter((m) => m.action === "open" && m.id === id).length,
    2,
  );
  assert.equal(w.eval("active().url"), "https://example.org/a");
  assert.ok(!w.eval("active().unloaded"));
});
test("Turbo · sécurité, anciens profils et limites prioritaires", (t) => {
  const { w, messages } = ui(t, { ultra: true });
  assert.equal(w.eval("s.performanceMode"), "eco");
  for (let i = 0; i < 7; i++) w.add(false, "https://example.org/" + i);
  w.eval(
    "s.tabs.forEach(t=>{t.loading=false;t.used=1});s.tabs[1].pin=true;s.tabs[2].transfers=new Map([[1,{}]]);s.tabs[3].playing=true;s.tabs[4].private=true",
  );
  w.suspendIdle();
  const ids = messages.filter((m) => m.action === "sleep").map((m) => m.id);
  assert.deepEqual(ids, Array.from(w.eval("s.tabs.slice(5,7).map(t=>t.id)")));
  w.aceReceive({ event: "suspended", id: ids[0], ok: true });
  w.aceReceive({ event: "suspended", id: ids[1], ok: true, discardable: true });
  w.eval("s.tabs[6].suspendedAt=1;s.performanceMode='fast'");
  w.suspendIdle();
  w.eval("s.performanceMode='eco';s.suspend=false");
  w.suspendIdle();
  assert.ok(!messages.some((m) => m.action === "drop"));
  w.eval("s.suspend=true");
  w.suspendIdle();
  assert.deepEqual(
    messages.filter((m) => m.action === "drop").map((m) => m.id),
    [ids[1]],
  );
});
test("Turbo · une reprise annule la libération, même si la confirmation arrive tard", (t) => {
  const { w, messages } = ui(t);
  w.add(false, "https://example.org/");
  const id = w.eval("s.active");
  w.add();
  w.eval("s.tabs[1].loading=false");
  w.suspendIdle(true);
  w.switchTo(id);
  w.aceReceive({ event: "suspended", id, ok: true, discardable: true });
  assert.ok(!w.eval("active().asleep || active().suspendedAt"));
  assert.ok(messages.some((m) => m.action === "wake"));
});
test("Turbo · la page protège formulaires, cadres et médias", (t) => {
  const { window: w } = new JSDOM("<input value='initial'><video></video>", {
    runScripts: "outside-only",
  });
  t.after(() => w.close());
  const check = () => w.eval(read("ui/sleep-check.js"));
  assert.equal(check(), 0);
  w.eval(read("ui/page-activity.js"));
  assert.equal(check(), 2);
  const input = w.document.querySelector("input");
  input.value = "brouillon";
  assert.equal(check(), 0);
  input.value = "initial";
  const frame = w.document.createElement("iframe");
  w.document.body.append(frame);
  assert.equal(check(), 0);
  frame.remove();
  const video = w.document.querySelector("video");
  video.srcObject = {};
  assert.equal(check(), 0);
  video.srcObject = null;
  w.history.replaceState({}, "");
  assert.equal(check(), 1);
  input.dispatchEvent(new w.Event("input", { bubbles: true }));
  input.remove();
  assert.equal(check(), 0);
});

test("La licence MIT est consultable hors ligne", (t) => {
  const { w, $ } = ui(t);
  w.show("about");
  assert.match($("main details").textContent, /Copyright .*0xh06/);
});
