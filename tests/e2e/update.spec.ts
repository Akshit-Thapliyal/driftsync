import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';

/** Stands in front of the app, so the test can release a "new version" of the offline script. */
async function startReleases(app: string) {
  let release = 1;
  const server = createServer((request, response) => {
    void (async () => {
      const reply = await fetch(new URL(request.url ?? '/', app));
      const body = Buffer.from(await reply.arrayBuffer());
      const isOfflineScript = request.url === '/sw.js';
      const type = reply.headers.get('content-type') ?? 'text/plain';
      response.writeHead(reply.status, { 'content-type': type, 'cache-control': 'no-store' });
      response.end(isOfflineScript ? `${body.toString()}\n// release ${release}` : body);
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    address: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    releaseNewVersion: () => void (release += 1),
    stop: () => void server.close(),
  };
}

test('updating one tab does not throw away what is being written in another', async ({
  context,
  baseURL,
}) => {
  const releases = await startReleases(baseURL ?? '');
  const [first, second] = [await context.newPage(), await context.newPage()];
  await first.goto(releases.address);
  await first.evaluate(() => navigator.serviceWorker.ready);
  await first.reload(); // From here the offline script is in charge of the page.
  await second.goto(releases.address);
  await second.getByLabel('Project name').fill('Half-written');

  releases.releaseNewVersion();
  for (const page of [first, second]) {
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    await expect(page.getByText('A new version of DriftSync is ready.')).toBeVisible();
  }

  const reloaded = first.waitForEvent('load');
  await first.getByRole('button', { name: 'Reload' }).click();
  await reloaded;

  await expect(second.getByText('DriftSync was updated in another tab.')).toBeVisible();
  await expect(second.getByLabel('Project name')).toHaveValue('Half-written');
  await second.getByRole('button', { name: 'Reload' }).click();
  await expect(second.getByLabel('Project name')).toHaveValue('');
  releases.stop();
});
