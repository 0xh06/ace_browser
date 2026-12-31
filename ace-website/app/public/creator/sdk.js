// ACE Creator SDK v1. The preview never has access to the host session.
window.ACE = Object.freeze({
  on(id, event, callback) {
    document.getElementById(id)?.addEventListener(event, callback);
  },
  text(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = String(value);
  },
  log(value) {
    console.log(value);
    if (window.parent !== window)
      window.parent.postMessage({ aceLog: String(value).slice(0, 800) }, '*');
  },
});
