"use strict";
const engines = {
  duckduckgo: "https://duckduckgo.com/?q=",
  google: "https://www.google.com/search?q=",
  bing: "https://www.bing.com/search?q=",
};
const defaults = [
  ["Wikipédia", "https://fr.wikipedia.org/"],
  ["GitHub", "https://github.com/"],
  ["YouTube", "https://www.youtube.com/"],
  ["Google", "https://www.google.com/"],
  ["Reddit", "https://www.reddit.com/"],
  ["MDN", "https://developer.mozilla.org/fr/"],
];
function web(s) {
  try {
    return ["http:", "https:"].includes(new URL(s).protocol);
  } catch {
    return false;
  }
}
function target(value, engine = "duckduckgo") {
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
  return (engines[engine] || engines.duckduckgo) + encodeURIComponent(s);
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
  const s = {
    theme: "automatic",
    vertical_tabs: true,
    sidebar_width: 244,
    font_size: "medium",
    accent: 0,
    search_engine: "duckduckgo",
    restore: true,
    collapsed: false,
    shortcuts: defaults.slice(),
    history: [],
    bookmarks: [],
    spaces: ["Personnel"],
    ...raw,
  };
  s.space = s.spaces.includes(s.space) ? s.space : s.spaces[0];
  s.sidebar_width = Math.min(360, Math.max(190, s.sidebar_width));
  const tabs = (s.tabs || []).filter(
    (t) => !t.private && s.spaces.includes(t.space) && (!t.url || web(t.url)),
  );
  if (!tabs.some((t) => t.space === s.space))
    tabs.push(fresh(1 + Math.max(0, ...tabs.map((t) => t.id)), s.space));
  s.tabs = tabs.map((t) => ({
    ...fresh(t.id, t.space),
    ...t,
    view: t.url ? "web" : "home",
    title: t.url ? t.title : "Nouvel onglet",
  }));
  if (!s.tabs.some((t) => t.id === s.active && t.space === s.space))
    s.active = s.tabs.find((t) => t.space === s.space).id;
  return s;
}
function snapshot(s) {
  const tabs = s.tabs
    .filter((t) => !t.private && (s.restore || t.pin))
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
  return { ...s, tabs, active };
}
function closeTab(s, id, closed, newId) {
  const i = s.tabs.findIndex((t) => t.id === id);
  if (i < 0) return;
  const [t] = s.tabs.splice(i, 1);
  if (!t.private) {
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
  if (t.private || !web(t.url)) return;
  s.history = [
    { url: t.url, title: t.title, time: Math.floor(Date.now() / 1000) },
    ...s.history.filter((h) => h.url !== t.url),
  ].slice(0, 300);
}
if (typeof module !== "undefined")
  module.exports = {
    web,
    target,
    fresh,
    restore,
    snapshot,
    closeTab,
    remember,
  };
