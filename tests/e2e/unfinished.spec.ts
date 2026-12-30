import { expect, test, type Page } from '@playwright/test';
import { createProject, expectAccessible, expectNoSidewaysScroll, openLink } from './helpers';

async function openNew(page: Page) {
  await page.getByRole('link', { name: 'Inspections', exact: true }).click();
  await page.getByRole('link', { name: 'New', exact: true }).click();
}

async function addInspection(page: Page, site: string) {
  await openNew(page);
  await page.getByLabel('Site (needed)').fill(site);
  await page.getByRole('button', { name: 'Save inspection' }).click();
  await expect(page.getByRole('heading', { name: site })).toBeVisible();
}

test('a half-written inspection is still there after leaving and reloading', async ({ page }) => {
  await createProject(page);
  await openNew(page);
  await page.getByLabel('Site (needed)').fill('Harbour Mill');
  await page.getByRole('link', { name: 'Inspections', exact: true }).click();
  await page.getByRole('link', { name: 'New', exact: true }).click();
  await expect(page.getByLabel('Site (needed)')).toHaveValue('Harbour Mill');
  await page.reload();
  await expect(page.getByLabel('Site (needed)')).toHaveValue('Harbour Mill');
  await expect(page.getByText('your answers were kept')).toBeVisible();
  await expectAccessible(page);

  // Cancel is the way to throw it away, and saving leaves nothing behind either.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('link', { name: 'New', exact: true }).click();
  await expect(page.getByLabel('Site (needed)')).toHaveValue('');
  await page.getByLabel('Site (needed)').fill('Canal House');
  await page.getByRole('button', { name: 'Save inspection' }).click();
  await expect(page.getByRole('heading', { name: 'Canal House' })).toBeFocused();
  await openNew(page);
  await expect(page.getByLabel('Site (needed)')).toHaveValue('');
});

test('finishing an old draft never replaces an answer that arrived in between', async ({
  page,
  browser,
}) => {
  const links = await createProject(page);
  await addInspection(page, 'Old name');
  await expect(page.getByText('Everything is synced')).toBeVisible();
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Site (needed)').fill('From the draft');
  await page.getByRole('link', { name: 'Inspections', exact: true }).click();

  const ravi = await (await browser.newContext()).newPage();
  await openLink(ravi, links.field, 'Ravi');
  await ravi.getByRole('link', { name: /Old name/ }).click();
  await ravi.getByRole('link', { name: 'Edit' }).click();
  await ravi.getByLabel('Site (needed)').fill('From Ravi');
  await ravi.getByRole('button', { name: 'Save changes' }).click();
  await expect(ravi.getByText('Everything is synced')).toBeVisible();

  await page.reload();
  await page.getByRole('link', { name: /From Ravi/ }).click();
  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page.getByLabel('Site (needed)')).toHaveValue('From the draft');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Which answer is right?')).toBeVisible();
  await expect(page.getByRole('button', { name: /From Ravi/ })).toBeVisible();
});

test('a form published while its reply was lost is not offered again', async ({ page }) => {
  await createProject(page);
  await page.getByRole('link', { name: 'Form', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Notes' }).click();
  await page.getByRole('button', { name: 'Remove “Notes”' }).click();
  await page.route('**/forms', async (route) => {
    await route.fetch(); // The server publishes it, but the reply never arrives.
    await route.abort();
  });
  await page.getByRole('button', { name: 'Publish version 2' }).click();
  await expect(page.getByText('Version 2 is published.')).toBeVisible();
  await expect(page.getByText('Nothing to publish yet.')).toBeVisible();
  await expect(page.getByText('Could not reach the server.')).toHaveCount(0);
});

test('one tab tells the others what it received', async ({ page, context, browser }) => {
  const links = await createProject(page);
  const second = await context.newPage();
  await second.goto(page.url());
  await expect(second.getByText('Everything is synced')).toBeVisible();
  await second.getByRole('link', { name: 'Inspections', exact: true }).click();
  await second.route('**/sync', (route) => route.abort());

  const ravi = await (await browser.newContext()).newPage();
  await openLink(ravi, links.field, 'Ravi');
  await addInspection(ravi, 'Lakeview School');
  await expect(ravi.getByText('Everything is synced')).toBeVisible();

  await page.reload();
  await expect(second.getByRole('link', { name: /Lakeview School/ })).toHaveCount(1);
});

test('blocked storage is explained', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('Denied', 'SecurityError');
    };
  });
  await page.goto('/');
  await page.getByLabel('Project name').fill('North district');
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByLabel('Your name').fill('Asha');
  await page.getByRole('button', { name: 'Open project' }).click();
  await expect(
    page.getByRole('heading', { name: 'This browser is blocking storage' }),
  ).toBeVisible();
  await expectAccessible(page);
});

test('long text without spaces stays inside the page', async ({ page }) => {
  await createProject(page);
  await addInspection(page, 'w'.repeat(300));
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Site (needed)').fill('Mill');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByLabel('History of Site')).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test('a project can be taken off the list on the first page', async ({ page }) => {
  await createProject(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Remove North district from this list' }).click();
  await expect(page.getByText('You need its link to open it again.')).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByText('Opened in this browser')).toHaveCount(0);
});
