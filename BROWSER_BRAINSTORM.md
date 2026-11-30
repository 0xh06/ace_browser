# Browser Brainstorming Document

## Executive Summary

This document analyzes the existing Electron-based browser codebase at `c:\Users\an06s\OneDrive\Desktop\BROWSER\electron` and creates a comprehensive task breakdown for building a modern fast web browser with all specified features.

---

## 1. Current Codebase Analysis

### Architecture Overview

| Component | File | Status |
|-----------|------|--------|
| Main Process Entry | `src/main/index.ts` | ✅ Complete |
| Tab Management (BrowserHost) | `src/main/browser-host.ts` | ✅ Core implemented |
| Navigation/URL Resolution | `src/main/navigation.ts` | ✅ Complete |
| Persistence (TSV/JSON) | `src/main/store.ts` | ✅ JSON (not TSV) |
| Preload Script | `src/preload/index.ts` | ✅ Complete |
| React Renderer | `src/renderer/App.tsx` | ✅ Full UI implemented |
| Styling | `src/renderer/styles.css` | ✅ Tailwind + custom vars |
| IPC Contracts | `src/shared/contracts.ts` | ✅ Complete |
| Internal Routes | `src/shared/routes.ts` | ✅ Complete |

### Key Strengths
- **Security**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` on all WebContentsView
- **Tab Management**: WebContentsView-based with new, close, reorder, pin working
- **Persistence**: JSON-based storage (bookmarks, history, passwords, downloads, extensions, settings)
- **UI**: Complete React app with all pages (newtab, history, downloads, bookmarks, passwords, extensions, settings)
- **IPC**: Type-safe contracts with validation
- **Shortcuts**: Comprehensive keyboard accelerators

---

## 2. Gap Analysis by Requirement

### Requirement 1: Complete Tab Management
| Feature | Current Status | Gaps |
|---------|----------------|------|
| New tab | ✅ `createTab()` | - |
| Close tab | ✅ `closeTab()` | - |
| Reorder tabs | ✅ Drag-drop in UI | Needs keyboard shortcut (Ctrl+Shift+PgUp/PgDn) |
| Pin tab | ✅ `togglePinned()` | - |
| Duplicate tab | ❌ Missing | Need IPC + UI action |
| Mute tab | ❌ Missing | Need WebContentsView audio API + UI indicator |
| Tab groups | ❌ Missing | Major feature - needs data model, UI, persistence |
| Tab search/overview | ❌ Missing | Could use command palette |
| Session restore | ❌ Missing | Need to persist tab state on close |

### Requirement 2: Address Bar with Search Suggestions
| Feature | Current Status | Gaps |
|---------|----------------|------|
| Basic address bar | ✅ Implemented | - |
| Search suggestions | ✅ From history/bookmarks | No search engine autocomplete API |
| History dropdown | ✅ In suggestions | - |
| Bookmarks dropdown | ✅ In suggestions | - |
| Favicon in suggestions | ❌ Missing | Need to fetch/render favicons |
| Search engine keyword (e.g., "g query") | ❌ Missing | Need keyword parsing |
| Paste and go/search | ❌ Missing | Context menu or shortcut |

### Requirement 3: Local Persistence (TSV-based)
| Feature | Current Status | Gaps |
|---------|----------------|------|
| Bookmarks | ✅ JSON | Convert to TSV |
| History | ✅ JSON | Convert to TSV, limit 5000 entries |
| Passwords | ✅ JSON (encrypted) | Convert to TSV |
| Downloads | ✅ JSON | Convert to TSV |
| Settings | ✅ JSON | Convert to TSV |
| Extensions | ✅ JSON | Convert to TSV |
| **TSV Format** | ❌ | Need schema design, migration, atomic writes |

### Requirement 4: Strict Security Isolation
| Feature | Current Status | Gaps |
|---------|----------------|------|
| contextIsolation: true | ✅ All WebContentsView | - |
| nodeIntegration: false | ✅ All WebContentsView | - |
| sandbox: true | ✅ All WebContentsView | - |
| Permission handling | ✅ Deny all | Verify no bypass |
| CSP headers | ❌ Missing | Need to add via session |
| HTTPS-only mode | ✅ Setting exists | Verify enforcement |
| Site isolation/Process per site | ⚠️ Partition-based | Each tab has unique partition but not per-site |
| Extension security | ✅ `allowFileAccess: false` | Verify no dangerous APIs exposed |

### Requirement 5: Remote Debugging Port 9222
| Feature | Current Status | Gaps |
|---------|----------------|------|
| CLI flag `--remote-debugging-port=9222` | ❌ Not implemented | Need to add to main process startup |
| DevTools protocol access | ❌ | Need to enable |

### Requirement 6: TDD with Playwright E2E Testing
| Feature | Current Status | Gaps |
|---------|----------------|------|
| Playwright dependency | ❌ Not in package.json | Add `@playwright/test` |
| Test config | ❌ Missing | Need `playwright.config.ts` |
| Test utilities | ❌ Missing | Page objects, helpers |
| Headless: false | ❌ | Config needed |
| Connect to port 9222 | ❌ | Use CDP connection |
| Test scenarios | ❌ | Define comprehensive test matrix |

### Requirement 7: E2E Refinement + Wreck-it Testing
| Feature | Current Status | Gaps |
|---------|----------------|------|
| Clean run tracking | ❌ | Need CI pipeline or script |
| 5 consecutive clean runs | ❌ | Automation needed |
| Chaos testing | ❌ | Network failures, crashes, etc. |

### Requirement 8: Security Review
| Feature | Current Status | Gaps |
|---------|----------------|------|
| Threat model | ❌ | Need STRIDE analysis |
| Dependency audit | ❌ | `npm audit` / `snyk` |
| IPC surface review | ⚠️ Partial | Verify all handlers validate origin |
| CSP implementation | ❌ | Need to add |
| Extension review | ❌ | Verify sandbox |

### Requirement 9: Production Build with Prove-it-Ran Logs
| Feature | Current Status | Gaps |
|---------|----------------|------|
| Build script | ✅ `npm run build` | Works |
| Package script | ✅ `npm run package:win` | Windows only |
| Build verification logs | ❌ | Need artifact generation |
| Smoke tests post-build | ❌ | Need to run after packaging |
| Version stamping | ❌ | Need version in build |

---

## 3. Architectural Decisions Needed

### 3.1 TSV Storage Format Design

**Decision**: Migrate from JSON to TSV for all persistence.

**Proposed Schema**:

```tsv
# bookmarks.tsv
id	title	url	createdAt
uuid	"GitHub"	"https://github.com"	1700000000000

