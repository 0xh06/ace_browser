import { test, type Page, type Browser, type CDPSession, type BrowserContext } from '@playwright/test';
import { spawn, ChildProcess } from 'node:child_process';
import { platform } from 'node:os';

let electronProcess: ChildProcess | null = null;
let cdpSession: CDPSession | null = null;
let browserContext: BrowserContext | null = null;
let electronPage: Page | null = null;

export interface ElectronAppOptions {
  headless?: boolean;
  debugPort?: number;
}

function getNpmCommand(): string {
  // On Windows, npm is npm.cmd
  return platform() === 'win32' ? 'npm.cmd' : 'npm';
}

export async function launchElectronApp(options: ElectronAppOptions = {}): Promise<{
  page: Page;
  context: BrowserContext;
  cdp: CDPSession;
}> {
  const { headless = false, debugPort = 9222 } = options;

  // Start Electron with remote debugging enabled
  const npmCmd = getNpmCommand();
  electronProcess = spawn(npmCmd, ['run', 'dev'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      ELECTRON_REMOTE_DEBUGGING_PORT: String(debugPort),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: platform() === 'win32', // Use shell on Windows for better PATH resolution
  });

  // Wait for Electron to start and CDP to be available
  await waitForCdp(debugPort, 60000);

  // Connect to Electron via CDP
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.connectOverCDP(`http://localhost:${debugPort}`);

  // Get the default context (first browser context)
  const contexts = browser.contexts();
  browserContext = contexts[0] || (await browser.newContext());

  // Create a CDP session for the main frame
  const pages = browserContext.pages();
  electronPage = pages[0] || (await browserContext.newPage());

  cdpSession = await electronPage.context().newCDPSession(electronPage);

  // Wait for the browser UI to be ready
  await electronPage.waitForLoadState('domcontentloaded', { timeout: 30000 });

  return {
    page: electronPage!,
    context: browserContext!,
    cdp: cdpSession!,
  };
}

async function waitForCdp(port: number, timeout: number): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const response = await fetch(`http://localhost:${port}/json/version`);
      if (response.ok) return;
    } catch {
      // Not ready yet
    }
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error(`CDP not available on port ${port} after ${timeout}ms`);
}

export async function closeElectronApp(): Promise<void> {
  if (cdpSession) {
    await cdpSession.detach().catch(() => {});
    cdpSession = null;
  }
  if (browserContext) {
    await browserContext.close().catch(() => {});
    browserContext = null;
  }
  if (electronProcess) {
    electronProcess.kill('SIGTERM');
    electronProcess = null;
  }
}

export function getElectronPage(): Page | null {
  return electronPage;
}

export function getCdpSession(): CDPSession | null {
  return cdpSession;
}

export function getBrowserContext(): BrowserContext | null {
  return browserContext;
}

// Test fixture for Playwright
export const electronTest = test.extend<{
  electronPage: Page;
  electronContext: BrowserContext;
  electronCdp: CDPSession;
}>({
  electronPage: async ({}, use) => {
    const { page } = await launchElectronApp({ headless: false });
    await use(page);
  },
  electronContext: async ({}, use) => {
    const { context } = await launchElectronApp({ headless: false });
    await use(context);
  },
  electronCdp: async ({}, use) => {
    const { cdp } = await launchElectronApp({ headless: false });
    await use(cdp);
  },
});

// Helper to wait for a tab to load
export async function waitForTabLoad(page: Page, timeout = 30000): Promise<void> {
  await page.waitForLoadState('domcontentloaded', { timeout });
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
}

// Helper to get the active WebContentsView URL
export async function getActiveTabUrl(cdp: CDPSession): Promise<string> {
  const { targets } = await cdp.send('Target.getTargets');
  const pageTarget = targets.find((t: any) => t.type === 'page' && t.url.startsWith('http'));
  return pageTarget?.url || 'about:blank';
}

// Helper to execute JavaScript in the active tab
export async function executeInActiveTab<T>(cdp: CDPSession, expression: string): Promise<T> {
  const { targets } = await cdp.send('Target.getTargets');
  const pageTarget = targets.find((t: any) => t.type === 'page' && !t.url.startsWith('browser://'));
  if (!pageTarget) throw new Error('No active page target found');

  const session = await cdp.send('Target.attachToTarget', {
    targetId: pageTarget.targetId,
    flatten: true,
  });

  const result = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  }, { sessionId: session.sessionId });

  await cdp.send('Target.detachFromTarget', { sessionId: session.sessionId });

  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text);
  }

  return result.result.value;
}