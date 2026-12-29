import { expect, test } from '@playwright/test';

test('a missing script is an error, not a web page', async ({ request }) => {
  // The offline cache would otherwise store the page as if it were the script.
  expect((await request.get('/assets/index-missing.js')).status()).toBe(404);
});

test('a link into the app opens the app, with its security rules', async ({ request }) => {
  const response = await request.get('/p/abcdefgh23456789/review');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('text/html');
  expect(response.headers()['content-security-policy']).toContain("default-src 'self'");
  expect(await response.text()).toContain('id="root"');
});

test('nothing the app needs is blocked by its own security rules', async ({ page }) => {
  const blocked: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) blocked.push(message.text());
  });
  await page.goto('/');
  await expect(page.getByLabel('Project name')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(blocked.map((text) => text.slice(0, 80))).toEqual([]);
});
