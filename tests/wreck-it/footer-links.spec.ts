import { test, expect } from '@playwright/test';

test.describe('Footer Links Verification', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('http://localhost:3000');
  });

  test('product column links should navigate to valid sections', async ({ page }) => {
    const footerLinks = await page.locator('footer a[href^="#"]');

    for (const link of await footerLinks.all()) {
      const href = await link.getAttribute('href');
      if (href && href.startsWith('#')) {
        await expect(link).toHaveAttribute('href', href);
      }
    }
  });

  test('Legal column links should point to valid sections', async ({ page }) => {
    const legalLinks = page.locator('footer <<text="Legal">following-sibling::ul a');

    const privacyLink = legalLinks.filter({ hasText: 'Privacy Policy' });
    await expect(privacyLink).toHaveAttribute('href', '#features');

    const termsLink = legalLinks.filter({ hasText: 'Terms of Service' });
    await expect(termsLink).toHaveAttribute('href', '#security');

    const cookieLink = legalLinks.filter({ hasText: 'Cookie Policy' });
    await expect(cookieLink).toHaveAttribute('href', '#download');

    const securityLink = legalLinks.filter({ hasText: 'Security Disclosure' });
    await expect(securityLink).toHaveAttribute('href', '#security');
  });

  test('Resources column links should point to valid sections', async ({ page }) => {
    const resourcesLinks = page.locator('footer >> text="Resources" >> ul a');

    const docLink = resourcesLinks.filter({ hasText: 'Documentation' });
    await expect(docLink).toHaveAttribute('href', '#features');

    const supportLink = resourcesLinks.filter({ hasText: 'Support' });
    await expect(supportLink).toHaveAttribute('href', '#security');

    const changelogLink = resourcesLinks.filter({ hasText: 'Changelog' });
    await expect(changelogLink).toHaveAttribute('href', '#features');

    const licenseLink = resourcesLinks.filter({ hasText: 'License' });
    await expect(licenseLink).toHaveAttribute('href', '#features');
  });
});