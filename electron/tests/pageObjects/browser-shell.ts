import { type Page, type Locator, expect } from '@playwright/test';

export class BrowserShell {
  readonly page: Page;

  // Main shell elements
  readonly tabStrip: Locator;
  readonly addressBar: Locator;
  readonly addressBarInput: Locator;
  readonly bookmarksBar: Locator;
  readonly newTabButton: Locator;
  readonly webViewContainer: Locator;

  constructor(page: Page) {
    this.page = page;
    this.tabStrip = page.locator('[data-testid="tab-strip"], .tab-strip, [role="tablist"]').first();
    this.addressBar = page.locator('[data-testid="address-bar"], .address-bar').first();
    this.addressBarInput = page.locator('[data-testid="address-bar-input"], .address-bar input, input[type="url"]').first();
    this.bookmarksBar = page.locator('[data-testid="bookmarks-bar"], .bookmarks-bar').first();
    this.newTabButton = page.locator('[data-testid="new-tab-button"], button:has-text("+"), .new-tab-button').first();
    this.webViewContainer = page.locator('[data-testid="webview-container"], .webview-container, webview').first();
  }

  // Tab management
  async createNewTab(): Promise<void> {
    await this.page.keyboard.press('Control+T');
    await this.waitForTabReady();
  }

  async createNewTabViaButton(): Promise<void> {
    await this.newTabButton.click();
    await this.waitForTabReady();
  }

  async closeCurrentTab(): Promise<void> {
    await this.page.keyboard.press('Control+W');
    await this.page.waitForTimeout(300);
  }

  async closeTabByIndex(index: number): Promise<void> {
    const tabs = this.tabStrip.locator('[role="tab"], .tab');
    const tab = tabs.nth(index);
    const closeButton = tab.locator('[data-testid="tab-close"], .tab-close, button[aria-label*="close" i]').first();
    await closeButton.click();
    await this.page.waitForTimeout(300);
  }

  async selectTab(index: number): Promise<void> {
    const tabs = this.tabStrip.locator('[role="tab"], .tab');
    await tabs.nth(index).click();
    await this.waitForTabReady();
  }

  async getTabCount(): Promise<number> {
    const tabs = this.tabStrip.locator('[role="tab"], .tab');
    return await tabs.count();
  }

  async getTabTitles(): Promise<string[]> {
    const tabs = this.tabStrip.locator('[role="tab"], .tab');
    const count = await tabs.count();
    const titles: string[] = [];
    for (let i = 0; i < count; i++) {
      const title = await tabs.nth(i).textContent() || '';
      titles.push(title.trim());
    }
    return titles;
  }

  async pinTab(index: number): Promise<void> {
    const tabs = this.tabStrip.locator('[role="tab"], .tab');
    const tab = tabs.nth(index);
    // Right-click for context menu
    await tab.click({ button: 'right' });
    await this.page.locator('[data-testid="context-menu-pin"], text=Pin, text=Épingler').first().click();
    await this.page.waitForTimeout(300);
  }

  async duplicateTab(index: number): Promise<void> {
    const tabs = this.tabStrip.locator('[role="tab"], .tab');
    const tab = tabs.nth(index);
    await tab.click({ button: 'right' });
    await this.page.locator('[data-testid="context-menu-duplicate"], text=Duplicate, text=Dupliquer').first().click();
    await this.waitForTabReady();
  }

  async muteTab(index: number): Promise<void> {
    const tabs = this.tabStrip.locator('[role="tab"], .tab');
    const tab = tabs.nth(index);
    await tab.click({ button: 'right' });
    await this.page.locator('[data-testid="context-menu-mute"], text=Mute, text=Muet').first().click();
    await this.page.waitForTimeout(300);
  }

  async reorderTab(fromIndex: number, toIndex: number): Promise<void> {
    const tabs = this.tabStrip.locator('[role="tab"], .tab');
    const sourceTab = tabs.nth(fromIndex);
    const targetTab = tabs.nth(toIndex);
    await sourceTab.dragTo(targetTab);
    await this.page.waitForTimeout(500);
  }

  // Address bar
  async navigateTo(url: string): Promise<void> {
    await this.addressBarInput.fill(url);
    await this.addressBarInput.press('Enter');
    await this.waitForNavigation();
  }

