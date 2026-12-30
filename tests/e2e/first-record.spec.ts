import { expect, test } from '@playwright/test';
import { createProject, expectAccessible, expectNoSidewaysScroll, openLink } from './helpers';

test('a record saved in one browser appears in another', async ({ page, browser }) => {
  await page.goto('/');
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  const links = await createProject(page);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  const inspector = await (await browser.newContext()).newPage();
  await openLink(inspector, links.field, 'Asha');
  expect(inspector.url()).not.toContain('#');
  await inspector.getByRole('link', { name: 'New', exact: true }).click();

  await inspector.getByLabel('Site (needed)').fill('Harbour Mill');
  await inspector.getByLabel('Inspected on').fill('2026-12-09');
  await inspector.getByLabel('Number of floors').fill('four');
  await inspector.getByRole('radio', { name: 'Damaged' }).check();
  await inspector.getByRole('button', { name: 'Save inspection' }).click();
  await expect(inspector.getByText('Enter a number, such as 4 or 2.5.')).toBeVisible();
  await expectAccessible(inspector);

  await inspector.getByLabel('Number of floors').fill('4');
  await inspector.getByRole('button', { name: 'Save inspection' }).click();
  await expect(inspector.getByRole('heading', { name: 'Harbour Mill' })).toBeVisible();
  await expectAccessible(inspector);
  await expectNoSidewaysScroll(inspector);

  await openLinkAgain(page, links.headOffice);
  await page.getByRole('link', { name: /Harbour Mill/ }).click();
  await expect(page.getByText('9 Dec 2026')).toBeVisible();
  await expect(page.getByText('Damaged')).toBeVisible();
});

test('a wrong link explains itself', async ({ page }) => {
  await page.goto(`/p/aaaaaaaaaaaaaaaa#${'b'.repeat(32)}`);
  await expect(page.getByText('This link is wrong, or the project has expired.')).toBeVisible();
  await expectAccessible(page);
});

test('a project can be created using only the keyboard', async ({ page }) => {
  await page.goto('/');
  const name = page.getByLabel('Project name');
  // The demo buttons come first, so it takes a few presses to get here.
  for (let presses = 0; presses < 5; presses++) {
    await page.keyboard.press('Tab');
    if (await name.evaluate((field) => field === document.activeElement)) break;
  }
  await expect(name).toBeFocused();
  await page.keyboard.type('Keyboard project');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Your name')).toBeVisible();
});

/** The name is already saved in this browser, so it is not asked again. */
async function openLinkAgain(page: import('@playwright/test').Page, link: string) {
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'Inspections' })).toBeVisible();
}
