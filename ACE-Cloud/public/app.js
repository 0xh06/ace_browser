const $ = (id) => document.getElementById(id);
const encode = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 16384)
    s += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
};
const decode = (s) =>
  Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
const utf = new TextEncoder();
let account = JSON.parse(localStorage.getItem("ace.pair") || "null"),
  view = "links",
  serial = 0;
const hash = location.hash;
history.replaceState(null, "", "/");
async function api(data, secret = account.auth) {
  const response = await fetch("/api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + secret,
    },
    body: JSON.stringify(data),
    redirect: "error",
  });
  if (!response.ok)
    throw new Error(
      response.status === 409
        ? "Une modification est arrivée. Actualise et réessaie."
        : "Invitation expirée ou accès refusé.",
    );
  return response.json();
}
async function crypt(slot, rev, data, encrypt) {
  const key = await crypto.subtle.importKey(
    "raw",
    decode(account.key),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  const bytes = encrypt ? utf.encode(JSON.stringify(data)) : decode(data);
  const iv = encrypt
    ? crypto.getRandomValues(new Uint8Array(12))
    : bytes.slice(0, 12);
  const params = {
    name: "AES-GCM",
    iv,
    additionalData: utf.encode(`ACE3/${slot}/${rev}`),
  };
  if (encrypt) {
    const ciphertext = new Uint8Array(
      await crypto.subtle.encrypt(params, key, bytes),
    );
    const result = new Uint8Array(12 + ciphertext.length);
    result.set(iv);
    result.set(ciphertext, 12);
    return encode(result);
  }
  return JSON.parse(
    new TextDecoder().decode(
      await crypto.subtle.decrypt(params, key, bytes.slice(12)),
    ),
  );
}
function link(url) {
  const u = new URL(url);
  if (!["https:", "http:"].includes(u.protocol) || u.username || u.password)
    throw new Error("Lien web invalide.");
  return u.href;
}
function row(x) {
  const el = document.createElement(x.url ? "a" : "article");
  el.textContent = x.title || x.text || x.url;
  if (x.url) {
    el.href = link(x.url);
    el.target = "_blank";
    el.rel = "noopener noreferrer";
    el.textContent += "\n" + new URL(x.url).host;
  }
  $("feed").append(el);
}
async function read(slot) {
  const { rev, body } = await api({ op: "read", slot });
  return { rev, items: rev ? await crypt(slot, rev, body, false) : [] };
}
async function refresh() {
  const n = ++serial;
  $("post").hidden = view === "copies";
  $("post").elements.entry.placeholder =
    view === "links" ? "https://…" : "Note à partager";
  document
    .querySelectorAll("nav button")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === view));
  $("feed").replaceChildren();
  $("status").textContent = "Actualisation…";
  if (view === "copies") {
    const data = await api({ op: "list" });
    for (const e of data.entries.filter((e) => e.slot.startsWith("copy-"))) {
      const { items } = await read(e.slot);
      if (n !== serial) return;
      const h = document.createElement("h2");
      h.textContent = items.name || "PC";
      $("feed").append(h);
      [
        ...(items.bookmarks || []),
        ...(items.notes || []),
        ...(items.projects || []).flatMap((p) => p.pages),
      ].forEach(row);
    }
  } else {
    const { items } = await read(view);
    if (n !== serial) return;
    items.forEach(row);
  }
  if (n === serial)
    $("status").textContent = $("feed").childElementCount
      ? "À jour"
      : "Rien à afficher pour le moment.";
}
const run = (fn) =>
  Promise.resolve()
    .then(fn)
    .catch((err) => {
      $("status").textContent = err.message;
    });
$("pair").onsubmit = (e) => {
  e.preventDefault();
  run(async () => {
    const f = e.target.elements,
      u = new URL(f.invite.value);
    if (u.origin !== location.origin || !/^#[\w-]{43}\.[\w-]{43}$/.test(u.hash))
      throw new Error("Invitation incorrecte.");
    const [code, key] = u.hash.slice(1).split("."),
      data = await api({ op: "claim", name: f.name.value }, code);
    localStorage.setItem("ace.pair", JSON.stringify({ auth: data.auth, key }));
    location.reload();
  });
};
$("post").onsubmit = (e) => {
  e.preventDefault();
  const field = e.target.elements.entry,
    slot = view,
    value = field.value.trim();
  if (!value) return;
  run(async () => {
    const { rev, items } = await read(slot);
    const item =
      slot === "links"
        ? { url: link(value), title: value }
        : {
            kind: "note",
            id: crypto.randomUUID(),
            text: value,
            x: 24 + (items.length % 3) * 310,
            y: 30 + Math.floor(items.length / 3) * 240,
            url: "",
          };
    if (slot === "board" && items.length >= 40)
      throw new Error("Tableau complet.");
    const data =
      slot === "links" ? [item, ...items].slice(0, 50) : [...items, item];
    await api({
      op: "write",
      slot,
      rev,
      body: await crypt(slot, rev + 1, data, true),
    });
    field.value = "";
    await refresh();
  });
};
$("logout").onclick = () => {
  localStorage.removeItem("ace.pair");
  location.reload();
};
$("reload").onclick = () => run(refresh);
for (const btn of document.querySelectorAll("nav button"))
  btn.onclick = () => {
    view = btn.dataset.view;
    $("post").elements.entry.value = "";
    run(refresh);
  };
if (!account || hash) {
  $("pair").hidden = false;
  $("pair").elements.invite.value = hash ? location.origin + "/" + hash : "";
} else {
  $("desk").hidden = false;
  $("logout").hidden = false;
  run(refresh);
  setInterval(() => {
    if (view === "board" && !document.hidden) run(refresh);
  }, 12000);
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
