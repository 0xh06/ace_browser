const seen = {};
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
  if (
    !["https:", "http:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    /^#(?:ace=|[\w-]{43}\.[\w-]{43})/.test(u.hash)
  )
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
  let record;
  try {
    record = await api({ op: "read", slot });
  } catch (e) {
    if (navigator.onLine || !["links", "board"].includes(slot)) throw e;
    record = JSON.parse(localStorage.getItem("ace.cache." + slot) || "null");
    if (!record) throw e;
  }
  const { rev, body } = record;
  seen[slot] = rev;
  if (["links", "board"].includes(slot))
    try {
      localStorage.setItem("ace.cache." + slot, JSON.stringify(record));
    } catch {}

  return { rev, items: rev ? await crypt(slot, rev, body, false) : [] };
}
async function refresh() {
  const n = ++serial;
  $("post").hidden = !["board", "links"].includes(view);
  $("transfer").hidden = view !== "parcel";
  $("post").elements.entry.placeholder =
    view === "links" ? "https://…" : "Note à partager";
  document
    .querySelectorAll("nav button")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === view));
  $("feed").replaceChildren();
  $("status").textContent = "Actualisation…";
  $("room").hidden = view !== "rooms";
  if (view === "rooms") {
    await rooms.enter();
    return;
  }
  rooms.leave();
  if (view === "devices") {
    const list = await api({ op: "list" });
    if (n !== serial) return;
    for (const d of list.devices) {
      row({ text: d.name + (d.id === list.id ? " · ici" : "") });
      if (list.owner && d.id !== list.id)
        action(
          (d.reader
            ? "Autoriser les publications Rooms · "
            : "Lecture seule Rooms · ") + d.name,
          async () => {
            await api({ op: "room-role", id: d.id, reader: !d.reader });
            await refresh();
          },
        );
      if (list.owner && d.id !== list.id)
        action("Révoquer " + d.name, async () => {
          if (!confirm("Retirer cet appareil et ses copies ?")) return;
          await api({ op: "revoke", id: d.id });
          await refresh();
        });
    }
    if (list.owner) action("Inviter un appareil", () => issue("invite"));
    action("Créer un lien de récupération", () => issue("backup"));
  } else if (view === "parcel") {
    const { items } = await read(view);
    if (n !== serial) return;
    if (items?.kind === "text") {
      row({ text: items.text });
      action("Copier le texte", async () => {
        await navigator.clipboard.writeText(items.text);
        $("status").textContent = "Copié";
      });
    } else if (items?.kind === "file" && typeof items.data === "string") {
      row({ text: items.name });
      action("Enregistrer le fichier", async () => {
        const file = new File([decode(items.data)], fileName(items.name), {
          type: "application/octet-stream",
        });
        if (navigator.canShare?.({ files: [file] }))
          return navigator.share({ files: [file] });
        const a = document.createElement("a");
        a.download = file.name;
        a.href = URL.createObjectURL(file);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      });
    }
  } else if (view === "copies") {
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
      ? navigator.onLine
        ? "À jour"
        : "Hors connexion · dernière copie"
      : "Rien à afficher pour le moment.";
}
import { createRooms } from "./rooms.js";
const rooms = createRooms({ $, api, crypt, link });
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
    clearCache();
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
  clearCache();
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
if (!account || (hash && !hash.startsWith("#ace="))) {
  $("pair").hidden = false;
  $("pair").elements.invite.value =
    hash && !hash.startsWith("#ace=") ? location.origin + "/" + hash : "";
} else {
  $("desk").hidden = false;
  if (hash.startsWith("#ace="))
    run(async () => {
      const [encoded, time] = decodeURIComponent(hash.slice(5)).split(".");
      const u = new URL(link(new TextDecoder().decode(decode(encoded))));
      if (/^[1-9][0-9]{0,6}$/.test(time)) {
        if (
          [
            "youtube.com",
            "www.youtube.com",
            "m.youtube.com",
            "youtu.be",
          ].includes(u.hostname)
        )
          u.searchParams.set("t", time + "s");
        else if (!u.hash || u.hash.startsWith("#t=")) u.hash = "t=" + time;
      }
      $("post").elements.entry.value = u.href;
      $("post").elements.entry.focus();
    });
  $("logout").hidden = false;
  run(refresh);
  setInterval(() => {
    if (
      ["links", "board", "parcel"].includes(view) &&
      !document.hidden &&
      navigator.onLine
    )
      run(async () => {
        const slot = view,
          n = serial;
        const data = await api({ op: "list" });
        const rev = data.entries.find((e) => e.slot === slot)?.rev || 0;
        if (n === serial && rev !== seen[slot]) await refresh();
      });
  }, 5000);
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");

function action(label, fn) {
  const button = document.createElement("button");
  button.textContent = label;
  button.onclick = () => run(fn);
  $("feed").append(button);
}
function clearCache() {
  for (const slot of ["links", "board"])
    localStorage.removeItem("ace.cache." + slot);
}
async function issue(op) {
  if (
    op === "backup" &&
    !confirm(
      "Remplacer le lien de récupération ? Conserve le nouveau hors ligne. Il donne accès à ce compte et remplace l’appareil au premier usage.",
    )
  )
    return;
  const { invite } = await api({ op });
  if (view !== "devices") return;
  const area = document.createElement("textarea");
  area.readOnly = true;
  area.value = location.origin + "/#" + invite + "." + account.key;
  $("feed").replaceChildren();
  row({
    text:
      op === "backup"
        ? "Lien secret à usage unique. Garde-le hors ligne."
        : "Invitation valable dix minutes.",
  });
  $("feed").append(area);
  area.select();
}
function fileName(name) {
  return (
    String(name)
      .replace(/[\\/:*?"<>|\u0000-\u001f\u202a-\u202e]/g, "_")
      .slice(-120) || "ACE.bin"
  );
}
async function transfer(item) {
  const slot = "parcel";
  const { rev } = await api({ op: "read", slot });
  await api({
    op: "write",
    slot,
    rev,
    body: await crypt(slot, rev + 1, item, true),
  });
  await refresh();
}
$("snippet").onsubmit = (e) => {
  e.preventDefault();
  const input = e.target.elements.text;
  const text = input.value;
  if (text.trim())
    run(async () => {
      await transfer({ kind: "text", text });
      input.value = "";
    });
};
$("file").onchange = (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  run(async () => {
    if (file.size > 2097152) throw Error("Limite de 2 Mio par fichier.");
    if (!confirm("Envoyer " + file.name + " à tout le groupe ?")) return;
    await transfer({
      kind: "file",
      name: fileName(file.name),
      data: encode(new Uint8Array(await file.arrayBuffer())),
    });
  });
};
