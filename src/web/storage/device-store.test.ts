import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { DeviceStore } from '../../core/device-store';
import { emptyReply, formV1, newEdit, operation } from '../../simulator/fixtures';
import { createMemoryStore } from '../../simulator/memory-store';
import { openBrowserStore } from './browser-store';

let opened = 0;
const deviceIds = () => {
  let next = 0;
  return () => `device-${++next}aaa`;
};

/** Both stores must pass the same tests, or the simulator would be testing something unreal. */
describe.each<[string, () => Promise<DeviceStore>]>([
  ['memory store', async () => createMemoryStore(deviceIds())],
  ['browser store', async () => openBrowserStore(`test-${++opened}`, deviceIds())],
])('%s', (_name, open) => {
  it('numbers saved edits and queues them in order', async () => {
    const store = await open();
    await store.saveEdits(Array.from({ length: 11 }, () => newEdit()));
    await store.saveEdits([newEdit({ value: 'Last' })]);

    const waiting = await store.readWaiting(100);
    expect(waiting.map((saved) => saved.opId)).toEqual(
      Array.from({ length: 12 }, (_, index) => `device-1aaa:${index + 1}`),
    );
    expect(await store.readWaiting(2)).toHaveLength(2);
  });

  it('gives different numbers to edits saved at the same moment', async () => {
    const store = await open();
    await Promise.all(Array.from({ length: 5 }, () => store.saveEdits([newEdit(), newEdit()])));
    const ids = (await store.readWaiting(100)).map((saved) => saved.opId);
    expect(new Set(ids).size).toBe(10);
  });

  it('stops waiting once the server accepts or recognises an edit', async () => {
    const store = await open();
    await store.saveEdits([newEdit(), newEdit(), newEdit()]);
    await store.applyReply({
      ...emptyReply,
      results: [
        { opId: 'device-1aaa:1', outcome: 'accepted' },
        { opId: 'device-1aaa:2', outcome: 'duplicate' },
      ],
    });
    const { waiting, operations } = await store.readAll();
    expect([...waiting]).toEqual(['device-1aaa:3']);
    expect(operations).toHaveLength(3);
  });

  it('keeps a refused edit apart, with the reason', async () => {
    const store = await open();
    const [saved] = await store.saveEdits([newEdit()]);
    await store.applyReply({
      ...emptyReply,
      results: [{ opId: 'device-1aaa:1', outcome: 'rejected', reason: 'project_full' }],
    });
    const contents = await store.readAll();
    expect(contents.refused).toEqual([{ operation: saved, reason: 'project_full' }]);
    expect(contents.operations).toEqual([]);
    expect(contents.waiting.size).toBe(0);

    await store.dismissRefused('device-1aaa:1');
    expect((await store.readAll()).refused).toEqual([]);
  });

  it('stores new forms and operations and remembers its place', async () => {
    const store = await open();
    expect(await store.readPlace()).toEqual({ afterPosition: 0, knownFormVersion: 0 });
    const reply = { ...emptyReply, forms: [formV1], operations: [operation('other-aaaa:1')] };
    await store.applyReply({ ...reply, nextPosition: 7 });
    await store.applyReply({ ...reply, nextPosition: 3 });

    expect(await store.readPlace()).toEqual({ afterPosition: 7, knownFormVersion: 1 });
    const contents = await store.readAll();
    expect(contents.operations).toEqual([operation('other-aaaa:1')]);
    expect(contents.forms).toEqual([formV1]);
  });

  it('keeps both edits when a cloned device used the same ID', async () => {
    const store = await open();
    const [mine] = await store.saveEdits([newEdit({ value: 'Mine' })]);
    const theirs = operation('device-1aaa:1', { value: 'Theirs' });
    await store.applyReply({ ...emptyReply, operations: [theirs] });

    const contents = await store.readAll();
    expect(contents.operations).toEqual([theirs]);
    expect(contents.refused).toEqual([{ operation: mine, reason: 'id_already_used' }]);
    const [next] = await store.saveEdits([newEdit()]);
    expect(next?.opId).toBe('device-2aaa:2');
  });

  it('can still save after a copy of this device used the next ID', async () => {
    const store = await open();
    await store.saveEdits([newEdit()]);
    const theirs = operation('device-1aaa:2', { value: 'Theirs' });
    await store.applyReply({
      ...emptyReply,
      results: [{ opId: 'device-1aaa:1', outcome: 'accepted' }],
      operations: [theirs],
    });

    const [mine] = await store.saveEdits([newEdit({ value: 'Mine' })]);
    expect(mine?.opId).toBe('device-2aaa:2');
    const { operations } = await store.readAll();
    expect(operations).toContainEqual(theirs);
    expect(operations).toContainEqual(mine);
  });

  it('sends edits in the order they were made, even after taking a new device ID', async () => {
    const store = await open();
    await store.saveEdits([newEdit({ value: 'First' }), newEdit({ value: 'Second' })]);
    const theirs = operation('device-1aaa:1', { value: 'Theirs' });
    await store.applyReply({ ...emptyReply, operations: [theirs] });
    await store.saveEdits([newEdit({ value: 'Third', parents: ['device-1aaa:2'] })]);

    const waiting = await store.readWaiting(10);
    expect(waiting.map(({ value }) => value)).toEqual(['Second', 'Third']);
    expect(waiting.map(({ opId }) => opId)).toEqual(['device-1aaa:2', 'device-2aaa:3']);
  });

  it('corrects waiting and later edits that were built on a refused one', async () => {
    const store = await open();
    await store.saveEdits([newEdit({ value: 'Bad', parents: ['other-aaaa:1'] })]);
    await store.saveEdits([newEdit({ value: 'Next', parents: ['device-1aaa:1'] })]);
    await store.applyReply({
      ...emptyReply,
      results: [
        { opId: 'device-1aaa:1', outcome: 'rejected', reason: 'wrong_answer_type' },
        { opId: 'device-1aaa:2', outcome: 'rejected', reason: 'parent_refused' },
      ],
    });
    await store.saveEdits([newEdit({ value: 'Later', parents: ['device-1aaa:1'] })]);

    const waiting = await store.readWaiting(10);
    expect(waiting.map(({ value, parents }) => [value, parents])).toEqual([
      ['Next', ['other-aaaa:1']],
      ['Later', ['other-aaaa:1']],
    ]);
    expect((await store.readAll()).refused).toHaveLength(1);
  });

  it('keeps its device ID when its own edits come back', async () => {
    const store = await open();
    const saved = await store.saveEdits([newEdit()]);
    await store.applyReply({ ...emptyReply, operations: saved });
    expect((await store.saveEdits([newEdit()]))[0]?.opId).toBe('device-1aaa:2');
  });
});

it('gives two tabs on one device different IDs', async () => {
  const [first, second] = await Promise.all([
    openBrowserStore('two-tabs', () => 'device-tabs'),
    openBrowserStore('two-tabs', () => 'device-other'),
  ]);
  await Promise.all([first.saveEdits([newEdit()]), second.saveEdits([newEdit()])]);
  await Promise.all([first.saveEdits([newEdit()]), second.saveEdits([newEdit()])]);
  const { operations } = await first.readAll();
  expect(new Set(operations.map((saved) => saved.opId)).size).toBe(4);
});
