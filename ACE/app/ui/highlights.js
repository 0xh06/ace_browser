(function ({ url, capture, quotes }) {
  if (location.href !== url || !document.body || !CSS.highlights) return "";
  const selection = getSelection(),
    quote = capture ? selection?.toString().trim().slice(0, 500) : "";
  if (
    capture &&
    (!quote ||
      selection.anchorNode?.parentElement?.closest(
        "textarea,input,[contenteditable]",
      ))
  )
    return "";
  const style =
    document.getElementById("ace-marker-style") ||
    document.createElement("style");
  if (!style.isConnected) {
    style.id = "ace-marker-style";
    style.textContent =
      "::highlight(ace-marker){background:#ffe083;color:#27201b}";
    document.head.append(style);
  }
  const mark = new Highlight();
  if (capture) {
    for (const range of CSS.highlights.get("ace-marker") || []) mark.add(range);
    mark.add(selection.getRangeAt(0).cloneRange());
    selection.removeAllRanges();
  } else if (quotes?.length) {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let text = "",
      node;
    const nodes = [];
    while (
      (node = walk.nextNode()) &&
      text.length < 500000 &&
      nodes.length < 30000
    ) {
      if (
        !node.length ||
        node.parentElement?.closest(
          "script,style,noscript,textarea,[contenteditable]",
        )
      )
        continue;
      nodes.push({ node, start: text.length });
      text += node.data;
    }
    for (const q of quotes) {
      const i = text.indexOf(q);
      if (i < 0 || !q) continue;
      const first = nodes.findLast((n) => n.start <= i),
        last = nodes.findLast((n) => n.start < i + q.length);
      const range = new Range();
      range.setStart(first.node, i - first.start);
      range.setEnd(last.node, i + q.length - last.start);
      mark.add(range);
    }
  }
  CSS.highlights.set("ace-marker", mark);
  return quote;
});