# history.tsv
id	title	url	visitedAt
uuid	"GitHub"	"https://github.com"	1700000000000

# passwords.tsv
id	origin	username	encryptedPassword	createdAt
uuid	"https://github.com"	"user"	"base64encrypted"	1700000000000

# downloads.tsv
id	filename	path	receivedBytes	totalBytes	state	resumable	createdAt
uuid	"file.zip"	"C:\Downloads\file.zip"	1024	2048	completed	false	1700000000000

# settings.tsv
key	value
theme	system
searchEngine	google
homePage	browser://newtab
showBookmarksBar	true
clearDataOnExit	false
httpsOnly	false

# extensions.tsv
id	name	version	path	enabled
ext_id	"Extension Name"	"1.0.0"	"C:\path"	true
```

**Implementation Notes**:
- Use tab as delimiter, escape newlines/tabs in values
- Atomic writes via temp file + rename (already implemented)
- Consider WAL (write-ahead log) for crash resilience
- Migration script needed from current JSON

### 3.2 Tab Groups Data Model

```typescript
interface TabGroup {
  id: string;
  name: string;
  color: string; // CSS color for UI
  tabIds: string[]; // Ordered list of tab IDs
  collapsed: boolean;
  createdAt: number;
}
```

**Integration Points**:
- Add to `BrowserSnapshot`
- Persist in store
- UI: Group indicator in tab strip, collapse/expand
- Drag-drop to move tabs between groups
- Keyboard shortcuts for group navigation

### 3.3 Tab Muting Implementation

```typescript
// In BrowserTab interface
muted: boolean;

