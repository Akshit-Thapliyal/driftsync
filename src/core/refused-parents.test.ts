import { describe, expect, it } from 'vitest';
import { formV1, newEdit } from '../simulator/fixtures';
import { createMemoryLog } from '../simulator/memory-log';
import { createMemoryStore } from '../simulator/memory-store';
import { createDevice } from './device';
import { buildRecords } from './records';
import { receiveSync } from './server-log';

/** A device talking to the real server logic, with room for a limited number of edits. */
function connect(log = createMemoryLog(), id = 'device-aaaa', room = 10_000) {
  let copies = 0;
  const store = createMemoryStore(() => (copies++ === 0 ? id : `${id}-${copies}`));
  const device = createDevice({
    store,
    now: () => new Date(0),
    send: async (request) => receiveSync(log, request, '', room),
  });
  return { store, device, log };
}

function newLog() {
  const log = createMemoryLog();
  log.addForm(formV1);
  return log;
}

type Store = ReturnType<typeof createMemoryStore>;

async function saveOne(store: Store, changes: Parameters<typeof newEdit>[0]) {
  const [saved] = await store.saveEdits([newEdit(changes)]);
  if (!saved) throw new Error('Nothing was saved.');
  return saved;
}

async function readField(store: Store, fieldId: string) {
  const { operations, forms } = await store.readAll();
  const answer = buildRecords(operations, forms)[0]?.answers.find(
    (one) => one.field.id === fieldId,
  );
  return { status: answer?.status, values: answer?.current.map((edit) => edit.value) };
}

describe('an edit made on top of a refused edit', () => {
  it('replaces what the refused edit replaced, so there is no false conflict', async () => {
    const { store, device } = connect(newLog());
    const date = { fieldId: 'inspected-on' };
    const first = await saveOne(store, { ...date, value: '2026-12-01' });
    await device.sync();
    const bad = await saveOne(store, { ...date, value: '20265-01-12', parents: [first.opId] });
    await store.saveEdits([newEdit({ ...date, value: '2026-12-05', parents: [bad.opId] })]);
    await device.sync();

    expect(await readField(store, 'inspected-on')).toEqual({
      status: 'answered',
      values: ['2026-12-05'],
    });
    expect((await store.readAll()).refused.map((one) => one.reason)).toEqual(['wrong_answer_type']);
  });

  it('never replaces a stranger that has the same ID', async () => {
    const log = newLog();
    const original = connect(log);
    const copy = connect(log); // A copied browser profile starts with the same device ID.
    await original.store.saveEdits([newEdit({ value: 'A saw a crack' })]);
    await original.device.sync();

    const draft = await saveOne(copy.store, { value: 'Draft' });
    await copy.store.saveEdits([newEdit({ value: 'All fine', parents: [draft.opId] })]);
    await copy.device.sync();
    await original.device.sync();

    const result = await readField(original.store, 'site');
    expect(result.status).toBe('conflict');
    expect(result.values?.sort()).toEqual(['A saw a crack', 'All fine']);
  });

  it('is put right even when it is saved after the refusal arrived', async () => {
    const { store, device } = connect(newLog());
    const date = { fieldId: 'inspected-on' };
    const first = await saveOne(store, { ...date, value: '2026-12-01' });
    const bad = await saveOne(store, { ...date, value: 'not a date', parents: [first.opId] });
    // The form was opened now, while the bad answer was still on screen.
    await device.sync();
    const late = await saveOne(store, { ...date, value: '2026-12-05', parents: [bad.opId] });
    expect(late.parents).toEqual([first.opId]);
  });
});

describe('large amounts of work', () => {
  it('sends a long queue and receives a long log in one sync', async () => {
    const log = newLog();
    const busy = connect(log, 'device-busy');
    await busy.store.saveEdits(Array.from({ length: 1100 }, () => newEdit()));
    await busy.device.sync();
    expect(log.lastPosition()).toBe(1100);

    const newcomer = connect(log, 'device-late');
    await newcomer.device.sync();
    expect((await newcomer.store.readAll()).operations).toHaveLength(1100);
  });

  it('keeps answers on the device, with a reason, when the project is full', async () => {
    const { store, device, log } = connect(newLog(), 'device-aaaa', 2);
    await store.saveEdits([newEdit(), newEdit(), newEdit()]);
    await device.sync();
    expect(log.lastPosition()).toBe(2);
    expect((await store.readAll()).refused.map((one) => one.reason)).toEqual(['project_full']);
  });
});
