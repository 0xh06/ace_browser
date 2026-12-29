(() => {
  /*CLEAN*/
  const slot = Symbol.for("ace.link.policy");
  if (typeof window[slot] === "function")
    document.removeEventListener("click", window[slot], true);
  if (!ACE_POLICY_ENABLED) return;
  const clean = (e) => {
    if (!e.isTrusted || e.defaultPrevented || e.button !== 0) return;
    const a = e.target.closest?.("a[href]");
    if (!a || a.hasAttribute("download") || typeof a.href !== "string") return;
    const raw = a.getAttribute("href"),
      url = stripTracking(a.href);
    if (url === a.href) return;
    a.href = url;
    setTimeout(() => {
      if (a.getAttribute("href") === url) a.setAttribute("href", raw);
    }, 0);
  };
  window[slot] = clean;
  document.addEventListener("click", clean, true);
})();
