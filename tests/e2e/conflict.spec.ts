import { expect, test, type Page } from '@playwright/test';
import type { Operation } from '../../src/core/operation';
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

test('a decision does not replace an answer that arrived while it was being typed', async ({
  page: office,
  browser,
}) => {
  const links = await createProject(office);
  const inspectors: Page[] = [];
  for (const name of ['Asha', 'Ravi', 'Dev']) {
    const inspector = await (await browser.newContext()).newPage();
    await openLink(inspector, links.field, name);
    inspectors.push(inspector);
  }
  const [asha, ravi, dev] = inspectors as [Page, Page, Page];

  await asha.getByRole('link', { name: 'New', exact: true }).click();
  await asha.getByLabel('Site (needed)').fill('Lakeview School');
  await asha.getByLabel('Site contact').fill('M. Rao');
  await saveAndSend(asha, 'Save inspection');
  // All three open the same answer before any of them changes it.
  for (const inspector of inspectors) {
    await inspector.reload();
    await inspector.getByRole('link', { name: 'Inspections', exact: true }).first().click();
    await inspector.getByRole('link', { name: /Lakeview School/ }).click();
    await inspector.getByRole('link', { name: 'Edit' }).click();
  }
  for (const [inspector, contact] of [
    [asha, 'Meera Rao'],
    [ravi, 'Mira Rao'],
  ] as const) {
    await inspector.getByLabel('Site contact').fill(contact);
    await saveAndSend(inspector, 'Save changes');
  }

  await office.reload();
  await office.getByRole('link', { name: /^Review/ }).click();
  await office.getByRole('button', { name: 'Enter a different answer' }).click();
  await office.getByRole('textbox', { name: 'Site contact' }).fill('Meera R. Rao');

  await dev.getByLabel('Site contact').fill('Call Dev first');
  await saveAndSend(dev, 'Save changes');
  // Stands in for the next background check.
  await office.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(office.getByText(/Call Dev first/).first()).toBeVisible();
  await office.getByRole('button', { name: 'Use this answer' }).click();

  // The conflict comes back, with the answer head office had not seen.
  await expect(office.getByRole('button', { name: /^Call Dev first Dev/ })).toBeVisible();
  await expect(office.getByRole('button', { name: /^Meera R. Rao Head office/ })).toBeVisible();
  await expect(office.getByRole('button', { name: /^Mira Rao/ })).toHaveCount(0);
  await office.getByRole('button', { name: /^Call Dev first Dev/ }).click();
  await expect(office.getByRole('heading', { name: 'Nothing to review' })).toBeVisible();
});

test('an open form remembers only what the person had seen', async ({ page: office, browser }) => {
  const links = await createProject(office);
  const asha = await (await browser.newContext()).newPage();
  await openLink(asha, links.field, 'Asha');
  await asha.getByRole('link', { name: 'New', exact: true }).click();
  await asha.getByLabel('Site (needed)').fill('Lakeview School');
  await asha.getByLabel('Site contact').fill('M. Rao');
  const [, seen] = await saveAndSend(asha, 'Save inspection');
  await asha.getByRole('link', { name: 'Edit' }).click();

  // While her form is open, the contact changes and the question gets a new name.
  await office.getByRole('link', { name: 'Inspections' }).click();
  await office.reload();
  await office.getByRole('link', { name: /Lakeview School/ }).click();
  await office.getByRole('link', { name: 'Edit' }).click();
  await office.getByLabel('Site contact').fill('Mira Rao');
  await saveAndSend(office, 'Save changes');
  await office.getByRole('link', { name: 'Form', exact: true }).click();
  await office.getByRole('button', { name: 'Rename Site contact' }).click();
  await office.getByLabel('New name').fill('Who to call');
  await office.getByRole('button', { name: 'Rename', exact: true }).click();
  await office.getByRole('button', { name: 'Publish version 2' }).click();
  await expect(office.getByText('Version 2 is published.')).toBeVisible();

  const received = asha.waitForResponse(async (response) =>
    response.url().endsWith('/sync') ? (await response.text()).includes('Who to call') : false,
  );
  await asha.evaluate(() => window.dispatchEvent(new Event('online')));
  await received;

  await asha.getByLabel('Site contact').fill('Meera Rao');
  const [sent] = await saveAndSend(asha, 'Save changes');
  expect(sent).toMatchObject({ value: 'Meera Rao', formVersion: 1, parents: [seen?.opId] });
  await expect(asha.getByRole('article').getByText('Answers differ')).toBeVisible();
});

/** Waits for the server to accept the save itself, rather than for words on the screen. */
async function saveAndSend(page: Page, button: string): Promise<Operation[]> {
  const sent = page.waitForResponse(
    (response) =>
      response.url().endsWith('/sync') &&
      (response.request().postData() ?? '').includes('"savedAt"'),
  );
  await page.getByRole('button', { name: button }).click();
  const response = await sent;
  expect(response.status()).toBe(200);
  return response.request().postDataJSON().operations;
}

async function editContact(page: Page, contact: string) {
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Site contact').fill(contact);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
}