// In wireTab()
contents.on('audio-state-changed', (_, audible) => {
  tab.audible = audible;
  update();
});

// IPC: browser:toggle-mute-tab
// UI: Speaker icon on tab, strikethrough when muted
```

### 3.4 Remote Debugging Architecture

```typescript
// In main/index.ts - before app.whenReady()
if (process.argv.includes('--remote-debugging-port=9222')) {
  app.commandLine.appendSwitch('remote-debugging-port', '9222');
}
// OR programmatically:
app.whenReady().then(() => {
  // Note: Electron's remote debugging is process-wide
  // Can't enable per-window, must start with flag
});
```

**Note**: Remote debugging port must be set before `app.whenReady()`. Consider a dedicated launch script.

---

## 4. Detailed Task Breakdown

### Phase 1: Foundation & Security (Week 1)

#### 1.1 TSV Persistence Migration
- [ ] 1.1.1 Design TSV schemas for all data types
- [ ] 1.1.2 Create `TsvStore` class with atomic write/read
- [ ] 1.1.3 Implement migration from JSON to TSV
- [ ] 1.1.4 Add TSV validation and error recovery
- [ ] 1.1.5 Update `BrowserStore` to use TSV backend
- [ ] 1.1.6 Add unit tests for TSV parsing/writing

#### 1.2 Security Hardening
- [ ] 1.2.1 Add CSP headers via session.webRequest.onHeadersReceived
- [ ] 1.2.2 Verify all IPC handlers validate sender origin
- [ ] 1.2.3 Audit preload for dangerous API exposure
- [ ] 1.2.4 Add `webPreferences.spellcheck: false` for privacy
- [ ] 1.2.5 Disable `webPreferences.zoomFactor` fingerprinting
- [ ] 1.2.6 Run `npm audit` and fix vulnerabilities

#### 1.3 Remote Debugging Port
- [ ] 1.3.1 Add `--remote-debugging-port=9222` to launch args
- [ ] 1.3.2 Create launch script (dev/debug/prod modes)
- [ ] 1.3.3 Verify CDP connection works

### Phase 2: Tab Management Enhancements (Week 2)

#### 2.1 Core Tab Features
- [ ] 2.1.1 Implement tab duplication (IPC + UI + shortcut Ctrl+Shift+D)
- [ ] 2.1.2 Implement tab mute/unmute (WebContents.setAudioMuted)
- [ ] 2.1.3 Add audible indicator on tabs (speaker icon)
- [ ] 2.1.4 Add keyboard shortcuts for tab reorder (Ctrl+Shift+PgUp/PgDn)

#### 2.2 Tab Groups
- [ ] 2.2.1 Design TabGroup data model + persistence
- [ ] 2.2.2 Add group management IPC (create, delete, rename, toggle collapse)
- [ ] 2.2.3 Implement drag-drop between groups in tab strip
- [ ] 2.2.4 Add group color indicator UI
- [ ] 2.2.5 Add keyboard navigation (Ctrl+Shift+Arrow for groups)
- [ ] 2.2.6 Persist group state across sessions

#### 2.3 Session Restore
- [ ] 2.3.1 Persist tab state (url, pinned, group, index) on close
- [ ] 2.3.2 Restore tabs on startup (last session or new)
- [ ] 2.3.3 Add "Restore Previous Session" menu option
- [ ] 2.3.4 Handle private window session separately (don't persist)

### Phase 3: Address Bar Enhancements (Week 2-3)

#### 3.1 Search Engine Autocomplete
- [ ] 3.1.1 Add search suggestion API integration (Google/DuckDuckGo/Brave)
- [ ] 3.1.2 Debounce and cache suggestions
- [ ] 3.1.3 Merge with local history/bookmark suggestions
- [ ] 3.1.4 Add favicon fetching for suggestions

#### 3.2 Advanced Address Bar Features
- [ ] 3.2.1 Implement search keywords (g, ddg, b, gh, etc.)
- [ ] 3.2.2 Add "Paste and Go" / "Paste and Search" context menu
- [ ] 3.2.3 Show security details on click (certificate, permissions)
- [ ] 3.2.4 Add URL copying with formatting options

### Phase 4: Playwright E2E Testing Infrastructure (Week 3)

#### 4.1 Test Setup
- [ ] 4.1.1 Add `@playwright/test` to devDependencies
- [ ] 4.1.2 Create `playwright.config.ts` with:
  - `headless: false`
  - CDP connection to port 9222
  - Electron launch config
  - Test timeout settings
- [ ] 4.1.3 Create test utilities/page objects:
  - `BrowserApp` - launch/connect helper
  - `TabStrip` - tab interactions
  - `AddressBar` - navigation/search
  - `PageObjects` for each internal page

#### 4.2 Core Test Scenarios
- [ ] 4.2.1 Tab lifecycle: create, close, reorder, pin, duplicate, mute
- [ ] 4.2.2 Navigation: address bar, back/forward, reload, home
- [ ] 4.2.3 Search: suggestions, history, bookmarks, keywords
- [ ] 4.2.4 Persistence: bookmarks, history, passwords survive restart
- [ ] 4.2.5 Private window: isolation, no persistence
- [ ] 4.2.6 Settings: theme, search engine, homepage, privacy
- [ ] 4.2.7 Downloads: start, pause, resume, cancel, open
- [ ] 4.2.8 Extensions: load, toggle, remove
- [ ] 4.2.9 Command palette: all actions accessible
- [ ] 4.2.10 Find in page, print, zoom

#### 4.3 Wreck-it Testing
- [ ] 4.3.1 Network failure simulation (offline, slow, timeout)
- [ ] 4.3.2 Renderer crash recovery (sandbox crash)
- [ ] 4.3.3 Main process crash recovery
- [ ] 4.3.4 Storage corruption recovery
- [ ] 4.3.5 Extension crash isolation
- [ ] 4.3.6 Memory pressure handling
- [ ] 4.3.7 Rapid tab creation/closure stress test

### Phase 5: E2E Refinement & 5 Clean Runs (Week 4)

#### 5.1 Test Stabilization
- [ ] 5.1.1 Fix all flaky tests
- [ ] 5.1.2 Add retry logic for transient failures
- [ ] 5.1.3 Improve test selectors (data-testid attributes)
- [ ] 5.1.4 Add test setup/teardown for clean state

#### 5.2 Consecutive Run Automation
- [ ] 5.2.1 Create script to run tests 5x consecutively
- [ ] 5.2.2 Track results, stop on failure
- [ ] 5.2.3 Generate summary report
- [ ] 5.2.4 CI integration (GitHub Actions)

### Phase 6: Security Review (Week 4)

#### 6.1 Threat Modeling
- [ ] 6.1.1 Create STRIDE threat model document
- [ ] 6.1.2 Identify trust boundaries
- [ ] 6.1.3 Document attack surfaces

#### 6.2 Code Review
- [ ] 6.2.1 IPC handler validation audit
- [ ] 6.2.2 Preload API surface audit
- [ ] 6.2.3 CSP implementation verification
- [ ] 6.2.4 Extension permission audit
- [ ] 6.2.5 Password encryption verification
- [ ] 6.2.6 Dependency vulnerability scan

#### 6.3 Penetration Testing
- [ ] 6.3.1 Test XSS via malicious pages
- [ ] 6.3.2 Test prototype pollution
- [ ] 6.3.3 Test IPC message spoofing
- [ ] 6.3.4 Test file:// access from web content
- [ ] 6.3.5 Test extension sandbox escape

### Phase 7: Production Build & Verification (Week 5)

#### 7.1 Build Pipeline
- [ ] 7.1.1 Multi-platform build config (Win, Mac, Linux)
- [ ] 7.1.2 Code signing setup (certificates)
- [ ] 7.1.3 Auto-updater integration
- [ ] 7.1.4 Version stamping from git/package.json

#### 7.2 Prove-it-Ran Logs
- [ ] 7.2.1 Build timestamp and git commit in binary
- [ ] 7.2.2 Test execution logs artifact
- [ ] 7.2.3 Security scan results artifact
- [ ] 7.2.4 Performance benchmarks artifact
- [ ] 7.2.5 Build verification script output

#### 7.3 Release Artifacts
- [ ] 7.3.1 Installer (NSIS for Windows, DMG for Mac, AppImage for Linux)
- [ ] 7.3.2 Portable/standalone versions
- [ ] 7.3.3 Checksums (SHA256)
- [ ] 7.3.4 Release notes generation

---

## 5. Technical Debt & Refactoring

| Area | Issue | Priority |
|------|-------|----------|
| `store.ts` | JSON → TSV migration needed | High |
| `browser-host.ts` | 570 lines - consider splitting | Medium |
| `App.tsx` | 643 lines - split into components | Medium |
| `styles.css` | 527 lines - consider CSS modules | Low |
| `navigation.ts` | Add search keyword support | Medium |
| IPC registration | Repetitive boilerplate - generate from contracts | Low |

---

## 6. Testing Strategy Summary

### Test Pyramid
```
                    ┌─────────────┐
                    │   E2E (5)   │ ← Playwright, 5 clean runs
                   ├─────────────┤
                  │  Integration  │ ← IPC, Store, Navigation
                 ├───────────────┤
                │    Unit (50+)   │ ← Pure functions, utilities
               └─────────────────┘