  async focusAddressBar(): Promise<void> {
    await this.page.keyboard.press('Control+L');
    await expect(this.addressBarInput).toBeFocused();
  }

  async getAddressBarValue(): Promise<string> {
    return await this.addressBarInput.inputValue();
  }

  async getSuggestions(): Promise<string[]> {
    const suggestions = this.page.locator('[data-testid="suggestion"], .suggestion-item, [role="option"]');
    const count = await suggestions.count();
    const items: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await suggestions.nth(i).textContent() || '';
      items.push(text.trim());
    }
    return items;
  }

  async selectSuggestion(index: number): Promise<void> {
    const suggestions = this.page.locator('[data-testid="suggestion"], .suggestion-item, [role="option"]');
    await suggestions.nth(index).click();
    await this.waitForNavigation();
  }

  // Navigation
  async goBack(): Promise<void> {
    await this.page.keyboard.press('Alt+Left');
    await this.waitForNavigation();
  }

  async goForward(): Promise<void> {
    await this.page.keyboard.press('Alt+Right');
    await this.waitForNavigation();
  }

  async reload(): Promise<void> {
    await this.page.keyboard.press('Control+R');
    await this.waitForNavigation();
  }

  async stop(): Promise<void> {
    await this.page.keyboard.press('Escape');
  }

  // Bookmarks
  async toggleBookmark(): Promise<void> {
    await this.page.keyboard.press('Control+D');
    await this.page.waitForTimeout(300);
  }

  async toggleBookmarksBar(): Promise<void> {
    await this.page.keyboard.press('Control+Shift+B');
    await this.page.waitForTimeout(300);
  }

  async clickBookmark(index: number): Promise<void> {
    const bookmarks = this.bookmarksBar.locator('[data-testid="bookmark"], .bookmark-item, a');
    await bookmarks.nth(index).click();
    await this.waitForNavigation();
  }

  async getBookmarkCount(): Promise<number> {
    const bookmarks = this.bookmarksBar.locator('[data-testid="bookmark"], .bookmark-item, a');
    return await bookmarks.count();
  }

  // Wait helpers
  async waitForTabReady(timeout = 10000): Promise<void> {
    await this.page.waitForLoadState('domcontentloaded', { timeout });
    await this.page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
  }

  async waitForNavigation(timeout = 30000): Promise<void> {
    await this.page.waitForLoadState('domcontentloaded', { timeout });
    await this.page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
  }

  // Settings / Internal pages
  async openSettings(): Promise<void> {
    await this.navigateTo('browser://settings');
    await this.waitForTabReady();
  }

  async openHistory(): Promise<void> {
    await this.navigateTo('browser://history');
    await this.waitForTabReady();
  }

  async openBookmarks(): Promise<void> {
    await this.navigateTo('browser://bookmarks');
    await this.waitForTabReady();
  }

  async openDownloads(): Promise<void> {
    await this.navigateTo('browser://downloads');
    await this.waitForTabReady();
  }

  async openExtensions(): Promise<void> {
    await this.navigateTo('browser://extensions');
    await this.waitForTabReady();
  }

  // Window management
  async createPrivateWindow(): Promise<BrowserShell> {
    await this.page.keyboard.press('Control+Shift+N');
    await this.page.waitForTimeout(1000);
    // New window will have its own page - in Playwright we'd need to handle this differently
    // For now return same shell (tests should handle window switching)
    return this;
  }

  // Zoom
  async zoomIn(): Promise<void> {
    await this.page.keyboard.press('Control+Equal');
  }

  async zoomOut(): Promise<void> {
    await this.page.keyboard.press('Control+Minus');
  }

  async zoomReset(): Promise<void> {
    await this.page.keyboard.press('Control+0');
  }

  // Find in page
  async findInPage(text: string): Promise<void> {
    await this.page.keyboard.press('Control+F');
    const findInput = this.page.locator('[data-testid="find-input"], input[placeholder*="find" i]').first();
    await findInput.fill(text);
  }

  // Developer tools
  async openDevTools(): Promise<void> {
    await this.page.keyboard.press('F12');
  }

  // Fullscreen
  async toggleFullscreen(): Promise<void> {
    await this.page.keyboard.press('F11');
  }

  // Print
  async print(): Promise<void> {
    await this.page.keyboard.press('Control+P');
  }
}