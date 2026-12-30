import { expect, test, type Page } from '@playwright/test';
import { createProject, expectAccessible, expectNoSidewaysScroll } from './helpers';

async function expectSound(page: Page, title: string) {
  await expect(page).toHaveTitle(`${title} | DriftSync`);
  await expect(page.locator('h1')).toHaveCount(1);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
}

test('every project screen has a title, one main heading and no accessibility faults', async ({
  page,
}) => {
  await createProject(page);
  await expectSound(page, 'Project links');
  const base = new URL(page.url()).pathname.replace('/share', '');

  await page.goto(`${base}/new`);
  await expectSound(page, 'New inspection');
  await page.getByLabel('Site (needed)').fill('Harbour Mill');
  await page.getByRole('button', { name: 'Save inspection' }).click();
  await expectSound(page, 'Harbour Mill');

  await page.getByRole('link', { name: 'Edit' }).click();
  await expectSound(page, 'Edit Harbour Mill');
  await page.goto(base);
  await expectSound(page, 'Inspections');
  await page.goto(`${base}/records/not-a-real-record`);
  await expectSound(page, 'Inspection not here');
  await page.goto(`${base}/review`);
  await expectSound(page, 'Review');
  await page.goto(`${base}/form`);
  await expectSound(page, 'Form');
  for (const panel of ['Rename', 'Split', 'Remove', 'Choices']) {
    await page.getByRole('button', { name: panel }).first().click();
    await expectSound(page, 'Form');
    await page.getByRole('button', { name: 'Cancel' }).click();
  }
});

test('an unknown address and a missing link explain themselves', async ({ page }) => {
  await page.goto('/nowhere');
  await expect(page.getByText('This page does not exist')).toBeVisible();
  await expectAccessible(page);
  await page.goto('/p/aaaaaaaaaaaaaaaa');
  await expect(page.getByText('You need a project link')).toBeVisible();
  await expectAccessible(page);
});

test('a page that cannot load says so instead of staying blank', async ({ page }) => {
  await page.route(/lab-screen.*\.js/, (route) => route.abort());
  await page.goto('/lab');
  await expect(page.getByText('This page stopped working')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload' })).toBeVisible();
  await expectAccessible(page);
});

test('nothing is written to the console as an error', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Try the demo' }).click();
  await expect(page.getByRole('heading', { name: 'Take both devices offline' })).toBeVisible();
  await page.getByRole('link', { name: 'Failure lab' }).click();
  await page.getByRole('button', { name: 'Run 500 days' }).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  expect(errors).toEqual([]);
});

/** Presses Tab until something with this name has the focus, as a keyboard user would. */
async function tabTo(page: Page, name: string | RegExp) {
  for (let presses = 0; presses < 60; presses++) {
    await page.keyboard.press('Tab');
    const focused = page.locator(':focus');
    if ((await focused.count()) === 0) continue;
    const matches =
      (await page.getByRole('link', { name }).and(focused).count()) +
      (await page.getByRole('button', { name }).and(focused).count()) +
      (await page.getByRole('switch', { name }).and(focused).count()) +
      (await page.getByRole('radio', { name }).and(focused).count()) +
      (await page.getByLabel(name).and(focused).count());
    if (matches > 0) return;
  }
  throw new Error(`Tab never reached ${String(name)}`);
}

test('an inspection can be written and changed using only the keyboard', async ({ page }) => {
  await createProject(page);
  const base = new URL(page.url()).pathname.replace('/share', '');
  await page.goto(`${base}/new`);
  await expect(page.getByRole('heading', { name: 'New inspection' })).toBeVisible();

  await tabTo(page, /^Site \(needed\)/);
  await page.keyboard.type('Canal House');
  await tabTo(page, 'Clear');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await tabTo(page, 'Save inspection');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Canal House' })).toBeVisible();

  await tabTo(page, 'Edit');
  await page.keyboard.press('Enter');
  await tabTo(page, 'Number of floors');
  await page.keyboard.type('4');
  await tabTo(page, 'Save changes');
  await page.keyboard.press('Enter');
  await expect(page.locator('.value', { hasText: '4' })).toBeVisible();
});

test('a disagreement in the demo can be made and settled using only the keyboard', async ({
  page,
}) => {
  await page.goto('/');
  await tabTo(page, 'Try the demo');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Take both devices offline' })).toBeVisible();
  for (const next of ['Let them disagree', 'Bring the signal back', 'Choose the right answer']) {
    await tabTo(page, 'Do this step for me');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: next })).toBeVisible();
  }
  await tabTo(page, 'Choose this answer');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Now a harder case' })).toBeVisible();
});
