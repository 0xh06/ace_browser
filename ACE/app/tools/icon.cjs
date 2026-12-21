const fs = require("fs"),
  { Resvg } = require("@resvg/resvg-js");
const svg = fs.readFileSync("assets/mark.svg");
const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
const frames = sizes.map((width, i) => {
  const png = new Resvg(svg, { fitTo: { mode: "width", value: width } })
    .render()
    .asPng();
  const p = 6 + i * 16;
  header[p] = header[p + 1] = width % 256;
  header.writeUInt16LE(1, p + 4);
  header.writeUInt16LE(32, p + 6);
  header.writeUInt32LE(png.length, p + 8);
  header.writeUInt32LE(offset, p + 12);
  offset += png.length;
  if (width === 256) fs.writeFileSync("assets/icon.png", png);
  return png;
});
fs.writeFileSync("assets/ace.ico", Buffer.concat([header, ...frames]));
const si = require("simple-icons");
const icons = Object.fromEntries(
  [
    ["fr.wikipedia.org", si.siWikipedia],
    ["github.com", si.siGithub],
    ["www.youtube.com", si.siYoutube],
    ["www.google.com", si.siGoogle],
    ["www.reddit.com", si.siReddit],
    ["developer.mozilla.org", si.siMdnwebdocs],
  ].map(([host, i]) => [host, i.path]),
);
fs.writeFileSync(
  "ui/shortcuts.js",
  "// Pictogrammes Simple Icons 14.15.0 (CC0)\nconst brandPaths = " +
    JSON.stringify(icons) +
    ";\\n".replaceAll("\\n", "\n"),
);
