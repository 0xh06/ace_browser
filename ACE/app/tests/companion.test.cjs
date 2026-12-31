const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { JSDOM, VirtualConsole } = require("jsdom");
const { once } = require("node:events");
const path = require("node:path");
const asset = (name) =>
  readFileSync(
    path.resolve(__dirname, "../../../ACE-Cloud/public", name),
    "utf8",
  );
test("Deux compagnons envoient des notes chiffrées sur le relais local", async (t) => {
  const { relay } = await import("../../../ACE-Cloud/server.mjs");
  const { server, create } = relay(":memory:");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port;
  async function waitUntil(w, check) {
    for (let i = 0; i < 200; i++) {
      if (check()) return;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw Error(w.document.querySelector("#status").textContent);
  }
  function launch(pair = "", record = "") {
    const dom = new JSDOM(asset("index.html"), {
      url: url + "/" + pair,
      pretendToBeVisual: true,
      runScripts: "outside-only",
      virtualConsole: new VirtualConsole(),
    });
    const w = dom.window;
    t.after(() => w.close());
    Object.defineProperty(w, "crypto", { value: crypto });
    w.TextEncoder = TextEncoder;
    w.TextDecoder = TextDecoder;
    w.fetch = (route, options) => fetch(url + route, options);
    if (record) w.localStorage.setItem("ace.pair", record);
    w.eval(
      asset("rooms.js").replace("export function", "function") +
        "\n" +
        asset("app.js").replace(/^import .*rooms\.js.*$/m, ""),
    );
    return w;
  }
  async function pair(code) {
    const w = launch("#" + code);
    const form = w.document.querySelector("#pair");
    form.elements.name.value = "Test mobile";
    form.requestSubmit();
    await waitUntil(w, () => w.localStorage.getItem("ace.pair"));
    const connected = launch("", w.localStorage.getItem("ace.pair"));
    await waitUntil(connected, () =>
      connected.document
        .querySelector("#status")
        .textContent.startsWith("Rien"),
    );
    return connected;
  }
  const owner = await pair(create());
  const { auth, key } = JSON.parse(owner.localStorage.getItem("ace.pair"));
  const result = await fetch(url + "/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + auth },
    body: JSON.stringify({ op: "invite" }),
  });
  const phone = await pair((await result.json()).invite + "." + key);
  phone.document.querySelector('[data-view="board"]').click();
  const form = phone.document.querySelector("#post");
  form.elements.entry.value = "Lecture <b>demain</b>";
  form.requestSubmit();
  await waitUntil(phone, () => phone.document.querySelector("#feed article"));
  owner.document.querySelector('[data-view="board"]').click();
  await waitUntil(owner, () => owner.document.querySelector("#feed article"));
  assert.equal(
    owner.document.querySelector("#feed article").textContent,
    "Lecture <b>demain</b>",
  );
  assert.equal(owner.document.querySelector("#feed b"), null);
  for (const w of [owner, phone]) {
    w.document.querySelector('[data-view="rooms"]').click();
    await waitUntil(w, () =>
      w.document.querySelector("#status").textContent.includes("connecté"),
    );
  }
  const chat = phone.document.querySelector("#speak");
  chat.elements.text.value = "Équipe <i>ACE</i>";
  chat.requestSubmit();
  await waitUntil(owner, () => owner.document.querySelector("#log article"));
  assert.match(
    owner.document.querySelector("#log").textContent,
    /Équipe <i>ACE/,
  );
  assert.equal(owner.document.querySelector("#log i"), null);
  const paired = phone.localStorage.getItem("ace.pair");
  const handoff = launch(
    "#ace=" +
      Buffer.from("https://example.org/movie.mp4").toString("base64") +
      ".42",
    paired,
  );
  await waitUntil(handoff, () =>
    handoff.document.querySelector("#post input").value.includes("#t=42"),
  );
  handoff.document.querySelector("#post").requestSubmit();
  await waitUntil(handoff, () => handoff.document.querySelector("#feed a"));
  phone.document.querySelector('[data-view="parcel"]').click();
  const snippet = phone.document.querySelector("#snippet");
  snippet.elements.text.value = "Continuité entre appareils";
  snippet.requestSubmit();
  await waitUntil(
    phone,
    () =>
      phone.document.querySelector("#feed article")?.textContent ===
      "Continuité entre appareils",
  );
  owner.document.querySelector('[data-view="parcel"]').click();
  await waitUntil(
    owner,
    () =>
      owner.document.querySelector("#feed article")?.textContent ===
      "Continuité entre appareils",
  );
  const file = phone.document.querySelector("#file");
  phone.confirm = () => true;
  Object.defineProperty(file, "files", {
    value: [
      {
        name: "notes.txt",
        size: 4,
        arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
      },
    ],
  });
  file.dispatchEvent(new phone.Event("change"));
  await waitUntil(
    phone,
    () =>
      phone.document.querySelector("#feed article")?.textContent ===
      "notes.txt",
  );
  owner.document.querySelector("#reload").click();
  await waitUntil(
    owner,
    () =>
      owner.document.querySelector("#feed article")?.textContent ===
      "notes.txt",
  );
  owner.document.querySelector('[data-view="devices"]').click();
  await waitUntil(
    owner,
    () => owner.document.querySelectorAll("#feed article").length === 2,
  );
});
