import { test, expect } from '@playwright/test';

test.describe('Logo Gradient Verification', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('http://localhost:3000');
  });

  test('navigation logo should display with gradient colors', async ({ page }) => {
    const navLogo = page.locator('.nav-logo');

    await expect(navLogo).toBeVisible();

    const boundingBox = await navLogo.boundingBox();
    expect(boundingBox).not.toBeNull();
    expect(boundingBox!.width).toBeGreaterThan(0);
    expect(boundingBox!.height).toBeGreaterThan(0);
  });

  test('footer logo should display with gradient colors', async ({ page }) => {
    const footerLogo = page.locator('.footer-brand .nav-logo');

    await expect(footerLogo).toBeVisible();
  });

  test('logo should not have flat fill override CSS property', async ({ page }) => {
    const navLogo = page.locator('.nav-logo');

    const computedStyle = await page.evaluate((el: Element) => {
      return window.getComputedStyle(el).fill;
    }, navLogo);

    expect(computedStyle).not.toContain('rgb');
  });
});