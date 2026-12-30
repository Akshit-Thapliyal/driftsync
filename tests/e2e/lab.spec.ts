import { expect, test } from '@playwright/test';
import { expectAccessible, expectNoSidewaysScroll } from './helpers';

test('the real sync code passes every simulated day', async ({ page }) => {
  await page.goto('/lab');
  await expect(page.getByRole('heading', { name: 'Try to lose an answer' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Run 500 days' }).click();
  await expect(page.getByRole('progressbar', { name: 'Days finished' })).toBeVisible();
  await expect(page.getByText('Every rule held on every day')).toBeVisible({ timeout: 45_000 });
  await expectNoSidewaysScroll(page);
});

test('a broken method is caught, and its worst day can be stepped through', async ({ page }) => {
  await page.goto('/lab');
  await page.getByRole('radio', { name: /Newest clock wins/ }).check();
  await page.getByRole('button', { name: 'Run 500 days' }).click();
  await expect(page.getByText(/^\d+ of 500 days failed$/)).toBeVisible({ timeout: 45_000 });
  await expectAccessible(page);

  await page
    .getByRole('button', { name: /^Day \d+$/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: /What happened on day/ })).toBeFocused();
  await expect(page.getByText('nobody was told')).toBeVisible();
  const step = page.getByRole('status').filter({ hasText: / of \d+, after/ });
  const before = await step.innerText();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(step).not.toHaveText(before);
  await page.getByLabel('Show the whole day').check();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
});

test('a run can be cancelled and started again', async ({ page }) => {
  await page.goto('/lab');
  await page.getByRole('button', { name: 'Run 500 days' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  const cancelled = page.getByRole('heading', { name: /^Cancelled after \d+ days/ });
  await expect(cancelled).toBeVisible();
  const text = await cancelled.innerText();
  await page.waitForTimeout(400);
  expect(await cancelled.innerText()).toBe(text);

  await page.getByRole('button', { name: 'Run 500 days' }).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
});

test('the lab says so when the simulator cannot start', async ({ page }) => {
  await page.route(/lab-worker/, (route) => route.abort());
  await page.goto('/lab');
  await page.getByRole('button', { name: 'Run 500 days' }).click();
  await expect(page.getByText('The lab stopped working')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Run 500 days' })).toBeVisible();
});
