# Design Plan — browser Website

## Subject & Brief
A modern, secure, fast desktop browser built with Electron. Features: tab groups, reader mode, sidebar, Chrome-compatible extensions, Google sync, strict security isolation (contextIsolation, sandbox, no Node.js in renderer). Target audience: developers, power users, privacy-conscious users. Primary job: communicate trust, technical credibility, and invite downloads.

---

## Color Palette (5 named values)

| Token | Hex | Role |
|-------|-----|------|
| `--bg-deep` | `#0a0f1a` | Primary background — deep navy, not pure black |
| `--bg-elevated` | `#111827` | Cards, nav, surfaces — subtle elevation |
| `--fg-primary` | `#e8ecf1` | Primary text — off-white with blue tint |
| `--fg-muted` | `#7a8aa3` | Secondary text — readable but recessive |
| `--accent` | `#22d3ee` | Cyan accent — electric, technical, not generic blue |
| `--accent-dim` | `#155e6b` | Accent at 15% opacity for glows/borders |
| `--border` | `#1e293b` | Hairline borders — barely visible |
| `--success` | `#10b981` | Success states only |
| `--warning` | `#f59e0b` | Warning states only |

**Why this palette:** Avoids the generic SaaS dark-mode (near-black + blue/purple gradient). The deep navy (`#0a0f1a`) feels like a browser's chrome — technical, serious. The cyan accent (`#22d3ee`) evokes terminal output, developer tools, "inspect element" — it's the color of the browser's own devtools, not a marketing blue. No gradients as decoration.

---

## Typography

| Role | Font | Why |
|------|------|-----|
| **Display/Headlines** | **Space Grotesk** (variable, 400–700) | Technical, geometric, distinct from Inter/Roboto. Used in devtools, terminal UIs. Wide proportions = confidence. |
| **UI/Body** | **IBM Plex Sans** (variable, 300–600) | Engineering heritage, highly legible at small sizes, distinct from generic Inter. Used in technical documentation. |
| **Code/Mono** | **JetBrains Mono** (variable, 400–500) | The developer's mono. Ligatures, clear distinction 0/O, 1/l. For version numbers, URLs, technical specs. |

**Type scale (clamp-based, fluid):**
- Display: `clamp(2.5rem, 5vw, 4.5rem)` / weight 700 / line-height 1.05 / letter-spacing -0.03em
- H2: `clamp(1.75rem, 3vw, 2.5rem)` / weight 600 / line-height 1.15
- H3: `1.25rem` / weight 600 / line-height 1.3
- Body: `1rem` / weight 400 / line-height 1.7 / max-width 70ch
- Small: `0.875rem` / weight 400 / line-height 1.6
- Micro: `0.75rem` / weight 500 / uppercase / letter-spacing 0.05em (only for true labels: "v1.0.0", "WIN", "MAC", "LINUX")

**No:** accent-colored single words in headlines, ALL CAPS section labels, "eyebrow" labels above headings.

---

## Layout Concept

### Alignment: **Left-aligned hero, left-aligned sections**
- Hero content left-aligned (not centered) — like a terminal, like code, like a browser window
- Sections left-aligned with generous left padding; creates a strong vertical rhythm on the left edge
- Content max-width: 80ch for prose, 1200px for grids

### ASCII Wireframes

