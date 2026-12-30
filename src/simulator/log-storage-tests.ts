import { expect } from 'vitest';
import type { LogStorage } from '../core/server-log';
import { formV1, operation } from './fixtures';

/** Run against the SQLite log and the memory log, so the simulator tests something real. */
export function checkLogStorage(log: LogStorage): void {
  expect(log.lastPosition()).toBe(0);
  expect(log.findOperation('device-aaaa:1')).toBeNull();
  expect(log.formsAfter(0)).toEqual([]);

  const saved = [1, 2, 3].map((number) =>
    operation(`device-aaaa:${number}`, { value: `v${number}` }),
  );
  for (const one of saved) log.addOperation(one, '2026-12-01T09:00:00.000Z');

  expect(log.lastPosition()).toBe(3);
  expect(log.findOperation('device-aaaa:2')).toEqual(saved[1]);
  expect([...log.operationsAfter(1)]).toEqual([
    { position: 2, operation: saved[1] },
    { position: 3, operation: saved[2] },
  ]);
  for (const first of log.operationsAfter(0)) {
    expect(first.position).toBe(1);
    break; // Stopping early must not get in the way of the next read.
  }
  expect([...log.operationsAfter(3)]).toEqual([]);

  log.addForm(formV1);
  log.addForm({ ...formV1, version: 2 });
  expect(log.formsAfter(1).map((form) => form.version)).toEqual([2]);
}
