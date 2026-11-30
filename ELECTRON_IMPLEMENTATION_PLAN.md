# Electron Browser Implementation Plan

## Overview
Build a modern fast web browser using Electron + React + TypeScript with all specified features.

---

## Phase 1: Remote Debugging & Testing Setup (Week 1, Day 1-2)

### 1.1 Remote Debugging Port 9222
**Files to modify:**
- `electron/src/main/index.ts` - Add launch argument

**Changes:**
```typescript
app.whenReady().then(async () => {
  // Add before app.whenReady()
  if (process.argv.includes('--remote-debugging-port=9222')) {
    app.commandLine.appendSwitch('remote-debugging-port', '9222');
  }
  // existing code...
})
```

### 1.2 Playwright E2E Testing Setup
**Files to add/create:**
- `electron/package.json` - Add `@playwright/test` devDependency
- `electron/playwright.config.ts` - Test configuration
- `electron/tests/browser-app.spec.ts` - Core E2E tests

**playwright.config.ts:**
```typescript
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',

  use: {
    baseURL: 'browser://newtab',
    trace: 'on-first-retry',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], headless: false },
    },
  ],

  webServer: {
    command: 'npm run electron',
    url: 'http://localhost:9222',
    reuseExistingServer: !process.env.CI,
  },
});
```

---

## Phase 2: TSV Persistence Migration (Week 1, Day 3-5)

### 2.1 TSV Storage Class
**Files to create:**
- `electron/src/main/storage/tsv-store.ts`

```typescript
interface TsvStore<T> {
  filePath: string;
  save(T[]): Promise<void>;
  load(): Promise<T[]>;
  clear(): Promise<void>;
}
```

### 2.2 Migrate Store
**File to modify:**
- `electron/src/main/store.ts` - Convert from JSON to TSV for all data types

**TSV schemas:**
```typescript
// bookmarks.tsv
id (uuid), title, url, createdAt (timestamp)

// history.tsv
id (uuid), title, url, visitedAt (timestamp)

// passwords.tsv
id (uuid), origin, username, encryptedPassword, createdAt

// downloads.tsv
id (uuid), filename, path, receivedBytes, totalBytes, state, createdAt

// settings.tsv
key (string), value (string)

// extensions.tsv
id (uuid), name, version, path, enabled
```

**Migration script** to convert existing JSON to TSV.

---

## Phase 3: Advanced Tab Features (Week 1, Day 5 + Week 2)

### 3.1 Tab Mute/Unmute
**File to modify:**
- `electron/src/main/browser-host.ts`

**Add methods:**
```typescript
toggleMute(tabId: string): void {
  const view = this.views.get(tabId);
  if (view) {
    view.webContents.setAudioMuted(!view.webContents.isAudioMuted());
  }
}
```

**IPC registration:**
```typescript
register('browser:toggle-mute', (host) => host.toggleMute(tabId))
```

### 3.2 Tab Duplication
**Add methods:**
```typescript
duplicateTab(tabId: string): void {
  const from = this.views.get(tabId);
  if (from) {
    this.createTab(from.url, false, from.partition);
  }
}
```

**IPC registration:**
```typescript
register('browser:duplicate-tab', (host, id) => host.duplicateTab(id), true)
```

### 3.3 Update Contracts
**File to modify:**
- `electron/src/shared/contracts.ts` - Add mute and duplicate to TabInfo

---

## Phase 4: Address Bar Search Enhancements (Week 2)

### 4.1 Search Keyword Support
**File to modify:**
- `electron/src/main/navigation.ts`

**Add keywords:**
```typescript
const SEARCH_KEYWORDS: Record<string, string> = {
  g: 'https://www.google.com/search?q=',
  ddg: 'https://duckduckgo.com/?q=',
  b: 'https://www.bing.com/search?q=',
};
```

### 4.2 Favicon Retrieval
**Add to browser-host.ts:**
```typescript
async function fetchFavicon(url: string, width: number = 16, height: number = 16): Promise<Buffer | null> {
  // Use Google favicon service or local caching
  return fetch(faviconUrl).then(r => r.buffer());
}
```

---

## Phase 5: E2E Testing & Refinement (Week 2-3)

