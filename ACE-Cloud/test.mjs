import { test } from "node:test";
import assert from "node:assert/strict";
import { relay } from "./server.mjs";
import { once } from "node:events";
import { spawn } from "node:child_process";
test("Liaison, échanges, versions concurrentes et révocation", async (t) => {
  const { server, create } = relay(":memory:");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port;
  const call = async (auth, msg, status = 200) => {
    const r = await fetch(url + "/api", {
      method: "POST",
      headers: { authorization: "Bearer " + auth },
      body: JSON.stringify(msg),
    });
    assert.equal(r.status, status);
    return r.json();
  };
  for (const path of [
    "/",
    "/app.js",
    "/sw.js",
    "/manifest.webmanifest",
    "/icon.svg",
    "/style.css",
  ])
    assert.equal((await fetch(url + path)).status, 200);
  const [secret] = create().split("."),
    claim = { op: "claim", name: "PC" };
  const owner = await call(secret, claim);
  await call(secret, claim, 403);
  const { invite } = await call(owner.auth, { op: "invite" });
  const phone = await call(invite, { ...claim, name: "Android" });
  await call(phone.auth, { op: "invite" }, 403);
  const w = { op: "write", slot: "board", body: "A".repeat(50), rev: 0 };
  await call(owner.auth, w);
  await call(phone.auth, w, 409);
  assert.equal(
    (await call(phone.auth, { op: "read", slot: "board" })).body,
    w.body,
  );
  await call(phone.auth, { ...w, slot: "copy-" + owner.id }, 403);
  const slot = "copy-" + phone.id;
  for (let rev = 0; rev < 5; rev++) await call(phone.auth, { ...w, slot, rev });
  assert.equal((await call(owner.auth, { op: "list" })).versions.length, 3);
  assert.equal(
    (await call(owner.auth, { op: "read", slot, version: 2 })).rev,
    2,
  );
  await call(owner.auth, { op: "read", slot, version: 1 }, 404);
  const other = await call(create().split(".")[0], claim);
  assert.equal((await call(other.auth, { op: "read", slot: "board" })).rev, 0);
  await call(phone.auth, { ...w, slot: "parcel" });
  assert.equal(
    (await call(owner.auth, { op: "read", slot: "parcel" })).body,
    w.body,
  );
  const previous = await call(owner.auth, { op: "backup" });
  const backup = await call(owner.auth, { op: "backup" });
  await call(previous.invite, claim, 403);
  const recovered = await call(backup.invite, claim);
  assert.equal(recovered.id, owner.id);
  assert.equal(recovered.owner, true);
  await call(backup.invite, claim, 403);
  await call(owner.auth, { op: "list" }, 403);
  const phoneBackup = await call(phone.auth, { op: "backup" });
  await call(recovered.auth, { op: "revoke", id: phone.id });
  await call(phoneBackup.invite, claim, 403);
  await call(phone.auth, { op: "list" }, 403);
});
test(
  "Interopérabilité Windows et compagnon web",
  { skip: !process.env.ACE_TEST_DESKTOP },
  async (t) => {
    const { server, create } = relay(":memory:");
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    const url = "http://127.0.0.1:" + server.address().port,
      code = create();
    server.on("request", (req, res) => {
      if (req.url === "/api") {
        const chunks = [];
        req.on("data", (c) => chunks.push(c));
        req.on("end", () => {
          const m = JSON.parse(Buffer.concat(chunks));
          if (m.op === "write") server.desktop = m;
        });
      }
    });
    const child = spawn(
      "cargo",
      ["test", "--locked", "native_relay", "--", "--ignored"],
      {
        cwd: new URL("../ACE/app/", import.meta.url),
        env: { ...process.env, ACE_TEST_INVITE: url + "/#" + code },
        stdio: "inherit",
      },
    );
    const [exit] = await once(child, "exit");
    assert.equal(exit, 0);
    const account = server.desktop;
    const bytes = Buffer.from(account.body, "base64url");
    const key = await crypto.subtle.importKey(
      "raw",
      Buffer.from(code.split(".")[1], "base64url"),
      "AES-GCM",
      false,
      ["decrypt"],
    );
    const plain = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: bytes.subarray(0, 12),
        additionalData: new TextEncoder().encode("ACE3/board/1"),
      },
      key,
      bytes.subarray(12),
    );
    assert.equal(
      JSON.parse(new TextDecoder().decode(plain))[0].text,
      "Bonjour",
    );
  },
);

test("Accès du site limité à l’origine autorisée et aux appareils authentifiés", async (t) => {
  const origin = "https://ace.example.org";
  for (const allowed of ["", origin]) {
    const { server } = relay(":memory:", allowed);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    const url = "http://127.0.0.1:" + server.address().port + "/api";
    for (const from of [origin, "https://elsewhere.example.org", "null"]) {
      const headers = { origin: from };
      const preflight = await fetch(url, { method: "OPTIONS", headers });
      const post = await fetch(url, { method: "POST", headers });
      assert.equal(post.status, 403);
      assert.equal(preflight.status, allowed === from ? 204 : 404);
      for (const response of [preflight, post]) {
        assert.equal(
          response.headers.get("access-control-allow-origin"),
          allowed === from ? from : null,
        );
      }
    }
  }
});
