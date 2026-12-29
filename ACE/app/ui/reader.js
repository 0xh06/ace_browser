(() => {
  const root =
    document.querySelector("article,main,[role=main]") || document.body;
  const lines = [];
  let total = 0;
  for (const el of root.querySelectorAll("h2,h3,h4,p,li,blockquote,pre")) {
    if (
      el.closest(
        "nav,form,footer,aside,[hidden],[aria-hidden=true],[contenteditable]",
      ) ||
      el.querySelector("input,textarea,[contenteditable],p,li") ||
      !el.getClientRects().length
    )
      continue;
    const text = el.innerText.trim();
    if (text) {
      lines.push(text);
      total += text.length;
    }
    if (total > 500000) break;
  }
  return { url: location.href, text: lines.join("\n").slice(0, 500000) };
})();
