import { describe, expect, it } from 'vitest';
import { formV1, newEdit, operation } from '../simulator/fixtures';
import { createMemoryLog } from '../simulator/memory-log';
import { createMemoryStore } from '../simulator/memory-store';
import { createDevice } from './device';
import { buildRecords } from './records';
import { publishForm, receiveSync } from './server-log';

function newLog() {
  const log = createMemoryLog();
  log.addForm(formV1);
  return log;
}

function send(log: ReturnType<typeof createMemoryLog>, ...operations: unknown[]) {
  const request = { operations, afterPosition: 0, knownFormVersion: 0 };
  return receiveSync(log, request, '', 10_000).results.map(({ outcome, reason }) =>
    outcome === 'rejected' ? reason : outcome,
  );
}

describe('an edit that claims to replace something the server has never seen', () => {
  it('is refused, so two edits cannot hide each other', () => {
    const log = newLog();
    const first = operation('device-aaaa:1', { parents: ['device-aaaa:2'] });
    const second = operation('device-aaaa:2', { parents: ['device-aaaa:1'] });
    expect(send(log, first)).toEqual(['parent_unknown']);
    expect(send(log, second)).toEqual(['parent_unknown']);
  });

  it('cannot hide an answer that somebody else has yet to write', () => {
    const log = newLog();
    send(log, operation('device-evil:1', { value: 'All fine', parents: ['device-asha:1'] }));
    send(log, operation('device-asha:1', { value: 'I saw a crack' }));

    const operations = log.operationsAfter(0, 10).map((entry) => entry.operation);
    const site = buildRecords(operations, [formV1])[0]?.answers[0];
    expect(site?.current.map((edit) => edit.value)).toContain('I saw a crack');
  });

  it('is accepted when both arrive in one request, oldest first', () => {
    const child = operation('device-aaaa:2', { parents: ['device-aaaa:1'] });
    expect(send(newLog(), operation('device-aaaa:1'), child)).toEqual(['accepted', 'accepted']);
  });

  it('is put right by an honest device, so the answer still arrives', async () => {
    const log = newLog();
    const store = createMemoryStore(() => 'device-aaaa');
    const device = createDevice({
      store,
      now: () => new Date(0),
      send: async (request) => receiveSync(log, request, '', 10_000),
    });
    const [bad] = await store.saveEdits([newEdit({ fieldId: 'inspected-on', value: 'soon' })]);
    if (!bad) throw new Error('Nothing was saved.');
    // The form is open with the bad answer on screen while it is refused and dismissed.
    await device.sync();
    await device.dismissRefused(bad.opId);
    await store.saveEdits([
      newEdit({ fieldId: 'inspected-on', value: '2026-12-05', parents: [bad.opId] }),
    ]);
    await device.sync();

    expect(log.lastPosition()).toBe(1);
    expect(await store.readAll()).toMatchObject({ refused: [], waiting: new Set() });
  });
});

it('settles a disagreement between far more than 50 edits with one decision', () => {
  const log = newLog();
  const ids = Array.from({ length: 120 }, (_, index) => `device-aaaa:${index + 1}`);
  for (const opId of ids) send(log, operation(opId, { value: `Name ${opId}` }));
  expect(send(log, operation('device-head:1', { value: 'Settled', parents: ids }))).toEqual([
    'accepted',
  ]);
});

it('refuses to give an existing choice another meaning', () => {
  const fireExit = formV1.fields.find(({ id }) => id === 'fire-exit');
  const choices = (fireExit?.choices ?? []).map((choice) =>
    choice.id === 'blocked' ? { ...choice, label: 'Clear' } : choice,
  );
  const change = { kind: 'replace-choices' as const, fieldId: 'fire-exit', choices, retired: {} };
  const result = publishForm(newLog(), { baseVersion: 1, changes: [change] }, '');
  expect(result).toMatchObject({ problem: 'invalid_change' });
});
