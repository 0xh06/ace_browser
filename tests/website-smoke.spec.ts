import { test, expect } from '@playwright/test';

const BASE_URL = 'http://localhost:3000';

test.describe('Website Smoke Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Handle any cookie/banner if present
    await page.goto('/', { waitUntil: 'domcontentloaded' });
  });

  test('Homepage loads and has correct title', async ({ page }) => {
    await page.goto('/en');
    await expect(page).toHaveTitle(/browser/i);
  });

  test('Language switching works', async ({ page }) => {
    await page.goto('/en');

    // Get initial content
    const initialLang = await page.locator('html').getAttribute('lang');
    expect(initialLang).toBe('en');

    // Switch to French
    await page.goto('/fr');
    const frenchLang = await page.locator('html').getAttribute('lang');
    expect(frenchLang).toBe('fr');

    // Switch to Spanish
    await page.goto('/es');
    const spanishLang = await page.locator('html').getAttribute('lang');
    expect(spanishLang).toBe('es');
  });

  test('All footer routes work', async ({ page }) => {
    const footerRoutes = [
      '/en/changelog', '/fr/changelog',
      '/en/privacy', '/fr/privacy',
      '/en/terms', '/fr/terms',
      '/en/cookies', '/fr/cookies',
      '/en/security-disclosure', '/fr/security-disclosure',
      '/en/contact', '/fr/contact',
    ];

    for (const route of footerRoutes) {
      await page.goto(route);
      await expect(page).toHaveURL(`${BASE_URL}${route}`);
      await expect(page.locator('body')).toBeVisible();
    }
  });

  test('Non-prefixed routes redirect correctly', async ({ page }) => {
    const routes = ['/changelog', '/privacy', '/terms', '/cookies', '/security-disclosure', '/contact'];

    for (const route of routes) {
      const response = await page.request.get(`${BASE_URL}${route}`);
      expect(response.status()).toBe(302);
    }
  });

  test('CSP headers are present', async ({ page }) => {
    const response = await page.request.get('/en');
    const csp = response.headers()['content-security-policy'];
    expect(csp).toBeDefined();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src");
  });

  test('Navigation links work', async ({ page }) => {
    await page.goto('/en');

    // Test navigation to various sections
    const navLinks = await page.locator('nav a[href], header a[href]').all();

    for (const link of navLinks) {
      const href = await link.getAttribute('href');
      if (href && (href.startsWith('/en') || href.startsWith('/fr') || href.startsWith('/es'))) {
        await link.click();
        await page.waitForLoadState('domcontentloaded');
        expect(page.url()).toContain(BASE_URL);
      }
    }
  });

  test('Responsive layout works', async ({ page }) => {
    // Desktop
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/en');
    await expect(page.locator('body')).toBeVisible();

    // Mobile
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/en');
    await expect(page.locator('body')).toBeVisible();

    // Tablet
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/en');
    await expect(page.locator('body')).toBeVisible();
  });

  test('Service worker is registered', async ({ page }) => {
    await page.goto('/en');

    const registrations = await page.evaluate(() => {
      return navigator.serviceWorker.getRegistrations().then(regs => regs.map(r => r.scope));
    });

    expect(registrations.length).toBeGreaterThan(0);
  });

  test('PWA manifest link exists', async ({ page }) => {
    await page.goto('/en');
    const manifestLink = await page.locator('link[rel="manifest"]').count();
    expect(manifestLink).toBeGreaterThanOrEqual(1);
  });

  test('No console errors on homepage', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', msg => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });

    await page.goto('/en');
    await page.waitForLoadState('networkidle');

    // Filter out known non-issues
    const significantErrors = errors.filter(e =>
      !e.includes('favicon') &&
      !e.includes('manifest') &&
      !e.includes('net::ERR')
    );

    expect(significantErrors).toEqual([]);
  });
});

test.describe('404 and Error pages', () => {
  test('Unknown routes return 404', async ({ page }) => {
    const response = await page.request.get('/nonexistent-page-12345');
    expect(response.status()).toBe(404);
  });
});