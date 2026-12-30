import { expect, test } from '@playwright/test';
import { createProject, expectAccessible, expectNoSidewaysScroll, openLink } from './helpers';

test('an offline device on form v1 meets form v2 and nothing is lost', async ({
  page: office,
  browser,
}) => {
  const links = await createProject(office);
  const asha = await (await browser.newContext()).newPage();
  await openLink(asha, links.field, 'Asha');
  await expect(asha.getByRole('link', { name: 'Form' })).toHaveCount(0);

  await asha.getByRole('link', { name: 'New', exact: true }).click();
  await asha.getByLabel('Site (needed)').fill('Lakeview School');
  await asha.getByLabel('Site contact').fill('M. Rao');
  await asha.getByRole('radio', { name: 'Damaged' }).check();
  await asha.getByRole('button', { name: 'Save inspection' }).click();
  await expect(asha.getByText('Everything is synced')).toBeVisible();

  // Asha starts editing on v1, then loses signal.
  await asha.getByRole('link', { name: 'Edit' }).click();
  await asha.getByLabel('Site contact').fill('Meera Rao');
  await asha.getByLabel('Notes').fill('Loose tile by the door');
  await asha.context().setOffline(true);

  // Head office splits the contact, replaces a choice and removes a question.
  await office.reload();
  await expect(office.getByText('Everything is synced')).toBeVisible();
  await office.getByRole('link', { name: 'Form', exact: true }).click();
  await office.getByRole('button', { name: 'Split Site contact' }).click();
  await office.getByLabel('First part').fill('First name');
  await office.getByLabel('Second part').fill('Last name');
  await office.getByRole('button', { name: 'Split', exact: true }).click();

  await office.getByRole('button', { name: 'Choices Fire exit' }).click();
  await office.getByRole('checkbox', { name: 'Damaged' }).uncheck();
  for (const choice of ['Minor damage', 'Major damage']) {
    await office.getByLabel('New choice').fill(choice);
    await office.getByRole('button', { name: 'Add choice' }).click();
  }
  await expectAccessible(office);
  await office.getByRole('button', { name: 'Change choices' }).click();
  await office.getByRole('button', { name: 'Remove Notes' }).click();
  await office.getByRole('button', { name: 'Remove “Notes”' }).click();

  await expect(office.getByText('1 answer will wait in Review')).toBeVisible();
  await expectAccessible(office);
  await expectNoSidewaysScroll(office);
  await office.getByRole('button', { name: 'Publish version 2' }).click();
  await expect(office.getByText('Version 2 is published.')).toBeVisible();

  // Head office edits the first name before Asha returns.
  await office.getByRole('link', { name: 'Inspections' }).click();
  await office.getByRole('link', { name: /Lakeview School/ }).click();
  await office.getByRole('link', { name: 'Edit' }).click();
  await office.getByLabel('First name').fill('Mira');
  await office.getByRole('button', { name: 'Save changes' }).click();
  await expect(office.getByText('Everything is synced')).toBeVisible();

  // Asha saves on v1 while offline, then reconnects and receives v2.
  await asha.getByRole('button', { name: 'Save changes' }).click();
  await expect(asha.getByText('Offline, 2 answers on this device')).toBeVisible();
  await asha.context().setOffline(false);
  await expect(asha.getByText('Everything is synced')).toBeVisible();
  await expect(asha.getByText('First name', { exact: true })).toBeVisible();
  await expect(asha.getByText('Archived answers')).toBeVisible();
  await expect(asha.getByText('Loose tile by the door')).toBeVisible();
  await expectAccessible(asha);

  // Only the first name conflicts. The old choice needs a person.
  await office.reload();
  await office.getByRole('link', { name: /^Review/ }).click();
  const firstName = office.getByRole('region', { name: 'Settle First name' });
  await expect(firstName.getByRole('button', { name: /Meera/ })).toBeVisible();
  await expect(office.getByRole('region', { name: 'Settle Last name' })).toHaveCount(0);
  const exit = office.getByRole('region', { name: 'Settle Fire exit' });
  await expect(exit).toContainText('Damaged');
  await expect(exit).toContainText('This choice was replaced, and more than one could fit.');
  await expectAccessible(office);
  await expectNoSidewaysScroll(office);

  await firstName.getByRole('button', { name: /Meera/ }).click();
  await exit.getByRole('radio', { name: 'Minor damage' }).check();
  await exit.getByRole('button', { name: 'Use this answer' }).click();
  await expect(office.getByRole('heading', { name: 'Nothing to review' })).toBeVisible();
});

test('a draft survives when someone else publishes first', async ({ page, browser }) => {
  const links = await createProject(page);
  const other = await (await browser.newContext()).newPage();
  await openLink(other, links.headOffice, 'Second office');

  for (const [office, name] of [
    [page, 'Building'],
    [other, 'Property'],
  ] as const) {
    await office.getByRole('link', { name: 'Form', exact: true }).click();
    await office.getByRole('button', { name: 'Rename Site', exact: true }).click();
    await office.getByLabel('New name').fill(name);
    await office.getByRole('button', { name: 'Rename', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Publish version 2' }).click();
  await expect(page.getByText('Version 2 is published.')).toBeVisible();
  await other.getByRole('button', { name: 'Publish version 2' }).click();
  await expect(other.getByText('Someone published version 2')).toBeVisible();
  await expect(other.getByText('Rename “Building” to “Property”')).toBeVisible();
  await other.getByRole('button', { name: 'Publish version 3' }).click();
  await expect(other.getByText('Version 3 is published.')).toBeVisible();
});

test('says a form is published only once this device has it', async ({ page }) => {
  await createProject(page);
  await page.getByRole('link', { name: 'Form', exact: true }).click();
  await page.getByRole('button', { name: 'Rename Site', exact: true }).click();
  await page.getByLabel('New name').fill('Building');
  await page.getByRole('button', { name: 'Rename', exact: true }).click();

  await page.route('**/sync', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.getByRole('button', { name: 'Publish version 2' }).click();
  await expect(page.getByText('Version 2 is published.')).toBeVisible();
  expect(await page.getByText('Building', { exact: true }).count()).toBe(1);
});

test('shows how to recover when the app cannot start', async ({ page }) => {
  // This is what a browser sees if it asks for a script in the middle of a deployment.
  await page.route('**/*.{js,tsx}', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  );
  await page.goto('/');
  await expect(page.getByText('reload the page')).toBeVisible();
});
