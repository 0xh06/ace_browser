"use strict";
const {
  app,
  BrowserWindow,
  WebContentsView,
  ipcMain,
  screen,
  session,
  powerMonitor,
  Menu,
} = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const assert = require("node:assert/strict");
const smoke = process.argv.includes("--smoke");
app.enableSandbox();
if (smoke)
  app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "ace-smoke-")));
if (!app.requestSingleInstanceLock()) app.quit();
const profile = path.join(app.getPath("userData"), "session.json");
let state = {},
  win,
  web,
  incognito,
  transfer = 0,
  saveTimer,
  dirty = false,
  panes = [];
const views = new Map(),
  sleeping = new Map(),
  downloads = new Map();
const prefs = {
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false,
  webSecurity: true,
  webviewTag: false,
};
const http = (url) => {
  try {
    return ["https:", "http:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
};
const emit = (event, fields = {}) => {
  if (win && !win.isDestroyed())
    win.webContents.send("ace", { event, ...fields });
};
const error = (message, id) => emit("error", { message, id });
function flush() {
  clearTimeout(saveTimer);
  if (!dirty) return;
  try {
    fs.writeFileSync(profile + ".tmp", JSON.stringify(state), { mode: 0o600 });
    fs.renameSync(profile + ".tmp", profile);
    dirty = false;
  } catch {
    error("Impossible de sauvegarder la session.");
  }
}
function persist(patch) {
  Object.assign(state, patch);
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 250);
}
function configureSession(ses) {
  ses.setPermissionRequestHandler((_wc, _name, done) => done(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on("will-download", (event, item, source) => {
    const id = [...views].find(([, v]) => v.webContents === source)?.[0];
    if (!id || !http(item.getURL()) || smoke) {
      event.preventDefault();
      return;
    }
    const token = ++transfer;
    downloads.set(token, item);
    const progress = () => {
      const total = item.getTotalBytes(),
        bytes = item.getReceivedBytes();
      emit("progress", {
        id,
        transfer: token,
        name: item.getFilename(),
        percent:
          total > 0 ? Math.min(100, Math.floor((bytes * 100) / total)) : 0,
        paused: item.isPaused(),
        received: bytes,
        total,
      });
    };
    item.on("updated", progress);
    progress();
    item.once("done", (_, status) => {
      downloads.delete(token);
      emit("progress", { id, transfer: token, percent: null });
      emit("download", {
        id,
        name: item.getFilename(),
        ok: status === "completed",
      });
    });
  });
  if (smoke)
    ses.protocol.handle(
      "https",
      () =>
        new Response("<title>ACE test</title><p>Offline fixture</p>", {
          headers: { "Content-Type": "text/html" },
        }),
    );
}
function layout() {
  for (const [id, view] of views) {
    const pane = panes.find((p) => p.id === id);
    if (pane) {
      const { x, y, w, h } = pane;
      view.setBounds({
        x: Math.round(x),
        y: Math.round(y),
        width: Math.max(1, Math.round(w)),
        height: Math.max(1, Math.round(h)),
      });
    }
    view.setVisible(!!pane);
  }
}
function drop(id) {
  const view = views.get(id);
  sleeping.delete(id);
  if (!view) return;
  views.delete(id);
  win.contentView.removeChildView(view);
  view.webContents.close();
}
function openPage({ id, url, private: priv, scale }) {
  if (!http(url)) return error("Adresse non prise en charge.", id);
  let view = views.get(id);
  if (!view) {
    view = new WebContentsView({
      webPreferences: { ...prefs, session: priv ? incognito : web },
    });
    views.set(id, view);
    win.contentView.addChildView(view);
    layout();
    const wc = view.webContents;
    const send = (event, data = {}) => {
      if (views.get(id) === view) emit(event, { id, ...data });
    };
    const location = () => {
      if (http(wc.getURL()))
        send("location", {
          url: wc.getURL(),
          back: wc.navigationHistory.canGoBack(),
          forward: wc.navigationHistory.canGoForward(),
        });
    };
    wc.setWindowOpenHandler(({ url }) => {
      if (http(url)) send("popup", { url });
      return { action: "deny" };
    });
    for (const event of ["will-navigate", "will-redirect"])
      wc.on(event, (e, url) => {
        if (!http(url)) e.preventDefault();
      });
    wc.on("focus", () => send("focused"));
    wc.on("did-start-navigation", (_, url, sameDocument, main) => {
      if (main && http(url)) send("start", { url });
    });
    wc.on("did-navigate", location);
    wc.on("did-navigate-in-page", (_, url, main) => {
      if (main) {
        location();
        if (http(url)) send("finish", { url });
      }
    });
    wc.on("page-title-updated", (_, title) => send("title", { title }));
    wc.on("media-started-playing", () => send("audio", { playing: true }));
    wc.on("media-paused", () => send("audio", { playing: false }));
    wc.on("did-finish-load", () => {
      if (http(wc.getURL())) send("finish", { url: wc.getURL() });
    });
    wc.on("did-fail-load", (_, code, description, url, main) => {
      if (main && code !== -3) send("error", { message: description });
    });
    wc.on("before-input-event", (event, input) => {
      if (input.type !== "keyDown") return;
      const key = input.key.toUpperCase();
      const code =
        { TAB: 9, F11: 122, ",": 188, "+": 187, "=": 187, "-": 189 }[key] ||
        (/^[0-9BEHJKLNRTW]$/.test(key) ? key.charCodeAt(0) : 0);
      if (code && (input.control || input.meta || code === 122)) {
        event.preventDefault();
        send("key", { code, shift: input.shift });
      }
    });
  }
  if (scale) view.webContents.setZoomFactor(scale);
  view.webContents.loadURL(url).catch(() => {
    /* did-fail-load reports the navigation error. */
  });
}
function command(m) {
  const { action, id } = m,
    wc = views.get(id)?.webContents;
  switch (action) {
    case "ready":
      emit("init", {
        runtime: "chromium",
        webviewVersion: process.versions.chrome,
        state,
        wallpaper: state.wallImage,
      });
      break;
    case "save":
      persist(m.state);
      break;
    case "wallpaper":
      persist({ wallImage: m.image });
      break;
    case "open":
      openPage(m);
      break;
    case "drop":
      drop(id);
      break;
    case "sleep":
      if (wc && http(wc.getURL()) && !panes.some((p) => p.id === id)) {
        const page = {
          id,
          url: wc.getURL(),
          private: wc.session === incognito,
          scale: wc.getZoomFactor(),
        };
        drop(id);
        sleeping.set(id, page);
      }
      break;
    case "wake":
      if (sleeping.has(id)) {
        openPage(sleeping.get(id));
        sleeping.delete(id);
      }
      break;
    case "layout":
      panes = m.panes;
      layout();
      break;
    case "focus":
      wc?.focus();
      break;
    case "shell":
      win.webContents.focus();
      break;
    case "back":
      wc?.navigationHistory.goBack();
      break;
    case "forward":
      wc?.navigationHistory.goForward();
      break;
    case "reload":
      wc?.reload();
      break;
    case "stop":
      wc?.stop();
      break;
    case "mute":
    case "unmute":
      wc?.setAudioMuted(action === "mute");
      break;
    case "zoom":
      wc?.setZoomFactor(m.scale);
      break;
    case "transfer": {
      const item = downloads.get(m.transfer);
      if (item && ["pause", "resume", "cancel"].includes(m.command))
        item[m.command]();
      break;
    }
    case "print":
      wc?.print();
      break;
    case "title":
      win.setTitle(m.title);
      break;
    case "fullscreen":
      win.setFullScreen(m.enabled);
      break;
    case "minimize":
      win.minimize();
      break;
    case "maximize":
      win.isMaximized() ? win.unmaximize() : win.maximize();
      break;
    case "quit":
    case "quit-all":
      win.close();
      break;
    case "power":
      emit("power", { battery: powerMonitor.isOnBatteryPower() });
      break;
    case "screens": {
      const here = screen.getDisplayMatching(win.getBounds()).id;
      emit("screens", {
        items: screen.getAllDisplays().map((d) => ({
          width: Math.round(d.size.width * d.scaleFactor),
          height: Math.round(d.size.height * d.scaleFactor),
          scale: d.scaleFactor,
          current: d.id === here,
        })),
      });
      break;
    }
    case "place": {
      const d = screen.getAllDisplays()[m.screen];
      if (!d || ![0, 1, 2].includes(m.side)) break;
      const { x, y, width, height } = d.workArea;
      const w = Math.round(width * (m.side === 1 ? 0.8 : 0.5)),
        h = Math.round(height * 0.9);
      win.unmaximize();
      win.setBounds({
        x: x + Math.round(((width - w) * m.side) / 2),
        y: y + Math.round((height - h) / 2),
        width: w,
        height: h,
      });
      break;
    }
    case "site-icon":
    case "link-policy":
    case "mica":
    case "gaming":
    case "policy":
    case "suggest":
    case "thumbnail":
    case "icon":
    case "detach":
    case "drag":
      break;
    default:
      error("Cette fonction nécessite ACE pour Windows.");
  }
}

async function check() {
  const run = (code) => win.webContents.executeJavaScript(code);
  const waitFor = async (test) => {
    for (let i = 0; i < 180; i++) {
      if (await test()) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw Error("Timeout: " + test);
  };
  await waitFor(() => run('!!document.querySelector(".aurora-badge")'));
  await run('add(false,"https://example.invalid/normal");void 0');
  await waitFor(() => state.history?.some((h) => h.url.endsWith("/normal")));
  const page = [...views.values()][0];
  assert.ok(page.getBounds().width > 0);
  assert.equal(
    await page.webContents.executeJavaScript(
      'typeof window.ipc+" "+typeof process',
    ),
    "undefined undefined",
  );
  await run('add(true,"https://example.invalid/private");void 0');
  await waitFor(
    () =>
      views.size === 2 &&
      [...views.values()][1].webContents.getTitle() === "ACE test",
  );
  assert.notEqual(
    page.webContents.session,
    [...views.values()][1].webContents.session,
  );
  flush();
  const file = fs.readFileSync(profile, "utf8");
  assert.ok(file.includes("/normal") && !file.includes("/private"));
  await run('act("aurora");void 0');
  await waitFor(() => run('!!document.querySelector("#screen-list button")'));
  console.log(
    "ACE smoke OK",
    process.platform,
    process.arch,
    process.versions.chrome,
  );
  app.exit(0);
}
app.on("second-instance", () => {
  if (win) {
    win.restore();
    win.focus();
  }
});
app
  .whenReady()
  .then(async () => {
    Menu.setApplicationMenu(null);
    if (fs.existsSync(profile))
      state = JSON.parse(fs.readFileSync(profile, "utf8"));
    web = session.fromPartition("persist:ace-web");
    incognito = session.fromPartition("ace-private");
    configureSession(web);
    configureSession(incognito);
    win = new BrowserWindow({
      width: 1240,
      height: 820,
      minWidth: 580,
      minHeight: 460,
      show: !smoke,
      frame: false,
      backgroundColor: "#141922",
      webPreferences: {
        ...prefs,
        preload: path.join(__dirname, "preload.cjs"),
      },
    });
    const shell = win.webContents;
    shell.setWindowOpenHandler(() => ({ action: "deny" }));
    shell.on("will-navigate", (e) => e.preventDefault());
    if (smoke)
      shell.on("console-message", (details) => console.log(details.message));
    ipcMain.on("ace", (e, message) => {
      if (e.sender !== shell || e.senderFrame !== shell.mainFrame) return;
      try {
        const m = JSON.parse(message);
        if (smoke) console.log(m.action);
        command(m);
      } catch (err) {
        if (smoke) console.error(err);
        error("Commande indisponible.");
      }
    });
    for (const event of ["maximize", "unmaximize"])
      win.on(event, () =>
        emit("window-state", { maximized: win.isMaximized() }),
      );
    win.on("close", () => {
      flush();
      for (const id of views.keys()) drop(id);
    });
    win.on("closed", () => app.quit());
    await win.loadFile(path.join(__dirname, "shell.html"));
    if (smoke) await check();
  })
  .catch((err) => {
    console.error(err);
    app.exit(1);
  });
