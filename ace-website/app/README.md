# Website Build Guide

This is a static multi-page site built with Astro and Tailwind CSS.

## Customizing Your Logo & Descriptions

- Logo mark: edit `src/components/LogoMark.astro` (replace the SVG with your own logo SVG or `<img>`).
- Brand name, navigation links, hero text, feature tabs, mods catalog, release notes, and team descriptions: edit `src/data/siteContent.ts`.

## Build & Serve

Run the following commands from inside `app/`:

```bash
npm install
npm run build
```

The static output is generated in `app/dist/` (`index.html` at the top, plus `/mods`, `/release-notes`, `/about`, `/donate`, `/download`, and `/privacy-policy`).

Serve the built folder with any static web server (do not open `index.html` directly from disk):

```bash
npx serve dist
```