### 5.1 Core E2E Tests
**Test scenarios (50+):**
- Tab lifecycle: create, close, reorder, pin, duplicate, mute
- Navigation: address bar, back/forward, reload, home, search
- Persistence: bookmarks, history, passwords survive restart
- Private window: isolation, no persistence
- Settings: theme, search engine, privacy, homepage
- Downloads: start, pause, resume, cancel, open
- Extensions: load, toggle, remove
- Command palette: all actions accessible
- Find in page, print, zoom

### 5.2 Wreck-it Testing Script
**File to create:**
- `electron/scripts/wreck-it-test.ts`

```bash
# Script to run tests 5 times consecutively
npm run test:wreck-it  # Runs 5x, stops on first failure
```

Success criteria: 5 consecutive clean runs with no flaky tests.

---

## Phase 6: Security Review (Week 3-4)

### 6.1 CSP Headers
**File to modify:**
- `electron/src/main/index.ts`

```typescript
browserSession.webRequest.onHeadersReceived((details, callback) => {
  callback({
    responseHeaders: {
      ...details.responseHeaders,
      'Content-Security-Policy': ['default-src \'self\''],
    },
  });
});
```

### 6.2 IPC Handler Validation
**Audit checklist:**
- All handlers validate sender origin using `getShellHost()`
- No unvalidated IPC messages
- All inputs sanitized

### 6.3 Vulnerability Scan
```bash
npm audit
# Run with --audit-level=moderate
```

### 6.4 Threat Model (STRIDE)
Document in `electron/SECURITY_REVIEW.md`.

---

## Phase 7: Production Build & Prove-it-Ran (Week 4-5)

### 7.1 Build Verification
**File to create:**
- `electron/scripts/build-verify.js`

```javascript
// Generate build proof logs
console.log('Build Time:', new Date().toISOString());
console.log('Git Commit:', childProcess.execSync('git rev-parse HEAD'));
console.log('Version:', require('../package.json').version);
```

### 7.2 Prove-it-Ran Logs
Generate on build:
- Build timestamp
- Git commit hash
- Version number
- Test execution logs artifact
- Security scan results artifact

---

## Phased Task Checklist

### Immediate (This Week)
- [ ] 1.1 Add `--remote-debugging-port=9222` to launch args
- [ ] 1.2 Install and configure Playwright
- [ ] 1.3 Create initial test scenarios
- [ ] 2.1 Design TSV schemas
- [ ] 2.2 Create TsvStore class
- [ ] 2.3 Implement migration from JSON to TSV

### Week 2
- [ ] 3.1 Implement tab mute/unmute
- [ ] 3.2 Implement tab duplication
- [ ] 4.1 Add search keyword support (g, ddg, b)
- [ ] 4.2 Implement favicon retrieval
- [ ] 5.1 Write core E2E test scenarios (30+)
- [ ] 5.2 Create wreck-it test script

### Week 3
- [ ] 5.3 Refine and stabilize E2E tests (target: 50 tests)
- [ ] 5.4 Run 5 consecutive clean runs
- [ ] 6.1 Add CSP headers
- [ ] 6.2 Audit IPC handlers
- [ ] 6.3 Run vulnerability scan
- [ ] 6.4 Document threat model

### Week 4
- [ ] 7.1 Create build verification script
- [ ] 7.2 Generate prove-it-ran logs
- [ ] 7.3 Multi-platform build testing

---

## Summary Checklist for 9 Requirements

| # | Requirement | Status |
|---|-------------|--------|
| 1 | Complete tab management | Core done, adding mute/duplicate |
| 2 | Address bar with search/history/bookmarks | Core done, adding keywords |
| 3 | Local persistence (TSV-based) | JSON now, need TSV migration |
| 4 | Strict security isolation | ✅ Done (contextIsolation, sanbox) |
| 5 | Remote debugging port 9222 | Adding |
| 6 | TDD with Playwright | Setup needed |
| 7 | E2E refinement + 5 clean runs | Adding wreck-it script |
| 8 | Security review | Adding CSP + threat model |
| 9 | Production build with logs | Adding verification script |

---

*Document created: 2026-11-28*