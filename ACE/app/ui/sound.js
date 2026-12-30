(() => {
  const nodes = [...document.querySelectorAll("audio,video")];
  let ok = nodes.length > 0;
  for (const el of nodes) {
    el.volume = VOLUME_ARG / 100;
    if (!el.__aceTone && !BASS_ARG && !HIGH_ARG) continue;
    try {
      if (!el.__aceTone) {
        if (
          !el.currentSrc ||
          new URL(el.currentSrc, location.href).origin !== location.origin ||
          el.mediaKeys
        ) {
          ok = false;
          continue;
        }
        const ctx = new AudioContext();
        if (ctx.state !== "running") {
          ctx.close();
          ok = false;
          continue;
        }
        const bass = ctx.createBiquadFilter(),
          high = ctx.createBiquadFilter();
        bass.type = "lowshelf";
        bass.frequency.value = 200;
        high.type = "highshelf";
        high.frequency.value = 4000;
        ctx
          .createMediaElementSource(el)
          .connect(bass)
          .connect(high)
          .connect(ctx.destination);
        el.__aceTone = { bass, high };
      }
      el.__aceTone.bass.gain.value = BASS_ARG;
      el.__aceTone.high.gain.value = HIGH_ARG;
    } catch {
      ok = false;
    }
  }
  return ok;
})();
