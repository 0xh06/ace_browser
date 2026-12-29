let sheet;
document.addEventListener("keydown", (e) => {
  if (
    !e.isTrusted ||
    !e.altKey ||
    !e.shiftKey ||
    e.ctrlKey ||
    e.code !== "KeyL" ||
    e.repeat
  )
    return;
  e.preventDefault();
  if (sheet?.isConnected) return sheet.remove();
  sheet = document.createElement("style");
  sheet.textContent =
    "article,main{max-width:72ch!important;margin-inline:auto!important}p,li{line-height:1.8!important;letter-spacing:.01em!important}";
  document.head.append(sheet);
});
