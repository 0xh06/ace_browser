import { createServer } from "node:http";
import { randomBytes, createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const token = () => randomBytes(32).toString("base64url");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const files = new Map([
  ["/", "text/html"],
  ["/app.js", "text/javascript"],
  ["/apple-touch-icon.png", "image/png"],
  ["/icon.svg", "image/svg+xml"],
  ["/style.css", "text/css"],
  ["/sw.js", "text/javascript"],
  ["/manifest.webmanifest", "application/manifest+json"],
]);
export function relay(file, siteOrigin = process.env.ACE_SITE_ORIGIN) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS recovery(device TEXT PRIMARY KEY, digest TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS devices(id TEXT PRIMARY KEY,secret TEXT UNIQUE,room TEXT,owner INTEGER,created INTEGER,expires INTEGER,name TEXT);
 CREATE TABLE IF NOT EXISTS versions(room TEXT,slot TEXT,rev INTEGER,body TEXT,stamp INTEGER,PRIMARY KEY(room,slot,rev));
 CREATE TABLE IF NOT EXISTS entries(room TEXT,slot TEXT,rev INTEGER,body TEXT,stamp INTEGER,PRIMARY KEY(room,slot));`);
  const add = db.prepare("INSERT INTO devices VALUES(?,?,?,?,?,?,?)");
  function issue(room, owner) {
    const secret = token(),
      now = Date.now();
    add.run(
      randomBytes(12).toString("hex"),
      digest(secret),
      room,
      owner,
      now,
      now + 600000,
      "",
    );
    return secret;
  }
  function request(secret, msg) {
    const now = Date.now();
    const d = db
      .prepare("SELECT * FROM devices WHERE secret=?")
      .get(digest(secret));
    if (
      !d &&
      msg.op === "claim" &&
      typeof msg.name === "string" &&
      msg.name.trim()
    ) {
      const row = db
        .prepare(
          "SELECT devices.id,owner FROM recovery JOIN devices ON devices.id=recovery.device WHERE digest=?",
        )
        .get(digest(secret));
      if (!row) throw 403;
      const auth = token();
      db.prepare("DELETE FROM recovery WHERE device=?").run(row.id);
      db.prepare("UPDATE devices SET secret=?,name=? WHERE id=?").run(
        digest(auth),
        msg.name.trim().slice(0, 36),
        row.id,
      );
      return { auth, id: row.id, owner: !!row.owner };
    }
    if (!d || (d.expires && d.expires < now)) throw 403;
    const { op, slot } = msg;
    if (d.expires) {
      if (op !== "claim" || typeof msg.name !== "string" || !msg.name.trim())
        throw 403;
      const auth = token();
      db.prepare("UPDATE devices SET secret=?,expires=0,name=? WHERE id=?").run(
        digest(auth),
        msg.name.trim().slice(0, 36),
        d.id,
      );
      return { auth, id: d.id, owner: !!d.owner };
    }
    if (op === "backup") {
      const invite = token();
      db.prepare("INSERT OR REPLACE INTO recovery VALUES(?,?)").run(
        d.id,
        digest(invite),
      );
      return { invite };
    }
    if (op === "list")
      return {
        id: d.id,
        owner: !!d.owner,
        devices: db
          .prepare(
            "SELECT id,name,created FROM devices WHERE room=? AND expires=0",
          )
          .all(d.room),
        versions: db
          .prepare(
            "SELECT slot,rev,stamp FROM versions WHERE room=? ORDER BY rev DESC",
          )
          .all(d.room),
        entries: db
          .prepare("SELECT slot,rev,stamp FROM entries WHERE room=?")
          .all(d.room),
      };
    if ((op === "revoke" || op === "invite") && !d.owner) throw 403;
    if (op === "invite" && d.owner) {
      db.prepare("DELETE FROM devices WHERE expires>0 AND expires<?").run(now);
      if (
        db.prepare("SELECT count(*) AS n FROM devices WHERE room=?").get(d.room)
          .n >= 32
      )
        throw 409;
      return { invite: issue(d.room, 0) };
    }
    if (op === "revoke" && d.owner && msg.id !== d.id) {
      db.prepare(
        "DELETE FROM recovery WHERE device IN (SELECT id FROM devices WHERE room=? AND id=? AND owner=0)",
      ).run(d.room, msg.id);
      db.prepare("DELETE FROM devices WHERE room=? AND id=? AND owner=0").run(
        d.room,
        msg.id,
      );
      db.prepare("DELETE FROM versions WHERE room=? AND slot=?").run(
        d.room,
        "copy-" + msg.id,
      );
      db.prepare("DELETE FROM entries WHERE room=? AND slot=?").run(
        d.room,
        "copy-" + msg.id,
      );
      return { ok: true };
    }
    if (
      !["board", "links", "parcel"].includes(slot) &&
      !/^copy-[0-9a-f]{24}$/.test(slot)
    )
      throw 400;
    const row = db
      .prepare("SELECT body,rev FROM entries WHERE room=? AND slot=?")
      .get(d.room, slot);
    if (op === "read" && Number.isSafeInteger(msg.version)) {
      const version = db
        .prepare(
          "SELECT body,rev FROM versions WHERE room=? AND slot=? AND rev=?",
        )
        .get(d.room, slot, msg.version);
      if (!version) throw 404;
      return version;
    }
    if (op === "read") return row || { rev: 0 };
    if (op !== "write" || (slot.startsWith("copy-") && slot !== "copy-" + d.id))
      throw 403;
    if ((row?.rev || 0) !== msg.rev) throw 409;
    if (
      typeof msg.body !== "string" ||
      msg.body.length > 5500000 ||
      !/^[A-Za-z0-9_-]{38,}$/.test(msg.body)
    )
      throw 400;
    if (row && slot.startsWith("copy-")) {
      db.prepare(
        "INSERT INTO versions SELECT * FROM entries WHERE room=? AND slot=?",
      ).run(d.room, slot);
      db.prepare("DELETE FROM versions WHERE room=? AND slot=? AND rev<=?").run(
        d.room,
        slot,
        row.rev - 3,
      );
    }
    db.prepare("INSERT OR REPLACE INTO entries VALUES(?,?,?,?,?)").run(
      d.room,
      slot,
      msg.rev + 1,
      msg.body,
      now,
    );
    return { rev: msg.rev + 1 };
  }
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    try {
      // Only the explicitly trusted site may use this relay cross-origin.
      // Authentication still requires a bearer token on every request.
      if (
        req.url === "/api" &&
        siteOrigin &&
        req.headers.origin === siteOrigin &&
        siteOrigin !== "null"
      ) {
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Origin", siteOrigin);
        if (req.method === "OPTIONS") {
          res.setHeader(
            "Access-Control-Allow-Headers",
            "Authorization, Content-Type",
          );
          res.setHeader("Access-Control-Allow-Methods", "POST");
          res.writeHead(204).end();
          return;
        }
      }
      if (req.method === "GET" && files.has(req.url)) {
        const data = readFileSync(
          new URL(
            "./public" + (req.url === "/" ? "/index.html" : req.url),
            import.meta.url,
          ),
        );
        res.setHeader("Content-Type", files.get(req.url) + "; charset=utf-8");
        res.end(data);
        return;
      }
      if (req.url !== "/api" || req.method !== "POST") throw 404;
      const secret =
        req.headers.authorization?.match(/^Bearer ([\w-]{43})$/)?.[1];
      if (!secret) throw 403;
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        if ((size += chunk.length) > 5600000) throw 413;
        chunks.push(chunk);
      }
      const msg = JSON.parse(Buffer.concat(chunks).toString());
      db.exec("BEGIN IMMEDIATE");
      try {
        const out = request(secret, msg);
        db.exec("COMMIT");
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(out));
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    } catch (e) {
      res.statusCode = typeof e === "number" ? e : 400;
      res.end("{}");
    }
  });
  server.on("close", () => db.close());
  return { server, create: () => issue(token(), 1) + "." + token() };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const port = Number(process.env.PORT || 3981);
  const origin = process.env.ACE_ORIGIN || "http://127.0.0.1:" + port;
  const { server, create } = relay(process.env.ACE_DB || "ace-cloud.sqlite");
  if (process.argv.includes("--create")) console.log(origin + "/#" + create());
  else
    server.listen(port, "127.0.0.1", () =>
      console.log("ACE Cloud · " + origin),
    );
}
