import { expect, test, type Page } from '@playwright/test';
import { createProject, expectAccessible, expectNoSidewaysScroll, openLink } from './helpers';

test('work done offline survives a reload and syncs after reconnecting', async ({
  page,
  browser,
}) => {
  const links = await createProject(page);
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await page.reload(); // From here on the service worker serves the app.
  await expect(page.getByText('Everything is synced')).toBeVisible();

  await page.context().setOffline(true);
  await addInspection(page, 'Harbour Mill');
  await expect(page.getByText('Offline, 1 answer on this device')).toBeVisible();
  await expect(page.getByRole('article').getByText('On this device')).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Harbour Mill' })).toBeVisible();
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Number of floors').fill('6');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Offline, 2 answers on this device')).toBeVisible();

  await page.context().setOffline(false);
  await expect(page.getByText('Everything is synced')).toBeVisible();
  await expect(page.getByRole('article').getByText('On this device')).toHaveCount(0);

  const other = await (await browser.newContext()).newPage();
  await openLink(other, links.field, 'Ravi');
  await other.getByRole('link', { name: /Harbour Mill/ }).click();
  await expect(other.getByText('6', { exact: true })).toBeVisible();
});

test.describe('without the service worker', () => {
  // Playwright can only interfere with requests that do not pass through a service worker.
  test.use({ serviceWorkers: 'block' });

  test('a lost reply does not duplicate or lose the answer', async ({ page, browser }) => {
    const links = await createProject(page);
    await expect(page.getByText('Everything is synced')).toBeVisible();

    let lost = 0;
    await page.route('**/sync', async (route) => {
      const sentEdits = route.request().postDataJSON().operations.length;
      if (sentEdits === 0 || lost > 0) return route.continue();
      lost += 1;
      await route.fetch(); // The server saves it…
      await route.abort(); // …but the reply never arrives.
    });
    await addInspection(page, 'Old Post Office');
    await expect(page.getByText('Offline, 1 answer on this device')).toBeVisible();
    await expect(page.getByText('Everything is synced')).toBeVisible({ timeout: 10_000 });
    expect(lost).toBe(1);

    const other = await (await browser.newContext()).newPage();
    await openLink(other, links.field, 'Ravi');
    await expect(other.getByRole('link', { name: /Old Post Office/ })).toHaveCount(1);
  });

  test('a refused answer stays visible with a reason', async ({ page }) => {
    await createProject(page);
    await page.route('**/sync', async (route) => {
      const request = route.request().postDataJSON();
      request.operations.forEach((sent: { value: unknown }) => (sent.value = 42));
      await route.continue({ postData: JSON.stringify(request) });
    });
    await addInspection(page, 'Canal House');
    await expect(page.getByText('1 answer not synced')).toBeVisible();
    await expect(page.getByText('Everything is synced')).toHaveCount(0);
    await page.goto(page.url().replace(/\/records.*/, ''));
    await expect(page.getByRole('heading', { name: 'Inspections' })).toBeVisible();
    await expect(page.getByText('1 answer could not sync')).toBeVisible();
    await expect(page.getByText('Site: Canal House')).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Remove from this list' }).click();
    // One click must not delete the only copy.
    await expect(page.getByText('This is the only copy.')).toBeVisible();
    await expect(page.getByText('1 answer could not sync')).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText('Site: Canal House')).toHaveCount(0);
    await expect(page.getByText('Everything is synced')).toBeVisible();
  });

  test('a tab never says synced while another tab has unsent work', async ({ page, context }) => {
    await createProject(page);
    const second = await context.newPage();
    await second.goto(page.url());
    await expect(second.getByText('Everything is synced')).toBeVisible();

    await context.route('**/sync', (route) => route.abort());
    await addInspection(page, 'Harbour Mill');
    await expect(second.getByText('1 answer on this device')).toBeVisible();
    await expect(second.getByText('Everything is synced')).toHaveCount(0);
  });

  test('a date with a five-digit year is caught before saving', async ({ page }) => {
    await createProject(page);
    await page.getByRole('link', { name: 'Inspections' }).click();
    await page.getByRole('link', { name: 'New', exact: true }).click();
    await page.getByLabel('Site (needed)').fill('Harbour Mill');
    await page.getByLabel('Inspected on').fill('20265-01-12');
    await page.getByRole('button', { name: 'Save inspection' }).click();
    await expect(page.getByText('Enter a real date with a four-digit year.')).toBeVisible();
    await page.getByLabel('Inspected on').fill('2026-01-12');
    await page.getByRole('button', { name: 'Save inspection' }).click();
    await expect(page.getByText('12 Jan 2026')).toBeVisible();
  });

  test('an expired project keeps local work readable and downloadable', async ({ page }) => {
    await createProject(page);
    await addInspection(page, 'Harbour Mill');
    await expect(page.getByText('Everything is synced')).toBeVisible();
    await page.route('**/sync', (route) =>
      route.fulfill({
        status: 401,
        json: { error: { code: 'no_access', message: 'Expired', requestId: 'test' } },
      }),
    );
    await page.reload();
    await expect(page.getByText('This project no longer opens.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Harbour Mill' })).toBeVisible();
    await expectAccessible(page);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download a copy' }).click();
    expect((await download).suggestedFilename()).toBe('driftsync-copy.json');
  });
});

test('opening the project link again works without a signal', async ({ page }) => {
  const links = await createProject(page);
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await page.reload();
  await expect(page.getByText('Everything is synced')).toBeVisible();
  await page.context().setOffline(true);
  await addInspection(page, 'Harbour Mill');

  await page.goto('about:blank');
  await page.goto(links.headOffice);
  await expect(page.getByRole('link', { name: /Harbour Mill/ })).toBeVisible();
  expect(page.url()).not.toContain('#');
});

test('opening a different link to the same project changes the role', async ({ page, browser }) => {
  const links = await createProject(page);
  const visitor = await (await browser.newContext()).newPage();
  await openLink(visitor, links.field, 'Ravi');
  await expect(visitor.getByRole('link', { name: 'Form', exact: true })).toHaveCount(0);
  await visitor.goto(links.headOffice);
  await expect(visitor.getByRole('link', { name: 'Form', exact: true })).toBeVisible();
});

test('two tabs share one device without clashing', async ({ page, context }) => {
  await createProject(page);
  const second = await context.newPage();
  await second.goto(page.url());
  await Promise.all([addInspection(page, 'From tab one'), addInspection(second, 'From tab two')]);
  for (const tab of [page, second]) {
    await expect(tab.getByText('Everything is synced')).toBeVisible();
    await tab.goto(tab.url().replace(/\/records.*/, ''));
    await expect(tab.getByRole('link', { name: /From tab one/ })).toBeVisible();
    await expect(tab.getByRole('link', { name: /From tab two/ })).toBeVisible();
  }
});

/** Moves inside the app without loading a page, so it also works offline. */
async function addInspection(page: Page, site: string) {
  await page.getByRole('link', { name: 'Inspections' }).click();
  await page.getByRole('link', { name: 'New', exact: true }).click();
  await page.getByLabel('Site (needed)').fill(site);
  await page.getByRole('button', { name: 'Save inspection' }).click();
  await expect(page.getByRole('heading', { name: 'New inspection' })).toHaveCount(0);
}
