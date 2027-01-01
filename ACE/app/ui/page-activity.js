// Keep only a boolean, never a form value. Also covers editors inside shadow roots.
(() => {
  let edited = false;
  const mark = () => {
    edited = true;
  };
  for (const event of ["input", "change", "compositionstart"])
    document.addEventListener(event, mark, { capture: true, once: true });
  Object.defineProperty(window, "__aceEdited", { get: () => edited });
})();
