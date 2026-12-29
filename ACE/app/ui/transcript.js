(() => {
  const url = location.href;
  if (!/(^|\.)youtube\.com$/.test(location.hostname)) return { url, text: "" };
  let parts = Array.from(
    document.querySelectorAll(
      "ytd-transcript-segment-renderer .segment-text, transcript-segment-view-model .yt-core-attributed-string",
    ),
    (node) => node.textContent.trim(),
  ).filter(Boolean);
  if (!parts.length)
    for (const track of document.querySelector("video")?.textTracks || []) {
      if (
        ["subtitles", "captions"].includes(track.kind) &&
        track.cues?.length
      ) {
        parts = Array.from(track.cues, (cue) => cue.text);
        break;
      }
    }
  return { url, text: parts.join("\n").slice(0, 120000) };
})();
