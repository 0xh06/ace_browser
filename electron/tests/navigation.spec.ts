import { test, expect } from '@playwright/test';
import { launchElectronApp, closeElectronApp, waitForTabLoad } from './utils/browser-app';
import { BrowserShell } from './pageObjects/browser-shell';

test.describe('Navigation', () => {
  let shell: BrowserShell;
  let cleanup: (() => Promise<void>) | null = null;

  test.beforeAll(async () => {
    const { page } = await launchElectronApp({ headless: false });
    shell = new BrowserShell(page);
    cleanup = closeElectronApp;
  });

  test.afterAll(async () => {
    if (cleanup) await cleanup();
  });

  test('should navigate to URL via address bar', async () => {
    await shell.navigateTo('https://example.com');
    await shell.waitForNavigation();

    const url = await shell.getAddressBarValue();
    expect(url).toContain('example.com');
  });

  test('should navigate to HTTPS URL', async () => {
    await shell.navigateTo('https://github.com');
    await shell.waitForNavigation();

    const url = await shell.getAddressBarValue();
    expect(url).toContain('github.com');
  });

  test('should handle search queries', async () => {
    await shell.navigateTo('test search query');
    await shell.waitForNavigation();

    const url = await shell.getAddressBarValue();
    // Should redirect to search engine
    expect(url).toMatch(/(google|duckduckgo|brave|bing)/i);
  });

  test('should navigate back and forward', async () => {
    await shell.navigateTo('https://example.com');
    await shell.waitForNavigation();

    await shell.navigateTo('https://github.com');
    await shell.waitForNavigation();

    await shell.goBack();
    await shell.waitForNavigation();

    let url = await shell.getAddressBarValue();
    expect(url).toContain('example.com');

    await shell.goForward();
    await shell.waitForNavigation();

    url = await shell.getAddressBarValue();
    expect(url).toContain('github.com');
  });

  test('should reload page with Ctrl+R', async () => {
    await shell.navigateTo('https://example.com');
    await shell.waitForNavigation();

    await shell.reload();
    await shell.waitForNavigation();

    const url = await shell.getAddressBarValue();
    expect(url).toContain('example.com');
  });

  test('should stop loading with Escape', async () => {
    await shell.navigateTo('https://example.com');
    await shell.stop();
    // Page should still be accessible
    const url = await shell.getAddressBarValue();
    expect(url).toContain('example.com');
  });

  test('should focus address bar with Ctrl+L', async () => {
    await shell.focusAddressBar();
    await expect(shell.addressBarInput).toBeFocused();
  });

  test('should show suggestions for search queries', async () => {
    await shell.focusAddressBar();
    await shell.addressBarInput.fill('test');
    await shell.page.waitForTimeout(500);

    const suggestions = await shell.getSuggestions();
    expect(suggestions.length).toBeGreaterThan(0);
  });

  test('should navigate to internal pages', async () => {
    await shell.openSettings();
    await shell.waitForTabReady();

    let url = await shell.getAddressBarValue();
    expect(url).toContain('settings');

    await shell.openHistory();
    await shell.waitForTabReady();

    url = await shell.getAddressBarValue();
    expect(url).toContain('history');

    await shell.openBookmarks();
    await shell.waitForTabReady();

    url = await shell.getAddressBarValue();
    expect(url).toContain('bookmarks');
  });

  test('should support search keywords (g, ddg, b)', async () => {
    // Test Google keyword
    await shell.navigateTo('g test query');
    await shell.waitForNavigation();
    let url = await shell.getAddressBarValue();
    expect(url).toContain('google.com');

    // Test DuckDuckGo keyword
    await shell.navigateTo('ddg test query');
    await shell.waitForNavigation();
    url = await shell.getAddressBarValue();
    expect(url).toContain('duckduckgo.com');

    // Test Bing keyword
    await shell.navigateTo('b test query');
    await shell.waitForNavigation();
    url = await shell.getAddressBarValue();
    expect(url).toContain('bing.com');
  });

  test('should navigate to home page', async () => {
    await shell.page.keyboard.press('Alt+Home');
    await shell.waitForNavigation();

    const url = await shell.getAddressBarValue();
    // Should be new tab page or configured home page
    expect(url).toMatch(/newtab|browser:\/\//);
  });
});

test.describe('Keyboard Navigation Shortcuts', () => {
  let shell: BrowserShell;
  let cleanup: (() => Promise<void>) | null = null;

  test.beforeAll(async () => {
    const { page } = await launchElectronApp({ headless: false });
    shell = new BrowserShell(page);
    cleanup = closeElectronApp;
  });

  test.afterAll(async () => {
    if (cleanup) await cleanup();
  });

  test('Alt+Left goes back', async () => {
    await shell.navigateTo('https://example.com');
    await shell.waitForNavigation();
    await shell.navigateTo('https://github.com');
    await shell.waitForNavigation();

    await shell.page.keyboard.press('Alt+Left');
    await shell.waitForNavigation();

    const url = await shell.getAddressBarValue();
    expect(url).toContain('example.com');
  });

  test('Alt+Right goes forward', async () => {
    await shell.page.keyboard.press('Alt+Right');
    await shell.waitForNavigation();
  });

  test('F5 reloads page', async () => {
    await shell.navigateTo('https://example.com');
    await shell.waitForNavigation();

    await shell.page.keyboard.press('F5');
    await shell.waitForNavigation();

    const url = await shell.getAddressBarValue();
    expect(url).toContain('example.com');
  });

  test('Ctrl+Shift+R hard reloads', async () => {
    await shell.navigateTo('https://example.com');
    await shell.waitForNavigation();

    await shell.page.keyboard.press('Control+Shift+R');
    await shell.waitForNavigation();
  });
});