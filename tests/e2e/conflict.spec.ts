import { expect, test, type Page } from '@playwright/test';
import { createProject, expectAccessible, expectNoSidewaysScroll, openLink } from './helpers';

test('two offline edits to one answer become a conflict that head office settles', async ({
  page: office,
  browser,
}) => {
  const links = await createProject(office);
  const asha = await (await browser.newContext()).newPage();
  const ravi = await (await browser.newContext()).newPage();

  await openLink(asha, links.field, 'Asha');
  await asha.getByRole('link', { name: 'New', exact: true }).click();
  await asha.getByLabel('Site (needed)').fill('Lakeview School');
  await asha.getByLabel('Site contact').fill('M. Rao');
  await asha.getByRole('button', { name: 'Save inspection' }).click();
  await expect(asha.getByText('Everything is synced')).toBeVisible();

  await openLink(ravi, links.field, 'Ravi');
  await ravi.getByRole('link', { name: /Lakeview School/ }).click();
  await asha.context().setOffline(true);
  await ravi.context().setOffline(true);

  await editContact(asha, 'Meera Rao');
  await editContact(ravi, 'Mira Rao');
  // A different field on the same record must merge quietly.
  await ravi.getByRole('link', { name: 'Edit' }).click();
  await ravi.getByLabel('Number of floors').fill('3');
  await ravi.getByRole('button', { name: 'Save changes' }).click();

  for (const inspector of [asha, ravi]) {
    await inspector.context().setOffline(false);
    await expect(inspector.getByText('Everything is synced')).toBeVisible();
  }

  await office.reload(); // Fetches at once instead of waiting for the next background check.
  await office.getByRole('link', { name: 'Review' }).click();
  await expect(office.getByRole('button', { name: /Meera Rao Asha, form v1/ })).toBeVisible();
  await expect(office.getByText('Number of floors')).toHaveCount(0);
  await expectAccessible(office);
  await expectNoSidewaysScroll(office);
  await office.getByRole('button', { name: /Mira Rao/ }).click();
  await expect(office.getByRole('heading', { name: 'Nothing to review' })).toBeVisible();
  await expect(office.getByText('Everything is synced')).toBeVisible();

  for (const inspector of [asha, ravi]) {
    await inspector.reload();
    const history = inspector.getByRole('list', { name: 'History of Site contact' });
    await expect(history.getByRole('listitem')).toHaveCount(4);
    await expect(history.getByRole('listitem').last()).toContainText('Mira Rao');
    await expect(inspector.getByText('Answers differ')).toHaveCount(0);
  }
  await expectAccessible(asha);
  await expectNoSidewaysScroll(asha);
});

async function editContact(page: Page, contact: string) {
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Site contact').fill(contact);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
}
