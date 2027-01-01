// 0 keeps the page running, 1 permits sleep only, 2 permits later eviction.
(() => {
  if (
    window.__aceEdited !== false ||
    document.pictureInPictureElement ||
    document.fullscreenElement ||
    document.querySelector("iframe,frame,object,embed,[contenteditable]") ||
    Array.from(document.querySelectorAll("audio,video")).some(
      (m) => m.srcObject || (!m.paused && !m.ended),
    )
  )
    return 0;
  for (const f of document.querySelectorAll("input,textarea,select")) {
    if (f.type === "hidden") continue;
    if (
      f.options
        ? Array.from(f.options).some((o) => o.selected !== o.defaultSelected)
        : f.value !== f.defaultValue || f.checked !== f.defaultChecked
    )
      return 0;
  }
  return window.onbeforeunload ||
    document.querySelector("canvas") ||
    history.state != null
    ? 1
    : 2;
})();
