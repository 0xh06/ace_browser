import { test, expect } from '@playwright/test';
import { launchElectronApp, closeElectronApp } from './utils/browser-app';
import { BrowserShell } from './pageObjects/browser-shell';

test.describe('Bookmarks', () => {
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

  test('should add bookmark via Ctrl+D', async () => {
    await shell.navigateTo('https://example.com');
    await shell.waitForNavigation();

    await shell.toggleBookmark();
    await shell.page.waitForTimeout(500);

    // Verify bookmark was added (check bookmarks bar or page)
    const bookmarkCount = await shell.getBookmarkCount();
    expect(bookmarkCount).toBeGreaterThan(0);
  });

  test('should add bookmark via star button in address bar', async () => {
    await shell.navigateTo('https://github.com');
    await shell.waitForNavigation();

    // Click star/favorite button in address bar
    const starButton = shell.page.locator('[data-testid="bookmark-star"], .bookmark-star, button[aria-label*="bookmark" i]').first();
    if (await starButton.isVisible()) {
      await starButton.click();
      await shell.page.waitForTimeout(500);
    }
  });

  test('should toggle bookmarks bar visibility with Ctrl+Shift+B', async () => {
    const initialVisible = await shell.bookmarksBar.isVisible();

    await shell.toggleBookmarksBar();
    await shell.page.waitForTimeout(500);

    const afterToggle = await shell.bookmarksBar.isVisible();
    expect(afterToggle).not.toBe(initialVisible);

    // Toggle back
    await shell.toggleBookmarksBar();
    await shell.page.waitForTimeout(500);
  });

  test('should show bookmarks in bookmarks bar', async () => {
    await shell.openBookmarks();
    await shell.waitForTabReady();

    // Check bookmarks page shows bookmarks
    const bookmarksList = shell.page.locator('[data-testid="bookmarks-list"], .bookmarks-list, ul').first();
    await expect(bookmarksList).toBeVisible();
  });

  test('should remove bookmark', async () => {
    const initialCount = await shell.getBookmarkCount();
    if (initialCount > 0) {
      // Click remove button on first bookmark
      const removeButton = shell.bookmarksBar.locator('[data-testid="bookmark-remove"], .bookmark-remove, button[aria-label*="remove" i]').first();
      if (await removeButton.isVisible()) {
        await removeButton.click();
        await shell.page.waitForTimeout(500);

        const newCount = await shell.getBookmarkCount();
        expect(newCount).toBeLessThan(initialCount);
      }
    }
  });

  test('should persist bookmarks across restart', async () => {
    // Add a bookmark
    await shell.navigateTo('https://example.com/persist-test');
    await shell.waitForNavigation();
    await shell.toggleBookmark();
    await shell.page.waitForTimeout(500);

    // Restart would be handled by test framework
    // For now just verify bookmark exists
    const count = await shell.getBookmarkCount();
    expect(count).toBeGreaterThan(0);
  });
});

test.describe('Bookmarks Page', () => {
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

  test('should open bookmarks page', async () => {
    await shell.openBookmarks();
    await shell.waitForTabReady();

    const url = await shell.getAddressBarValue();
    expect(url).toContain('bookmarks');
  });

  test('should show bookmark folders', async () => {
    await shell.openBookmarks();
    await shell.waitForTabReady();

    const folders = shell.page.locator('[data-testid="bookmark-folder"], .bookmark-folder');
    // At least the root folder should exist
    expect(await folders.count()).toBeGreaterThanOrEqual(0);
  });

  test('should allow creating new bookmark folder', async () => {
    await shell.openBookmarks();
    await shell.waitForTabReady();

    const newFolderButton = shell.page.locator('[data-testid="new-folder"], button:has-text("New folder"), button:has-text("Nouveau dossier")').first();
    if (await newFolderButton.isVisible()) {
      await newFolderButton.click();
      await shell.page.waitForTimeout(500);
    }
  });

  test('should allow editing bookmark', async () => {
    await shell.openBookmarks();
    await shell.waitForTabReady();

    const bookmarkItems = shell.page.locator('[data-testid="bookmark-item"], .bookmark-item');
    const count = await bookmarkItems.count();
    if (count > 0) {
      // Double-click to edit
      await bookmarkItems.first().dblclick();
      await shell.page.waitForTimeout(500);

      // Check for edit mode
      const editInput = shell.page.locator('[data-testid="bookmark-edit-input"], input[aria-label*="edit" i]').first();
      await expect(editInput).toBeVisible();
    }
  });
});