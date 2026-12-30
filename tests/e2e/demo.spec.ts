import { expect, test, type Page } from '@playwright/test';
import { expectAccessible, expectNoSidewaysScroll } from './helpers';

/** The width where the demo switches to one panel at a time. */
const isSmall = (page: Page) => (page.viewportSize()?.width ?? 0) < 1088;

/** A small screen shows one panel at a time. */
async function lookAt(page: Page, name: 'Asha' | 'Ravi' | 'Head office') {
  if (isSmall(page)) await page.getByRole('button', { name, exact: true }).click();
  const label = name === 'Head office' ? name : `${name}’s device`;
  return page.getByLabel(label, { exact: true });
}

async function change(page: Page, person: 'Asha' | 'Ravi', edit: () => Promise<void>) {
  const device = await lookAt(page, person);
  await device.getByRole('button', { name: 'Edit' }).click();
  await edit();
  await device.getByRole('button', { name: 'Save on this device' }).click();
}

test('a visitor finishes the demo by hand, and no answer is lost', async ({ page }) => {
  await page.goto('/demo');
  await expect(page.getByRole('button', { name: 'Start the demo' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Start the demo' }).click();
  await expect(page.getByRole('heading', { name: 'Take both devices offline' })).toBeVisible();
  await expectAccessible(page);

  await (await lookAt(page, 'Asha')).getByRole('switch').click();
  await (await lookAt(page, 'Ravi')).getByRole('switch').click();
  await expect(page.getByRole('heading', { name: 'Let them disagree' })).toBeVisible();

  await change(page, 'Asha', () => page.getByRole('radio', { name: 'Clear' }).check());
  await expect(page.getByLabel('Asha’s device').getByText('On this device')).toBeVisible();
  await change(page, 'Ravi', () => page.getByRole('radio', { name: 'Blocked' }).check());
  await expect(page.getByRole('heading', { name: 'Bring the signal back' })).toBeVisible();
  await expectAccessible(page);

  await (await lookAt(page, 'Asha')).getByRole('switch').click();
  await (await lookAt(page, 'Ravi')).getByRole('switch').click();
  await expect(page.getByRole('heading', { name: 'Choose the right answer' })).toBeVisible();

  const headOffice = await lookAt(page, 'Head office');
  await expect(headOffice.getByText('Which answer is right?')).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await headOffice.getByRole('button', { name: 'Choose this answer' }).last().click();
  await expect(page.getByRole('heading', { name: 'Now a harder case' })).toBeVisible();

  await (await lookAt(page, 'Asha')).getByRole('switch').click();
  await change(page, 'Asha', () => page.getByLabel('Site contact').fill('Meera Shah'));
  await expect(page.getByRole('heading', { name: /Change the form/ })).toBeVisible();

  await (await lookAt(page, 'Head office')).getByRole('button', { name: /^Split/ }).click();
  await expect(page.getByRole('heading', { name: 'Bring Asha back' })).toBeVisible();

  const asha = await lookAt(page, 'Asha');
  await asha.getByRole('switch').click();
  await expect(page.getByRole('heading', { name: 'Nobody’s answer was lost' })).toBeVisible();
  await expect(asha.getByText('Last name')).toBeVisible();
  await expect(asha.locator('.value', { hasText: 'Shah' })).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test('refreshing in the middle of the demo keeps the step, the answers and the signal', async ({
  page,
}) => {
  await page.goto('/demo');
  await page.getByRole('button', { name: 'Start the demo' }).click();
  const doStep = page.getByRole('button', { name: 'Do this step for me' });
  await doStep.click();
  await expect(page.getByRole('heading', { name: 'Let them disagree' })).toBeVisible();
  await doStep.click();
  await expect(page.getByRole('heading', { name: 'Bring the signal back' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Bring the signal back' })).toBeVisible();
  const asha = await lookAt(page, 'Asha');
  await expect(asha.getByRole('switch')).not.toBeChecked();
  await expect(asha.getByText('On this device')).toBeVisible();
});

test('the guide says so when the signal comes back too early', async ({ page }) => {
  await page.goto('/demo');
  await page.getByRole('button', { name: 'Start the demo' }).click();
  await page.getByRole('button', { name: 'Do this step for me' }).click();
  await (await lookAt(page, 'Asha')).getByRole('switch').click();
  await expect(page.getByText('First turn the signal off on both devices.')).toBeVisible();
});

test('the guide goes back when both answers agree, and can still be finished', async ({ page }) => {
  await page.goto('/demo');
  await page.getByRole('button', { name: 'Start the demo' }).click();
  const doStep = page.getByRole('button', { name: 'Do this step for me' });
  const titled = (name: string | RegExp) =>
    expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Split/ })).toHaveCount(0);

  await doStep.click();
  await titled('Let them disagree');
  await doStep.click();
  await titled('Bring the signal back');
  await change(page, 'Ravi', () => page.getByRole('radio', { name: 'Clear' }).check());
  await titled('Let them disagree');
  await expect(page.getByText('Both devices give the same answer now.')).toBeVisible();

  // The signal comes back anyway, so both edits sync without a conflict.
  await (await lookAt(page, 'Asha')).getByRole('switch').click();
  await (await lookAt(page, 'Ravi')).getByRole('switch').click();
  await expect(page.getByText('First turn the signal off on both devices.')).toBeVisible();

  await doStep.click();
  await titled('Bring the signal back');
  await doStep.click();
  await titled('Choose the right answer');
  await doStep.click();
  await titled('Now a harder case');
  await doStep.click();
  await titled(/Change the form/);
  await doStep.click();
  await titled('Bring Asha back');
  await doStep.click();
  await titled('Nobody’s answer was lost');
});

test('a demo that has been deleted offers a new one', async ({ page }) => {
  await page.goto('/demo');
  await page.evaluate(() => {
    const demo = {
      projectId: 'aaaaaaaaaaaaaaaa',
      headOfficeToken: 'b'.repeat(32),
      fieldToken: 'c'.repeat(32),
      guideStep: 2,
      offline: [],
    };
    localStorage.setItem('driftsync.demo', JSON.stringify(demo));
  });
  await page.reload();
  await expect(page.getByText('This demo has ended')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start a new demo' })).toBeVisible();
});

test('one click on the first page starts the demo', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try the demo' }).click();
  await expect(page.getByRole('heading', { name: 'Take both devices offline' })).toBeVisible();
});
