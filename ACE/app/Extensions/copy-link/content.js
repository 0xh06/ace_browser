document.addEventListener("keydown", async (e) => {
  if (
    !e.isTrusted ||
    !e.altKey ||
    !e.shiftKey ||
    e.ctrlKey ||
    e.code !== "KeyC" ||
    e.repeat
  )
    return;
  e.preventDefault();
  const link = new URL(location.href);
  if (link.username || link.password) return;
  const status = document.createElement("output");
  try {
    await navigator.clipboard.writeText(
      "[" + document.title.replaceAll("]", "") + "](<" + link.href + ">)",
    );
    status.textContent = "Lien Markdown copié";
  } catch {
    status.textContent = "Copie indisponible sur cette page";
  }
  status.style.cssText =
    "position:fixed;right:20px;bottom:20px;padding:12px;background:#122138;color:white;z-index:2147483647";
  document.body.append(status);
  setTimeout(() => status.remove(), 2000);
});