```

### E2E Test Matrix (Target: 50+ tests)

| Category | Count | Description |
|----------|-------|-------------|
| Tab Management | 10 | Create, close, reorder, pin, duplicate, mute, groups |
| Navigation | 8 | Address bar, back/forward, reload, home, search |
| Persistence | 7 | Bookmarks, history, passwords, downloads, settings |
| Private Mode | 4 | Isolation, no history, no cookies |
| Settings | 6 | Theme, search engine, privacy, homepage |
| Extensions | 3 | Load, toggle, remove |
| UI/UX | 6 | Command palette, find, print, zoom, shortcuts |
| Resilience | 6 | Crash recovery, network issues, stress |

---

## 7. Risk Assessment

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| TSV migration data loss | High | Medium | Thorough testing, backup before migrate |
| Tab groups UX complexity | Medium | High | Iterative design, user testing |
| Playwright flakiness | High | High | Retry logic, robust selectors, wait strategies |
| Remote debugging security | Medium | Low | Only enable in dev, document risk |
| Extension sandbox escape | High | Low | `allowFileAccess: false`, CSP, review |
| Performance with many tabs | Medium | Medium | Lazy load, tab discarding, memory monitoring |

---

## 8. Success Criteria

1. ✅ All 9 requirements implemented and verified
2. ✅ 5 consecutive clean E2E test runs
3. ✅ Security review passed with no critical findings
4. ✅ Production builds for Windows/Mac/Linux
5. ✅ Prove-it-ran logs generated for each build
5. ✅ All persistence uses TSV format
6. ✅ Tab groups, mute, duplicate working
7. ✅ Address bar with search engine autocomplete
8. ✅ Remote debugging port 9222 functional

---

## 9. Next Steps

1. **Immediate**: Start Phase 1.1 (TSV migration) and 1.3 (remote debugging)
2. **This Week**: Complete Phase 1, begin Phase 2
3. **Week 2**: Complete Phases 2-3
4. **Week 3**: Complete Phase 4 (Playwright setup + core tests)
5. **Week 4**: Complete Phases 5-6 (refinement + security review)
6. **Week 5**: Complete Phase 7 (production build)

---

*Document generated from codebase analysis on 2026-11-28*
*Codebase location: `c:\Users\an06s\OneDrive\Desktop\BROWSER\electron`*