```
┌─────────────────────────────────────────────────────────────────┐
│ NAV: logo          [Features] [Security] [Extensions] [Download] │
├─────────────────────────────────────────────────────────────────┤
│ HERO (left-aligned, 60/40 split)                                 │
│ ┌──────────────────────────────┐  ┌──────────────────────────┐  │
│ │ browser                      │  │  ████████████████████    │  │
│ │ A browser that respects      │  │  █ browser://newtab  🔒  │  │
│ │ your privacy and empowers    │  │  █ ████████████████████  │  │
│ │ your workflow                │  │  █ ░░░░░░░░░░░░░░░░░░░░  │  │
│ │                              │  │  █ ░  Welcome to browser  ░  │
│ │ [Download] [View Source]     │  │  ░ ░░░░░░░░░░░░░░░░░░░░  │  │
│ │                              │  │  ░ ░ Tab Groups  Reader   ░  │
│ │ v1.0.0  •  2.3k downloads    │  │  ░ ░ Extensions  Sync     ░  │
│ │ 1.2k visitors  •  847 active │  │  ████████████████████    │  │
│ └──────────────────────────────┘  └──────────────────────────┘  │
├─────────────────────────────────────────────────────────────────┤
│ FEATURES (3-col grid, left-aligned cards)                        │
│ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐              │
│ │ ⬢ Tab Groups │ │ ⬢ Reader     │ │ ⬢ Extensions │              │
│ │ Organize...  │ │ Distraction  │ │ Chrome Web   │              │
│ └──────────────┘ └──────────────┘ └──────────────┘              │
│ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐              │
│ │ ⬢ Sync       │ │ ⬢ Sidebar    │ │ ⬢ Performance│              │
│ │ Google...    │ │ Bookmarks... │ │ Per-tab CPU  │              │
│ └──────────────┘ └──────────────┘ └──────────────┘              │
├─────────────────────────────────────────────────────────────────┤
│ BY THE NUMBERS (inline stats, no cards)                          │
│ 2,341        1,207        847           100%                    │
│ downloads    visitors     active       closed source             │
├─────────────────────────────────────────────────────────────────┤
│ SECURITY (6 items, alternating layout)                           │
│ ┌────────────────────────────┐  ┌────────────────────────────┐  │
│ │ 🔒 Strict Process Isolation│  │ 🔒 Defense-in-Depth URL    │  │
│ │ contextIsolation: true...  │  │ Three validation layers... │  │
│ └────────────────────────────┘  └────────────────────────────┘  │
│ (repeated, alternating left/right)                               │
├─────────────────────────────────────────────────────────────────┤
│ DOWNLOAD (3 platform cards, equal height)                        │
│ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐              │
│ │ WIN  x64     │ │ MAC  ARM64   │ │ LINUX AppImg │              │
│ │ v1.0.0       │ │ v1.0.0       │ │ v1.0.0       │              │
│ │ ~250 MB      │ │ ~280 MB      │ │ ~260 MB      │              │
│ │ [Download]   │ │ [Download]   │ │ [Download]   │              │
│ └──────────────┘ └──────────────┘ └──────────────┘              │
├─────────────────────────────────────────────────────────────────┤
│ EXTENSIONS (3 cards, feature-focused)                            │
│ (similar to features grid)                                       │
├─────────────────────────────────────────────────────────────────┤
│ FOOTER (4-col, left-aligned)                                     │
│ browser  Product  Resources  Legal                               │
│ © 2026 browser. Proprietary and confidential.          [Twitter] [Mail]  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Principles (What Makes This Unique)

1. **Terminal/DevTools aesthetic** — The hero mimics a browser window because the product IS a browser. The mockup isn't decoration; it's the most honest representation.

2. **Left-aligned everything** — Breaks the centered SaaS default. Reads like code, like a terminal, like a browser's devtools panel.

3. **No decorative gradients** — The only gradients are functional: the browser chrome in the mockup, the tab active indicator. No "hero gradient wash."

4. **Stats as inline typography, not cards** — "By the numbers" is a single row of large numbers with labels beneath. No card wrapper, no shadow, no border.

5. **Security section = technical receipts** — Shows actual config values (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`). Not marketing bullets — proof.

6. **One type family for display, one for UI** — Space Grotesk + IBM Plex Sans. No third "accent" face. JetBrains Mono only for code/technical data.

7. **Cyan accent only on interactive elements** — Links, buttons, focus states, active tab indicator. Never on static text.

8. **Motion: one orchestrated moment** — Page load: hero text slides up once. Browser mockup fades in. No scroll-reveal on every card. Reduced motion respected.

---

## Review Against Generic Defaults

| Default Trait | This Design |
|---------------|-------------|
| Warm cream + terracotta | Deep navy + electric cyan |
| Centered hero, gradient wash | Left-aligned hero, browser mockup |
| "SaaS card kit" identical cards | Varied layouts per section (grid, alternating, inline stats) |
| ALL CAPS eyebrow labels | No eyebrow labels |
| Gradient accent on one word in headline | No colored words in headlines |
| `→` on every button/link | No arrows |
| Fade-up on every section | Single page-load animation only |
| Generic Inter + system mono | Space Grotesk + IBM Plex Sans + JetBrains Mono |

---

## Implementation Notes

- CSS custom properties for all tokens
- `@font-face` with `font-display: swap` for all three families
- Fluid type with `clamp()`
- Container queries where useful (card grids)
- `prefers-reduced-motion` disables the single animation
- Visible `:focus-visible` on all interactive elements (cyan outline)
- Semantic HTML5: `<header>`, `<main>`, `<section>`, `<footer>`, `<nav>`
- ARIA labels where needed
- Real stats from `/api/stats` — no hardcoded numbers
- Download tracking via `/api/download`