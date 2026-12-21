const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  target,
  restore,
  fresh,
  closeTab,
  snapshot,
  remember,
} = require("../ui/model.js");
const { JSDOM } = require("jsdom");
const read = (name) => require("fs").readFileSync(name, "utf8");
function ui(t, initial = {}) {
  const messages = [];
  const html = read("ui/index.html")
    .replace("<!--MARK-->", read("assets/mark.svg"))
    .replace("/*BRANDS*/", () => read("ui/shortcuts.js"))
    .replace("/*MODEL*/", () => read("ui/model.js"))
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
  w.aceReceive({ event: "init", state: initial });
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
  const { w, messages, last } = ui(t);
  w.act("private");
  w.act("quick", 0);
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
