import { describe, expect, it } from 'vitest';
import { emptyReply, formV1, newEdit, operation } from '../simulator/fixtures';
import { createMemoryStore } from '../simulator/memory-store';
import type { SyncRequest, SyncResponse } from './api';
import { createDevice, fitInOneRequest } from './device';
import type { Operation } from './operation';

const now = () => new Date('2026-12-01T09:00:00.000Z');

/** The smallest server that behaves correctly: one list, no duplicates. */
function createServer() {
  const log: Operation[] = [];
  const requests: SyncRequest[] = [];
  function receive(request: SyncRequest): SyncResponse {
    requests.push(request);
    const results = (request.operations as Operation[]).map((sent) => {
      const known = log.some((saved) => saved.opId === sent.opId);
      if (!known) log.push(sent);
      return { opId: sent.opId, outcome: known ? ('duplicate' as const) : ('accepted' as const) };
    });
    return {
      ...emptyReply,
      results,
      forms: request.knownFormVersion < 1 ? [formV1] : [],
      operations: log.slice(request.afterPosition),
      nextPosition: log.length,
    };
  }
  return { log, requests, receive };
}

const edit = (value: string) => ({
  recordId: 'record-aaaa',
  formVersion: 1,
  author: 'Asha',
  changes: [{ fieldId: 'site', value, parents: [] }],
});

describe('syncing a device', () => {
  it('sends waiting edits and receives other people’s', async () => {
    const server = createServer();
    server.log.push(operation('other-aaaa:1'));
    const store = createMemoryStore(() => 'device-aaaa');
    const device = createDevice({ store, now, send: async (request) => server.receive(request) });

    await device.save(edit('Old Post Office'));
    await device.sync();

    const { operations, waiting } = await device.readAll();
    expect(operations).toHaveLength(2);
    expect(waiting.size).toBe(0);
  });

  it('recovers when the server saved the edits but the reply was lost', async () => {
    const server = createServer();
    let loseReply = true;
    const device = createDevice({
      store: createMemoryStore(() => 'device-aaaa'),
      now,
      send: async (request) => {
        const reply = server.receive(request);
        if (loseReply) throw new Error('connection dropped');
        return reply;
      },
    });

    await device.save(edit('Harbour Mill'));
    await expect(device.sync()).rejects.toThrow('connection dropped');
    expect((await device.readAll()).waiting.size).toBe(1);

    loseReply = false;
    await device.sync();
    expect(server.log).toHaveLength(1);
    expect((await device.readAll()).waiting.size).toBe(0);
  });

  it('sends a long queue in several batches', async () => {
    const server = createServer();
    const store = createMemoryStore(() => 'device-aaaa');
    const device = createDevice({ store, now, send: async (request) => server.receive(request) });
    await store.saveEdits(Array.from({ length: 250 }, () => newEdit()));
    await device.sync();
    expect(server.requests.map((request) => request.operations.length)).toEqual([100, 100, 50]);
    expect(server.log).toHaveLength(250);
  });

  it('splits long answers into requests the server accepts', async () => {
    const server = createServer();
    const store = createMemoryStore(() => 'device-aaaa');
    const device = createDevice({ store, now, send: async (sent) => server.receive(sent) });
    await store.saveEdits(Array.from({ length: 100 }, () => newEdit({ value: '界'.repeat(2000) })));
    await device.sync();

    const sizes = server.requests.map((sent) => new TextEncoder().encode(JSON.stringify(sent)));
    expect(Math.max(...sizes.map(({ length }) => length))).toBeLessThan(256 * 1024);
    expect(server.log).toHaveLength(100);
  });

  it('names no more parents than the server accepts', async () => {
    const store = createMemoryStore(() => 'device-aaaa');
    const device = createDevice({ store, now, send: () => Promise.reject(new Error('Offline')) });
    const parents = Array.from({ length: 1500 }, (_, i) => ({ opId: `other:${i}`, savedAt: '' }));
    const [saved] = await device.save({
      ...edit('Mill'),
      changes: [{ fieldId: 'site', value: 'Mill', parents }],
    });
    expect(saved?.parents).toHaveLength(1000);
  });

  it('stops instead of looping when the server ignores an edit', async () => {
    const store = createMemoryStore(() => 'device-aaaa');
    const device = createDevice({ store, now, send: async () => emptyReply });
    await device.save(edit('Harbour Mill'));
    await expect(device.sync()).rejects.toThrow('did not answer');
    expect((await device.readAll()).waiting.size).toBe(1);
  });
});

it('limits a batch by size as well as count', () => {
  const long = Array.from({ length: 100 }, (_, index) =>
    operation(`device-aaaa:${index + 1}`, { value: '界'.repeat(2000) }),
  );
  const batch = fitInOneRequest(long);
  expect(batch.length).toBeGreaterThan(0);
  expect(new TextEncoder().encode(JSON.stringify(batch)).length).toBeLessThan(256 * 1024);
});
