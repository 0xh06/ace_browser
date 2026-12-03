# browser-electron — Open Source Desktop Browser

**License:** MIT License

A privacy-first desktop browser built with Electron, React, and TypeScript.

## Features

- **Tab Groups & Vertical Tabs** — Organize tabs into collapsible groups with custom colors
- **Reader Mode** — Distraction-free reading with customizable fonts, themes, and text sizes
- **Chrome-Compatible Extensions** — Install extensions from the Chrome Web Store or local .crx files
- **Google Account Sync** — Sync bookmarks, history, passwords, settings, and extensions
- **Sidebar & Split View** — Access bookmarks, history, downloads, and AI assistant from a collapsible sidebar
- **Performance Monitoring** — Real-time CPU, memory, and V8 heap per tab with color-coded indicators
- **Focus Mode** — Hide the UI for immersive reading or work
- **Capture Tool** — Capture visible area, full page, or custom region with annotation
- **Customizable New Tab** — Beautiful gradient backgrounds, custom images, and quick-access shortcuts
- **HTTPS-Only Mode** — Automatic HTTP to HTTPS upgrade with localhost exception
- **Encrypted Password Storage** — OS-level encryption via Electron's safeStorage API
- **Strict Content Security Policy** — CSP headers on all internal pages
- **Defense-in-Depth URL Validation** — Three independent validation layers prevent SSRF

## Architecture

```text
electron/
├── src/
│   ├── main/
│   │   ├── index.ts           # Windows, browser://, sessions, and validated IPC
│   │   ├── browser-host.ts    # Tab WebContentsView, navigation, downloads
│   │   └── store-sqlite.ts    # Versioned JSON store with safeStorage encryption
│   ├── preload/
│   │   └── index.ts           # Limited contextBridge API for browser:// pages
│   ├── renderer/
│   │   ├── App.tsx            # Browser UI, toolbar, and internal pages
│   │   ├── styles.css         # Semantic tokens and light/dark styles
│   │   └── index.html
│   └── shared/
│       ├── contracts.ts       # Typed contracts Main/Preload/Renderer
│       └── routes.ts          # Allowlist of internal routes
├── electron.vite.config.ts
└── package.json
```

### Internal Routes

| Route | Content |
|---|---|
| `browser://newtab` | Search and quick access from local history |
| `browser://history` | Search and delete browsing history |
| `browser://downloads` | Progress, pause, resume, and open downloads |
| `browser://bookmarks` | Add, open, and remove bookmarks |
| `browser://passwords` | Encrypted credentials management via safeStorage |
| `browser://extensions` | Load, enable, and manage extensions |
| `browser://settings` | Appearance, homepage, search engine, privacy |
| `browser://shell` | Browser chrome interface (tabs, address bar, menu) |

## Development

```bash
cd electron
npm install
npm run dev           # Development mode
npm run build         # Production build
npm run preview       # Preview built files
npm run typecheck     # TypeScript type checking
npm test              # Unit tests
npm run test:e2e      # End-to-end tests
npm run package:win   # Package for Windows
npm run package:mac   # Package for macOS
npm run package:linux # Package for Linux
```

## Security

- **contextIsolation**: Enabled — renderer has no Node.js access
- **nodeIntegration**: Disabled — no Node.js APIs in renderer
- **sandbox**: Enabled — all web content in sandboxed WebContentsView
- **safeStorage**: OS-level encryption for passwords (DPAPI/Keychain/libsecret)
- **URL Validation**: 3-layer SSRF prevention (main process, preload, renderer)
- **Permission Blocking**: All permission requests denied by default
- **CSP**: Strict Content Security Policy on all internal pages

## Build Outputs

- Windows: `release/win-unpacked/browser.exe` (portable, NSIS installer, MSI)
- macOS: `release/browser.dmg` (Universal — Apple Silicon + Intel)
- Linux: AppImage, deb, rpm, snap, flatpak in `release/`

## Distribution

Auto-updates are published to GitHub Releases: [an06s/browser-electron](https://github.com/an06s/browser-electron/releases)

---

## Related Projects

- **Website** (closed source): See the root [`website/`](../website/) directory for the marketing site