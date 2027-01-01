"use strict";
const engines = {
  origin: "https://ace-browser-rho.vercel.app/search/#q=",
  brave: "https://search.brave.com/search?q=",
  startpage: "https://www.startpage.com/sp/search?query=",
  duckduckgo: "https://duckduckgo.com/?q=",
  google: "https://www.google.com/search?q=",
  bing: "https://www.bing.com/search?q=",
};
const engineNames = {
  origin: "ACE Search · local",
  brave: "Brave Search",
  startpage: "Startpage",
  google: "Google",
  bing: "Bing",
  duckduckgo: "DuckDuckGo",
};
// Only used to remove the shortcuts bundled with profiles before 0.3.
const legacyShortcuts = [
  ["Wikipédia", "https://fr.wikipedia.org/"],
  ["GitHub", "https://github.com/"],
  ["YouTube", "https://www.youtube.com/"],
  ["Google", "https://www.google.com/"],
  ["Reddit", "https://www.reddit.com/"],
  ["MDN", "https://developer.mozilla.org/fr/"],
];
function quickSites(s, priv = false) {
  const pins = s.shortcuts.slice(0, 6);
  if (priv || !s.autoShortcuts || pins.length === 6) return pins;
  const siteKey = (url) => url.host.replace(/^www\./, "");
  const pinned = new Set(pins.map(([, url]) => siteKey(new URL(url))));
  const sites = new Map();
  const cutoff = Date.now() / 1000 - 60 * 86400;
  for (const h of s.history) {
    if (h.private || !(h.time >= cutoff) || !web(h.url)) continue;
    const u = new URL(h.url),
      host = siteKey(u);
    if (u.username || u.password || pinned.has(host)) continue;
    const site = sites.get(host) || { url: u.origin + "/", count: 0, last: 0 };
    site.count += Number(h.visits) || 1;
    site.last = Math.max(site.last, h.time);
    sites.set(host, site);
  }
  const ranked = [...sites].sort(
    ([, a], [, b]) => b.count - a.count || b.last - a.last,
  );
  return pins.concat(
    ranked.slice(0, 6 - pins.length).map(([host, site]) => [host, site.url]),
  );
}
function pruneIcons(s) {
  const origins = new Set(quickSites(s).map(([, url]) => new URL(url).origin));
  s.siteIcons = Object.fromEntries(
    Object.entries(s.siteIcons || {}).filter(
      ([origin, img]) =>
        origins.has(origin) &&
        typeof img === "string" &&
        img.length < 88000 &&
        img.startsWith("data:image/png;base64,"),
    ),
  );
}
function web(s) {
  try {
    return ["http:", "https:"].includes(new URL(s).protocol);
  } catch {
    return false;
  }
}
function addressUrl(value) {
  const s = value.trim();
  if (!s) return "";
  if (web(s)) return new URL(s).href;
  if (!/\s/.test(s)) {
    try {
      const bareIpv6 = /^[a-f0-9:]+$/i.test(s) && s.split(":").length > 2;
      const u = new URL("https://" + (bareIpv6 ? "[" + s + "]" : s));
      if (
        !u.username &&
        (u.hostname.includes(".") ||
          u.hostname === "localhost" ||
          u.hostname.startsWith("["))
      ) {
        if (
          u.hostname === "localhost" ||
          /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) ||
          u.hostname.startsWith("[")
        )
          u.protocol = "http:";
        return u.href;
      }
    } catch {}
  }
  return "";
}
function searchUrl(value, engine) {
  return (
    (Object.hasOwn(engines, engine) ? engines[engine] : engines.brave) +
    encodeURIComponent(value.trim())
  );
}
function target(value, engine = "brave") {
  return addressUrl(value) || (value.trim() ? searchUrl(value, engine) : "");
}
function canSuggest(q) {
  return (
    q.length >= 3 &&
    q.length <= 100 &&
    !addressUrl(q) &&
    !/^localhost\b/i.test(q) &&
    /^[\p{L}\p{M}\d '’-]+$/u.test(q) &&
    /\p{L}/u.test(q)
  );
}
function localMatches(s, query) {
  const q = query.trim().toLocaleLowerCase();
  if (!q || s.tabs.find((t) => t.id === s.active)?.private) return [];
  const targetUrl = addressUrl(query);
  // Keep the preferred action even if only the title in another source matches.
  const matches = new Map();
  const sources = [
    s.tabs.filter((t) => t.id !== s.active && t.space === s.space),
    s.bookmarks,
    s.history,
  ];
  for (const [kind, items] of sources.entries()) {
    for (const item of items) {
      if (item.private || !web(item.url)) continue;
      const u = new URL(item.url);
      if (u.username || u.password) continue;
      const title = (item.title || u.host).trim();
      const entry = matches.get(u.href) || {
        url: u.href,
        title,
        kind,
        tabId: kind === 0 ? item.id : null,
        rank: 2,
      };
      const name = title.toLocaleLowerCase();
      if (targetUrl === u.href || q === name) entry.rank = 0;
      else if (
        entry.rank > 1 &&
        (name.includes(q) || u.href.toLocaleLowerCase().includes(q))
      )
        entry.rank = 1;
      matches.set(u.href, entry);
    }
  }
  return [...matches.values()]
    .filter((entry) => entry.rank < 2)
    .sort((a, b) => a.rank - b.rank || a.kind - b.kind)
    .slice(0, 6);
}
function fresh(id, space, priv = false) {
  return {
    id,
    space,
    private: priv,
    title: "Nouvel onglet",
    url: "",
    view: "home",
    zoom: 1,
    group: "",
    pin: false,
  };
}
function restore(raw = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) raw = {};
  const s = {
    timeline: [],
    continuity: false,
    activityGroups: false,
    toolbarOrder: [],
    spaceLayouts: {},
    projects: [],
    board: [],
    tasks: [],
    library: [],
    oneLocal: false,
    oneBudget: false,
    oneAdaptive: false,
    oneUse: {},
    oneSort: false,
    oneWatches: [],
    oneJournal: [],
    oneApps: [],
    originTools: [],
    routines: [],
    pinnedTools: [],
    weeklyShield: false,
    musicSky: false,
    maxAwake: 0,
    memoryOptIn: false,
    autoLive: false,
    voiceReply: false,
    spaceLooks: {},
    compactHome: false,
    quietMode: false,
    reminders: true,
    recordTime: false,
    language: "fr",
    translateTo: "fr",
    battery: false,
    adaptive: false,
    keepAI: false,
    compact: false,
    animated: false,
    floatBar: false,
    widgetSide: "left",
    clearOnExit: false,
    deviceName: "",
    cloudAuto: false,
    glass: true,
    siteTheme: false,
    minimal: false,
    clockWidget: true,
    dateWidget: true,
    notesWidget: true,
    weatherCity: "",
    notes: [],
    chats: [],
    chatHistory: false,
    ramBudget: "0",
    gameMode: "off",
    cleanLinks: true,
    theme: "automatic",
    vertical_tabs: false,
    sidebar_width: 244,
    font_size: "medium",
    accent: 0,
    search_engine: "brave",
    suggestions: "local",
    auto_updates: true,
    block_ads: true,
    passwords: false,
    autofill: true,
    filterExceptions: [],
    motion: "system",
    customColors: {},
    hiddenTools: ["find-tabs"],
    wallpaper: "alpine",
    mica: true,
    auto_sidebar: false,
    auto_translate: false,
    aiModel: "qwen3:4b",
    sleep_minutes: 10,
    previews: true,
    extensions: false,
    floating: true,
    restore: true,
    collapsed: false,
    shortcuts: [],
    autoShortcuts: true,
    siteIcons: {},
    history: [],
    bookmarks: [],
    showBar: false,
    bookmarkFolders: [],
    sessions: [],
    matchWall: false,
    spaces: ["Personnel"],
    ...raw,
  };
  if (!["eco", "balanced", "fast"].includes(s.performanceMode))
    s.performanceMode = s.ultra || s.saver ? "eco" : "balanced";
  delete s.ultra;
  delete s.saver;
  for (const key of [
    "timeline",
    "projects",
    "board",
    "tasks",
    "library",
    "routines",
    "oneApps",
    "oneWatches",
    "oneJournal",
    "pinnedTools",
  ])
    if (!Array.isArray(s[key])) s[key] = [];
  if (!["fr", "en", "ar"].includes(s.language)) s.language = "fr";
  if (!Array.isArray(s.notes)) s.notes = [];
  if (!Array.isArray(s.chats)) s.chats = [];
  if (typeof s.weatherCity !== "string") s.weatherCity = "";
  if (!Object.hasOwn(engines, s.search_engine) && s.search_engine !== "ace")
    s.search_engine = "brave";
  if (!["off", "local", "online"].includes(s.suggestions))
    s.suggestions = "local";
  if (!Array.isArray(s.hiddenTools)) s.hiddenTools = [];
  if (
    !s.customColors ||
    typeof s.customColors !== "object" ||
    Array.isArray(s.customColors)
  )
    s.customColors = {};
  s.filterExceptions = Array.isArray(s.filterExceptions)
    ? s.filterExceptions.filter((x) => web(x) && new URL(x).origin === x)
    : [];
  const legacy = raw.autoShortcuts === undefined;
  s.oneApps = s.oneApps
    .filter((x) => x && typeof x.title === "string" && web(x.url))
    .slice(0, 30);
  s.oneWatches = s.oneWatches.filter((x) => x && web(x.url)).slice(0, 10);
  if (!s.oneUse || typeof s.oneUse !== "object") s.oneUse = {};
  s.originTools = (Array.isArray(s.originTools) ? s.originTools : [])
    .filter((x) => typeof x?.name === "string" && typeof x.query === "string")
    .slice(0, 20);
  s.shortcuts = (Array.isArray(s.shortcuts) ? s.shortcuts : [])
    .filter(
      (item) =>
        Array.isArray(item) &&
        typeof item[0] === "string" &&
        item[0].trim() &&
        web(item[1]) &&
        !(
          legacy &&
          legacyShortcuts.some(
            ([name, url]) => item[0] === name && item[1] === url,
          )
        ),
    )
    .slice(0, 6);
  for (const key of ["history", "bookmarks"]) {
    s[key] = (Array.isArray(s[key]) ? s[key] : [])
      .filter((row) => row && !row.private && web(row.url))
      .map((row) =>
        typeof row.title === "string" ? row : { ...row, title: row.url },
      );
  }
  pruneIcons(s);
  if (!["qwen3:1.7b", "qwen3:4b", "qwen3:8b"].includes(s.aiModel))
    s.aiModel = "qwen3:4b";
  const validSpace = (name) => typeof name === "string" && name.trim();
  const spaces = new Set(
    (Array.isArray(s.spaces) ? s.spaces : []).filter(validSpace),
  );
  const tabs = (Array.isArray(s.tabs) ? s.tabs : []).filter(
    (t) =>
      t &&
      typeof t === "object" &&
      !t.private &&
      !t.pdf &&
      (s.restore !== false || t.pin === true) &&
      (!t.url || web(t.url)),
  );
  for (const t of tabs) if (validSpace(t.space)) spaces.add(t.space);
  s.spaces = spaces.size ? [...spaces] : ["Personnel"];
  s.space = spaces.has(s.space) ? s.space : s.spaces[0];
  if (!s.accents || typeof s.accents !== "object" || Array.isArray(s.accents))
    s.accents = { [s.space]: s.accent };
  s.accent = s.accents[s.space] ?? 0;
  s.sidebar_width = Number.isFinite(s.sidebar_width)
    ? Math.min(360, Math.max(190, s.sidebar_width))
    : 244;
  // A restored tab never owns a live WebView, a transfer or a thumbnail.
  let seq = tabs.reduce(
    (max, t) =>
      Number.isSafeInteger(t.id) && t.id < 2 ** 48 ? Math.max(max, t.id) : max,
    0,
  );
  const seen = new Set();
  s.tabs = tabs.map((t) => {
    const id =
      Number.isSafeInteger(t.id) &&
      t.id > 0 &&
      t.id < 2 ** 48 &&
      !seen.has(t.id)
        ? t.id
        : ++seq;
    seen.add(id);
    return {
      ...fresh(id, spaces.has(t.space) ? t.space : s.space),
      url: t.url || "",
      view: t.url ? "web" : "home",
      title: t.url
        ? (typeof t.title === "string" && t.title) || t.url
        : "Nouvel onglet",
      zoom: Number.isFinite(t.zoom) ? Math.min(2.5, Math.max(0.5, t.zoom)) : 1,
      group: typeof t.group === "string" ? t.group : "",
      pin: t.pin === true,
    };
  });
  if (!s.tabs.some((t) => t.space === s.space))
    s.tabs.push(fresh(++seq, s.space));
  if (!s.tabs.some((t) => t.id === s.active && t.space === s.space))
    s.active = s.tabs.find((t) => t.space === s.space).id;
  s.spaceLayouts = cleanLayouts(s.spaceLayouts, s.tabs);
  return s;
}
function cleanLayouts(raw, tabs) {
  const result = Object.create(null);
  const ids = new Map(tabs.map((t) => [t.id, t.space]));
  const ratio = (n) =>
    Number.isFinite(n) ? Math.min(75, Math.max(25, n)) : 50;
  for (const [name, l] of Object.entries(raw || {})) {
    if (!l || ids.get(l.active) !== name) continue;
    const grid = Array.isArray(l.grid)
      ? [...new Set(l.grid.filter((id) => ids.get(id) === name))].slice(0, 4)
      : [];
    result[name] = {
      active: l.active,
      grid,
      ratio: ratio(l.ratio),
      height: ratio(l.height),
    };
  }
  return result;
}
function snapshot(s) {
  const tabs = s.tabs
    .filter(
      (t) =>
        !t.private &&
        !t.pdf &&
        !/#(?:ace=|[\w-]{43}\.[\w-]{43})/.test(t.url) &&
        (s.restore || t.pin),
    )
    .map(({ id, title, url, space, pin, group, zoom }) => ({
      id,
      title,
      url,
      space,
      pin,
      group,
      zoom,
    }));
  const active =
    tabs.find((t) => t.id === s.active)?.id ||
    tabs.find((t) => t.space === s.space)?.id ||
    0;
  return {
    ...s,
    tabs,
    active,
    spaceLayouts: cleanLayouts(s.spaceLayouts, tabs),
  };
}
function closeTab(s, id, closed, newId) {
  const i = s.tabs.findIndex((t) => t.id === id);
  if (i < 0) return;
  const [t] = s.tabs.splice(i, 1);
  if (!t.private && !t.pdf) {
    closed.unshift({
      url: t.url,
      title: t.title,
      space: t.space,
      group: t.group,
      pin: t.pin,
      zoom: t.zoom,
    });
    closed.splice(20);
  }
  if (s.active === id) {
    let next =
      s.tabs.slice(i).find((t) => t.space === s.space) ||
      s.tabs.findLast((t) => t.space === s.space);
    if (!next) {
      next = fresh(newId, s.space);
      s.tabs.push(next);
    }
    s.active = next.id;
  }
}
function remember(s, t) {
  if (t.private || !web(t.url) || /#(?:ace=|[\w-]{43}\.[\w-]{43})/.test(t.url))
    return;
  const prior = s.history.find((h) => h.url === t.url);
  const time = Math.floor(Date.now() / 1000);
  const visits =
    prior && time - prior.time < 60 * 86400
      ? (Number(prior.visits) || 1) + 1
      : 1;
  s.history = [
    { url: t.url, title: t.title, time, visits },
    ...s.history.filter((h) => h.url !== t.url),
  ].slice(0, 300);
}
if (typeof module !== "undefined")
  module.exports = {
    web,
    canSuggest,
    localMatches,
    quickSites,
    target,
    fresh,
    restore,
    snapshot,
    closeTab,
    remember,
  };
