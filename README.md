# browser Project

This repository contains two separate projects with different licensing:

## Project Structure

```
browser/
├── electron/          # Open Source Desktop Browser (MIT License)
├── website/           # Closed Source Website (Proprietary License)
├── .gitignore         # Root gitignore for both projects
└── README.md          # This file
```

---

## electron/ — Open Source Desktop Browser

**License:** MIT License

A privacy-first desktop browser built with Electron, React, and TypeScript.

### Features
- Tab groups & vertical tabs
- Reader mode with customizable themes
- Chrome-compatible extensions (Manifest V3)
- Google Account sync (bookmarks, history, passwords, settings)
- Sidebar with bookmarks, history, downloads, AI assistant
- Split view for side-by-side tabs
- Performance monitoring (per-tab CPU, memory, V8 heap)
- Focus mode for immersive reading
- Screenshot capture tool (visible area, full page, region)
- Customizable new tab page
- HTTPS-only mode with localhost exception
- Encrypted password storage (OS-level: DPAPI/Keychain/libsecret)
- Strict Content Security Policy
- Defense-in-depth URL validation (3 layers, SSRF prevention)

### Tech Stack
- **Framework:** Electron 45 + React 19 + TypeScript 7
- **Build:** electron-vite + Vite 8
- **Database:** better-sqlite3 (local storage)
- **Auto-updates:** electron-updater (GitHub Releases)
- **Styling:** Tailwind CSS 4
- **Testing:** Vitest + Playwright

### Quick Start
```bash
cd electron
npm install
npm run dev          # Development mode
npm run build        # Production build
npm run package:win  # Package for Windows
npm run package:mac  # Package for macOS
npm run package:linux # Package for Linux
```

### Distribution
- Auto-updates via GitHub Releases: `https://github.com/an06s/browser-electron/releases`
- Platform targets: Windows (NSIS, Portable, MSI), macOS (DMG, Universal), Linux (AppImage, deb, rpm, snap, flatpak)

---

## website/ — Closed Source Website

**License:** Proprietary — All Rights Reserved

The marketing/landing website for the browser with real-time statistics.

### Features
- Download/visitor/active user statistics refreshed through HTTP polling
- Multi-language support (English/French)
- Endpoint-specific rate limiting (use Vercel Firewall for shared production limits)
- Custom CSRF protection with session binding
- Privacy-first analytics with event whitelisting
- Service Worker with cache strategies (PWA)
- Strict CSP with nonce injection
- HTTPS enforcement with HSTS

### Tech Stack
- **Runtime:** Node.js + Express
- **Security:** helmet, express-rate-limit, custom CSRF
- **Stats:** HTTP polling (15-second refresh)
- **Database:** libSQL/Turso in production, local SQLite-compatible file in development
- **Frontend:** Vanilla JS + CSS custom properties
- **i18n:** JSON locale files (en.json, fr.json)

### Quick Start
```powershell
cd website
npm install
$env:IP_HASH_SALT = (node -e "console.log(require('crypto').randomBytes(16).toString('hex'))")
npm start
```

### Environment Variables
| Variable | Required | Description |
|----------|----------|-------------|
| `IP_HASH_SALT` | Yes | 32-char hex string for IP hashing in rate limiting |
| `TURSO_DATABASE_URL` | On Vercel | URL of the persistent Turso/libSQL database |
| `TURSO_AUTH_TOKEN` | On Vercel | Authentication token for the Turso database |
| `DB_PATH` | No | Local database file path (default: `website/website-stats.db`) |
| `PORT` | No | Server port (default: 3000) |
| `NODE_ENV` | No | `production` enables HTTPS-only and additional security |

### Deploy to Vercel

Create a Vercel project connected to this repository and set its **Root Directory** to `website`. Before deploying, create a Turso/libSQL database and configure `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, and a generated 32-character hexadecimal `IP_HASH_SALT` in the Vercel project’s environment variables. The app creates its tables on startup; local SQLite data is not copied automatically. The Express app exports its handler for Vercel; local development continues to use a SQLite-compatible file. Stats refresh every 15 seconds instead of relying on process-local WebSocket state. Configure shared production rate limits in Vercel Firewall because in-process limits are per function instance.

---

## License Summary

| Project | License | Use Case |
|---------|---------|----------|
| `electron/` | MIT | Free to use, modify, distribute |
| `website/` | Proprietary | Closed source — no rights granted |

See `electron/LICENSE` and `website/LICENSE` for full terms.

---

## Development Notes

- Both projects are independent — no code dependencies between them
- Each has its own `package.json`, `node_modules/`, and build pipeline
- Root `.gitignore` covers both projects' common ignores
- Each project has its own `.gitignore` for project-specific ignores

---

## Repository Strategy

Currently a monorepo for convenience. For true isolation, consider splitting into separate Git repositories:
- `browser-electron` (public, MIT)
- `browser-website` (private, proprietary)

The Electron app's auto-updater is configured for the public `an06s/browser-electron` GitHub repository.