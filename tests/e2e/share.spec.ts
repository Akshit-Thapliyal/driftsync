import { expect, test, type Page } from '@playwright/test';
import { createProject, expectAccessible, openLink } from './helpers';

const readClipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

test('each button copies its own link', async ({ page }) => {
  const links = await createProject(page);
  const buttons = page.getByRole('button', { name: 'Copy link' });

  await buttons.first().click();
  await expect(page.getByText('Copied')).toHaveCount(1);
  expect(await readClipboard(page)).toBe(links.field);

  await buttons.last().click();
  await expect(page.getByText('Copied')).toHaveCount(2);
  expect(await readClipboard(page)).toBe(links.headOffice);
});

test('copies the link another way when the browser refuses the first', async ({ page }) => {
  const links = await createProject(page);
  await page.evaluate(() => navigator.clipboard.writeText('something older'));
  await refuseClipboard(page);

  await page.getByRole('button', { name: 'Copy link' }).first().click();
  await expect(page.getByText('Copied')).toBeVisible();
  expect(await readClipboard(page)).toBe(links.field);
});

test('says clearly that nothing was copied, and selects the link', async ({ page }) => {
  const links = await createProject(page);
  await refuseClipboard(page);
  await page.evaluate(() => {
    document.execCommand = () => false;
  });

  await page.getByRole('button', { name: 'Copy link' }).first().click();
  await expect(page.getByText('Not copied. Your browser blocked it.')).toBeVisible();
  await expect(page.getByText('Copied', { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => getSelection()?.toString())).toBe(links.field);
  await expectAccessible(page);
});

test('clicking anywhere on a date opens the calendar', async ({ page, browser }) => {
  const links = await createProject(page);
  const inspector = await (await browser.newContext()).newPage();
  await openLink(inspector, links.field, 'Asha');
  await inspector.getByRole('link', { name: 'New', exact: true }).click();
  const date = inspector.getByLabel('Inspected on');
  const isOpen = () => date.evaluate((input) => input.matches(':open'));
  const width = await date.evaluate((input) => input.clientWidth);

  // The text at the left, the empty middle, and the icon at the right.
  for (const x of [20, width / 2, width - 22]) {
    await date.click({ position: { x, y: 20 } });
    await expect.poll(isOpen, `clicked ${x} px from the left`).toBe(true);
    await inspector.keyboard.press('Escape');
    await expect.poll(isOpen).toBe(false);
  }
});

test('a date can still be typed', async ({ page }) => {
  await createProject(page);
  await page.getByRole('link', { name: 'Inspections' }).first().click();
  await page.getByRole('link', { name: 'New', exact: true }).click();
  const date = page.getByLabel('Inspected on');
  // Day and month are the same, because their order depends on the computer.
  await date.focus();
  await page.keyboard.type('12122026');
  await expect(date).toHaveValue('2026-12-12');
});

async function refuseClipboard(page: Page) {
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('refused'));
  });
}
