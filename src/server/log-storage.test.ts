import { env } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import { it } from 'vitest';
import { checkLogStorage } from '../simulator/log-storage-tests';
import { createLogStorage } from './log-storage';

it('stores the log in SQLite as the simulator expects', async () => {
  const project = env.PROJECTS.getByName('storage-test');
  await project.create('Storage test', 'hash-one', 'hash-two');
  await runInDurableObject(project, (_instance, state) => {
    state.storage.sql.exec('DELETE FROM forms');
    checkLogStorage(createLogStorage(state.storage.sql));
  });
});
