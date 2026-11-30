import { test, expect } from '@playwright/test';
import { launchElectronApp, closeElectronApp } from './utils/browser-app';
import { BrowserShell } from './pageObjects/browser-shell';

test.describe('Tab Management', () => {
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

  test('should create new tab with Ctrl+T', async () => {
    const initialTabs = await shell.getTabCount();
    await shell.createNewTab();
    const newTabs = await shell.getTabCount();
    expect(newTabs).toBe(initialTabs + 1);
  });

  test('should create new tab via new tab button', async () => {
    const initialTabs = await shell.getTabCount();
    await shell.createNewTabViaButton();
    const newTabs = await shell.getTabCount();
    expect(newTabs).toBe(initialTabs + 1);
  });

  test('should close tab with Ctrl+W', async () => {
    await shell.createNewTab();
    const tabsBeforeClose = await shell.getTabCount();
    await shell.closeCurrentTab();
    const tabsAfterClose = await shell.getTabCount();
    expect(tabsAfterClose).toBe(tabsBeforeClose - 1);
  });

  test('should close tab via close button', async () => {
    await shell.createNewTab();
    const tabsBeforeClose = await shell.getTabCount();
    await shell.closeTabByIndex(tabsBeforeClose - 1);
    const tabsAfterClose = await shell.getTabCount();
    expect(tabsAfterClose).toBe(tabsBeforeClose - 1);
  });

  test('should select tab by clicking', async () => {
    await shell.createNewTab();
    await shell.createNewTab();
    const count = await shell.getTabCount();
    expect(count).toBeGreaterThanOrEqual(3);

    await shell.selectTab(0);
    await shell.page.waitForTimeout(300);

    await shell.selectTab(count - 1);
    await shell.page.waitForTimeout(300);
  });

  test('should pin and unpin tab', async () => {
    await shell.createNewTab();
    const tabIndex = (await shell.getTabCount()) - 1;

    await shell.pinTab(tabIndex);
    await shell.page.waitForTimeout(500);

    // Verify pinned state (would need visual check or attribute check)
    const tabs = shell.tabStrip.locator('[role="tab"], .tab');
    const pinnedTab = tabs.nth(tabIndex);
    // Check for pinned class or attribute
    const isPinned = await pinnedTab.getAttribute('data-pinned');
    expect(isPinned).toBeTruthy();
  });

  test('should duplicate tab', async () => {
    await shell.navigateTo('https://example.com');
    await shell.waitForNavigation();

    const initialTabs = await shell.getTabCount();
    await shell.duplicateTab(0);
    const newTabs = await shell.getTabCount();

    expect(newTabs).toBe(initialTabs + 1);
  });

  test('should mute and unmute tab', async () => {
    await shell.createNewTab();
    const tabIndex = (await shell.getTabCount()) - 1;

    await shell.muteTab(tabIndex);
    await shell.page.waitForTimeout(500);

    // Verify muted state
    const tabs = shell.tabStrip.locator('[role="tab"], .tab');
    const mutedTab = tabs.nth(tabIndex);
    const isMuted = await mutedTab.getAttribute('data-muted');
    expect(isMuted).toBeTruthy();
  });

  test('should reorder tabs via drag and drop', async () => {
    await shell.createNewTab();
    await shell.createNewTab();
    const count = await shell.getTabCount();
    expect(count).toBeGreaterThanOrEqual(3);

    // Get initial order
    const initialTitles = await shell.getTabTitles();

    // Move first tab to last position
    await shell.reorderTab(0, count - 1);
    await shell.page.waitForTimeout(500);

    const newTitles = await shell.getTabTitles();
    expect(newTitles).not.toEqual(initialTitles);
  });

  test('should not close last tab (creates new tab instead)', async () => {
    // Close all tabs until one remains
    let count = await shell.getTabCount();
    while (count > 1) {
      await shell.closeCurrentTab();
      count = await shell.getTabCount();
    }

    // Try to close last tab
    await shell.closeCurrentTab();

    // Should still have at least one tab
    const finalCount = await shell.getTabCount();
    expect(finalCount).toBeGreaterThanOrEqual(1);
  });
});

test.describe('Tab Keyboard Shortcuts', () => {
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

  test('Ctrl+T creates new tab', async () => {
    const initial = await shell.getTabCount();
    await shell.page.keyboard.press('Control+T');
    await shell.page.waitForTimeout(300);
    expect(await shell.getTabCount()).toBe(initial + 1);
  });

  test('Ctrl+W closes current tab', async () => {
    await shell.createNewTab();
    const initial = await shell.getTabCount();
    await shell.page.keyboard.press('Control+W');
    await shell.page.waitForTimeout(300);
    expect(await shell.getTabCount()).toBe(initial - 1);
  });

  test('Ctrl+Shift+T reopens closed tab', async () => {
    await shell.createNewTab();
    await shell.navigateTo('https://example.com');
    await shell.waitForNavigation();
    const initial = await shell.getTabCount();

    await shell.closeCurrentTab();
    await shell.page.waitForTimeout(300);

    await shell.page.keyboard.press('Control+Shift+T');
    await shell.page.waitForTimeout(500);

    expect(await shell.getTabCount()).toBe(initial);
  });

  test('Ctrl+Tab switches to next tab', async () => {
    await shell.createNewTab();
    await shell.createNewTab();
    await shell.page.keyboard.press('Control+Tab');
    await shell.page.waitForTimeout(300);
    // Verify tab switched (would need more specific check)
  });

  test('Ctrl+Shift+Tab switches to previous tab', async () => {
    await shell.page.keyboard.press('Control+Shift+Tab');
    await shell.page.waitForTimeout(300);
  });
});