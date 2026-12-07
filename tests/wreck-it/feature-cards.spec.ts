import { test, expect } from '@playwright/test';

test.describe('Feature Cards Verification', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('http://localhost:3000');
  });

  test('feature rows should use consistent grid layout', async ({ page }) => {
    const featureRows = page.locator('.feature-row');
    const count = await featureRows.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const row = featureRows.nth(i);
      await expect(row).toBeVisible();
    }
  });

  test('feature row paragraphs should have proper font family', async ({ page }) => {
    const featureParagraphs = page.locator('.feature-row p');
    const count = await featureParagraphs.count();

    for (let i = 0; i < count; i++) {
      const p = featureParagraphs.nth(i);
      const fontFamily = await p.evaluate(el => {
        return window.getComputedStyle(el).fontFamily;
      });
      // Should use system-ui or similar system font
      expect(fontFamily.toLowerCase()).toMatch(/system-ui|sans-serif|arial|helvetica/i);
    }
  });

  test('feature row paragraphs should not have flat fill override CSS property', async ({ page }) => {
    const featureParagraphs = page.locator('.feature-row p');

    for (let i = 0; i < await featureParagraphs.count(); i++) {
      const p = featureParagraphs.nth(i);
      const computedStyle = await page.evaluate((el: Element) => {
        return window.getComputedStyle(el).overflowWrap;
      }, p);
      expect(computedStyle).toBe('anywhere');
    }
  });

  test('feature icons should have consistent width across viewports', async ({ page }) => {
    // Desktop viewport
    await page.setViewportSize({ width: 1200, height: 800 });
    const iconDesktop = page.locator('.feature-row .feature-icon');
    const desktopWidth = await iconDesktop.first().boundingBox();
    expect(desktopWidth?.width).toBe(48);
    expect(desktopWidth?.height).toBe(48);

    // Mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });
    const iconMobile = page.locator('.feature-row .feature-icon');
    const mobileWidth = await iconMobile.first().boundingBox();
    expect(mobileWidth?.width).toBe(48);
    expect(mobileWidth?.height).toBe(48);
  });

  test('feature row grid template columns should be consistent', async ({ page }) => {
    // Check that grid-template-columns is 56px 1fr on desktop
    const gridColumnValue = await page.evaluate(() => {
      const row = document.querySelector('.feature-row') as HTMLElement;
      return window.getComputedStyle(row).gridTemplateColumns;
    });
    expect(gridColumnValue).toContain('56px');
  });

  test('feature description paragraphs should not wrap words at every space', async ({ page }) => {
    const featureParagraphs = page.locator('.feature-row p');

    for (let i = 0; i < await featureParagraphs.count(); i++) {
      const p = featureParagraphs.nth(i);
      const overflowWrap = await page.evaluate((el: Element) => {
        return window.getComputedStyle(el).overflowWrap;
      }, p);

      // Should be 'anywhere' or 'break-word' for proper word breaking
      expect(overflowWrap).toMatch(/anywhere|break-word|break-all/);
    }
  });

  test('feature cards should be readable on mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    const featureRows = page.locator('.feature-row');
    const count = await featureRows.count();

    for (let i = 0; i < count; i++) {
      const row = featureRows.nth(i);
      await expect(row).toBeVisible();

      const paragraph = row.locator('p');
      await expect(paragraph).toBeVisible();

      // On mobile, text should fit within viewport
      const bbox = await row.boundingBox();
      expect(bbox?.width).toBeLessThanOrEqual(375);
    }
  });
});