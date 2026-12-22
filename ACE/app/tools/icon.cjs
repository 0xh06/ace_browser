const fs = require("fs"),
  { Resvg } = require("@resvg/resvg-js");
const svg = fs.readFileSync("assets/mark.svg");
// Native Windows small and taskbar icons at common monitor scale factors.
const sizes = [16, 20, 24, 28, 32, 36, 40, 44, 48, 56, 64, 72, 80, 96, 128, 256];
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
fs.writeFileSync("assets/logo.svg", svg);
if (fs.existsSync("../../ace-website/app/public"))
  fs.writeFileSync("../../ace-website/app/public/ace.svg", svg);
