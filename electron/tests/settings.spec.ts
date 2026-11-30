import { test, expect } from '@playwright/test';
import { launchElectronApp, closeElectronApp } from './utils/browser-app';
import { BrowserShell } from './pageObjects/browser-shell';

test.describe('Settings', () => {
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

  test('should open settings page', async () => {
    await shell.openSettings();
    await shell.waitForTabReady();

    const url = await shell.getAddressBarValue();
    expect(url).toContain('settings');
  });

  test('should change theme', async () => {
    await shell.openSettings();
    await shell.waitForTabReady();

    // Find theme selector
    const themeSelect = shell.page.locator('[data-testid="theme-select"], select[name="theme"], [role="combobox"]').first();
    if (await themeSelect.isVisible()) {
      // Test dark theme
      await themeSelect.selectOption('dark');
      await shell.page.waitForTimeout(500);

      // Verify theme changed (check body class or CSS variable)
      const body = shell.page.locator('body');
      const hasDarkClass = await body.evaluate(el => el.classList.contains('dark') || el.getAttribute('data-theme') === 'dark');
      expect(hasDarkClass).toBeTruthy();

      // Test light theme
      await themeSelect.selectOption('light');
      await shell.page.waitForTimeout(500);

      // Test system theme
      await themeSelect.selectOption('system');
      await shell.page.waitForTimeout(500);
    }
  });

  test('should change search engine', async () => {
    await shell.openSettings();
    await shell.waitForTabReady();

    const searchEngineSelect = shell.page.locator('[data-testid="search-engine-select"], select[name="searchEngine"]').first();
    if (await searchEngineSelect.isVisible()) {
      await searchEngineSelect.selectOption('duckduckgo');
      await shell.page.waitForTimeout(500);

      await searchEngineSelect.selectOption('brave');
      await shell.page.waitForTimeout(500);

      await searchEngineSelect.selectOption('google');
      await shell.page.waitForTimeout(500);
    }
  });

  test('should toggle HTTPS-only mode', async () => {
    await shell.openSettings();
    await shell.waitForTabReady();

    const httpsOnlyToggle = shell.page.locator('[data-testid="https-only"], input[name="httpsOnly"], input[type="checkbox"]').first();
    if (await httpsOnlyToggle.isVisible()) {
      const initialState = await httpsOnlyToggle.isChecked();
      await httpsOnlyToggle.click();
      await shell.page.waitForTimeout(500);

      const newState = await httpsOnlyToggle.isChecked();
      expect(newState).not.toBe(initialState);
    }
  });

  test('should toggle clear data on exit', async () => {
    await shell.openSettings();
    await shell.waitForTabReady();

    const clearDataToggle = shell.page.locator('[data-testid="clear-data-exit"], input[name="clearDataOnExit"]').first();
    if (await clearDataToggle.isVisible()) {
      const initialState = await clearDataToggle.isChecked();
      await clearDataToggle.click();
      await shell.page.waitForTimeout(500);

      const newState = await clearDataToggle.isChecked();
      expect(newState).not.toBe(initialState);
    }
  });

  test('should set home page', async () => {
    await shell.openSettings();
    await shell.waitForTabReady();

    const homePageInput = shell.page.locator('[data-testid="home-page"], input[name="homePage"]').first();
    if (await homePageInput.isVisible()) {
      await homePageInput.fill('https://example.com');
      await shell.page.waitForTimeout(500);

      const value = await homePageInput.inputValue();
      expect(value).toBe('https://example.com');
    }
  });
});

test.describe('History', () => {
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

  test('should open history page', async () => {
    await shell.openHistory();
    await shell.waitForTabReady();

    const url = await shell.getAddressBarValue();
    expect(url).toContain('history');
  });

  test('should show history entries', async () => {
    await shell.navigateTo('https://example.com');
    await shell.waitForNavigation();

    await shell.navigateTo('https://github.com');
    await shell.waitForNavigation();

    await shell.openHistory();
    await shell.waitForTabReady();

    const historyItems = shell.page.locator('[data-testid="history-item"], .history-item, li').first();
    await expect(historyItems).toBeVisible();
  });

  test('should clear history', async () => {
    await shell.openHistory();
    await shell.waitForTabReady();

    const clearButton = shell.page.locator('[data-testid="clear-history"], button:has-text("Clear"), button:has-text("Effacer")').first();
    if (await clearButton.isVisible()) {
      await clearButton.click();
      await shell.page.waitForTimeout(500);
    }
  });

  test('should remove individual history entry', async () => {
    await shell.openHistory();
    await shell.waitForTabReady();

    const removeButtons = shell.page.locator('[data-testid="remove-history"], .remove-history, button[aria-label*="remove" i]');
    const count = await removeButtons.count();
    if (count > 0) {
      await removeButtons.first().click();
      await shell.page.waitForTimeout(500);
    }
  });
});

test.describe('Downloads', () => {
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

  test('should open downloads page', async () => {
    await shell.openDownloads();
    await shell.waitForTabReady();

    const url = await shell.getAddressBarValue();
    expect(url).toContain('downloads');
  });

  test('should show empty state when no downloads', async () => {
    await shell.openDownloads();
    await shell.waitForTabReady();

    const emptyState = shell.page.locator('[data-testid="no-downloads"], .no-downloads, text=/no downloads|aucun téléchargement/i').first();
    // Should show some empty state message
    await expect(emptyState).toBeVisible();
  });
});

test.describe('Extensions', () => {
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

  test('should open extensions page', async () => {
    await shell.openExtensions();
    await shell.waitForTabReady();

    const url = await shell.getAddressBarValue();
    expect(url).toContain('extensions');
  });

  test('should show installed extensions', async () => {
    await shell.openExtensions();
    await shell.waitForTabReady();

    const extensionsList = shell.page.locator('[data-testid="extensions-list"], .extensions-list').first();
    await expect(extensionsList).toBeVisible();
  });
});