(operation, url, request, rows) => {
  if (location.href !== url) return null;
  const before = window.__aceTranslation;
  if (operation === "apply") {
    if (
      !before ||
      before.request !== request ||
      before.items.length !== rows.length
    )
      return 0;
    let count = 0;
    before.items.forEach((item, i) => {
      const { node, original } = item;
      if (
        !node.isConnected ||
        node.nodeValue !== original ||
        node.parentElement.closest("form, [contenteditable]")
      )
        return;
      item.translated = original.replace(/\S[\s\S]*\S|\S/, () => rows[i]);
      node.nodeValue = item.translated;
      count++;
    });
    return count;
  }
  if (before) {
    for (const { node, translated, original } of before.items)
      if (node.isConnected && node.nodeValue === translated)
        node.nodeValue = original;
    delete window.__aceTranslation;
  }
  if (operation === "restore") return;
  const items = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let size = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode,
      original = node.nodeValue,
      parent = node.parentElement;
    if (
      !original.trim() ||
      !parent ||
      parent.closest(
        "script,style,noscript,svg,form,textarea,select,button,code,pre,[hidden],[aria-hidden=true],[contenteditable]",
      ) ||
      !parent.getClientRects().length ||
      getComputedStyle(parent).visibility !== "visible"
    )
      continue;
    size += original.length;
    if (size > 120000 || items.length >= 4000 || original.length > 4500)
      return { url, large: true };
    items.push({ node, original });
  }
  window.__aceTranslation = { request, items };
  return { url, rows: items.map((item) => item.original.trim()) };
};
