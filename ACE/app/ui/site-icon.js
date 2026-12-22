// Evaluated in the visited page, never in ACE's own document.
(async () => {
  const candidates = [];
  for (const link of document.querySelectorAll("link[rel][href]")) {
    const rel = link.rel.toLowerCase().split(/\s+/);
    const touch = rel.some((r) => /^apple-touch-icon(-precomposed)?$/.test(r));
    if (!touch && !rel.includes("icon")) continue;
    let url;
    try {
      url = new URL(link.href);
    } catch {
      continue;
    }
    if (
      url.origin !== location.origin ||
      !/^https?:$/.test(url.protocol) ||
      url.username ||
      url.password
    )
      continue;
    const vector =
      link.type === "image/svg+xml" || /\.svg$/i.test(url.pathname);
    const sizes = [...link.sizes].map((s) =>
      /^(\d+)x\1$/i.test(s) ? parseInt(s, 10) : 0,
    );
    const size = vector
      ? 1024
      : Math.max(0, ...sizes.slice(0, 32)) || (touch ? 180 : 0);
    if (size >= 32) candidates.push({ url, size, vector });
    if (candidates.length === 24) break;
  }
  const signal = AbortSignal.timeout(3500);
  for (const { url, vector } of candidates
    .sort((a, b) => b.size - a.size)
    .slice(0, 2)) {
    let src;
    try {
      const response = await fetch(url, {
        mode: "same-origin",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        cache: "force-cache",
        signal,
      });
      if (
        !response.ok ||
        !response.headers.get("content-type")?.startsWith("image/")
      )
        continue;
      const reader = response.body.getReader();
      const chunks = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > 524288) {
          await reader.cancel();
          break;
        }
        chunks.push(value);
      }
      if (total > 524288) continue;
      const type = response.headers.get("content-type").split(";")[0];
      src = URL.createObjectURL(new Blob(chunks, { type }));
      const image = new Image();
      image.src = src;
      await image.decode();
      const size =
        vector && type === "image/svg+xml"
          ? 96
          : Math.min(96, image.naturalHeight, image.naturalWidth);
      if (size < 32) continue;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, size, size);
      return canvas.toDataURL("image/png");
    } catch {
      // An unavailable icon or a restrictive page policy leaves the native icon intact.
    } finally {
      if (src) URL.revokeObjectURL(src);
    }
  }
})();
