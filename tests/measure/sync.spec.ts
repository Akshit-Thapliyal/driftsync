import { expect, test } from '@playwright/test';
import { createProject } from '../e2e/helpers';

const edits = 1000;

/** Puts edits straight into the device's storage, as if they were written over days offline. */
test(`sends ${edits} waiting edits`, async ({ page }) => {
  await createProject(page, 'Measurement');
  const base = new URL(page.url()).pathname.replace('/share', '');
  await expect(page.getByText('Everything is synced')).toBeVisible();

  await page.evaluate(
    async ({ name, count }) => {
      const open = indexedDB.open(name);
      const db = await new Promise<IDBDatabase>((resolve) => {
        open.onsuccess = () => resolve(open.result);
      });
      const tx = db.transaction('operations', 'readwrite');
      for (let index = 1; index <= count; index++) {
        const opId = `device-measure:${index}`;
        const operation = {
          opId,
          recordId: `inspection-${Math.ceil(index / 10)}`,
          fieldId: 'site',
          value: `Building ${index}`,
          formVersion: 1,
          parents: [],
          author: 'Asha',
          savedAt: new Date().toISOString(),
        };
        tx.objectStore('operations').add({ opId, state: 'waiting', operation });
      }
      await new Promise((resolve) => (tx.oncomplete = resolve));
      db.close();
    },
    { name: `driftsync-${base.replace('/p/', '')}`, count: edits },
  );

  const sent: number[] = [];
  page.on('requestfinished', (request) => {
    if (request.url().endsWith('/sync')) sent.push(Date.now());
  });
  const startedAt = Date.now();
  await page.goto(base);
  await expect(page.getByText('Everything is synced')).toBeVisible({ timeout: 60_000 });
  const seconds = (Date.now() - startedAt) / 1000;
  console.log(
    `${edits} edits synced in ${seconds.toFixed(1)} s, with opening the page, ${sent.length} requests`,
  );
  expect(sent.length).toBeGreaterThanOrEqual(edits / 100);
  expect(seconds).toBeLessThan(10);
});
