import { createDevice, type AnswerChange, type SendSync } from '../core/device';
import type { SyncRequest, SyncResponse } from '../core/api';
import type { DeviceContents } from '../core/device-store';
import { NoConnection, ServerRefusal } from './server-connection';
import { openBrowserStore } from './storage/browser-store';

/**
 * - checking: talking to the server now
 * - up-to-date: the last sync worked
 * - offline: no answer from the server, trying again later
 * - no-storage: the browser does not let us store anything, so the app cannot work
 * - trouble: the server answered with an error, trying again later
 * - no-access: the link is wrong or the project expired, so trying again is pointless
 */
export type Connection =
  'checking' | 'up-to-date' | 'offline' | 'trouble' | 'no-access' | 'no-storage';

export type SessionState = { contents: DeviceContents | null; connection: Connection };

export type Session = ReturnType<typeof openSession>;

const pollEveryMs = 10_000;
const slowestRetryMs = 60_000;

type SessionOptions = {
  /** Name of the on-device database. Two sessions with different names act as two devices. */
  databaseName: string;
  send: SendSync;
  pollMs?: number;
};

/** Connects one device to the screens: saves edits, syncs in the background, reports changes. */
export function openSession({ databaseName, send, pollMs = pollEveryMs }: SessionOptions) {
  let state: SessionState = { contents: null, connection: 'checking' };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | null = null;
  let runAgain = false;
  let failures = 0;
  /** Set when a reply brings something, so that quiet checks do not recalculate everything. */
  let gotNews = false;
  let closed = false;

  const listeners = new Set<() => void>();
  // Tells other tabs of this browser that the stored data changed.
  const tabs = new BroadcastChannel(databaseName);
  const opening = openBrowserStore(databaseName, () => crypto.randomUUID()).then((store) => ({
    store,
    device: createDevice({ store, send: sendAndNotice, now: () => new Date() }),
  }));

  async function sendAndNotice(request: SyncRequest): Promise<SyncResponse> {
    const reply = await send(request);
    if (reply.results.length + reply.operations.length + reply.forms.length > 0) gotNews = true;
    return reply;
  }

  function update(changes: Partial<SessionState>) {
    if (closed) return;
    state = { ...state, ...changes };
    for (const listener of listeners) listener();
  }

  async function refresh() {
    const { device } = await opening;
    update({ contents: await device.readAll() });
  }

  /** Runs one sync at a time. A request that arrives meanwhile causes one more run. */
  function syncNow(): Promise<void> {
    if (state.connection === 'no-storage') return Promise.resolve();
    if (running) {
      runAgain = true;
      return running;
    }
    clearTimeout(timer);
    running = syncUntilQuiet().finally(() => {
      running = null;
      scheduleNext();
    });
    return running;
  }

  async function syncUntilQuiet() {
    const { device } = await opening;
    do {
      runAgain = false;
      if (state.contents?.waiting.size) update({ connection: 'checking' });
      const connection = await trySync(device.sync);
      failures = connection === 'up-to-date' ? 0 : failures + 1;
      if (gotNews) {
        gotNews = false;
        await refresh();
        tabs.postMessage('changed');
      }
      if (connection !== state.connection) update({ connection });
    } while (runAgain && state.connection === 'up-to-date' && !closed);
  }

  function scheduleNext() {
    if (closed || state.connection === 'no-access') return;
    // Waits longer after each failure, with some randomness so devices do not all retry together.
    const wait = failures === 0 ? pollMs : Math.min(slowestRetryMs, 1000 * 2 ** failures);
    timer = setTimeout(
      () => {
        if (document.visibilityState === 'visible') void syncNow();
      },
      wait * (0.75 + Math.random() / 2),
    );
  }

  function syncWhenBack() {
    if (document.visibilityState !== 'visible') return;
    // A sleeping tab may have missed what other tabs announced.
    void refresh().then(syncNow, () => undefined);
  }

  tabs.onmessage = () => void refresh();
  window.addEventListener('online', syncWhenBack);
  document.addEventListener('visibilitychange', syncWhenBack);
  opening.then(refresh).then(syncNow, () => update({ connection: 'no-storage' }));

  return {
    getState: () => state,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** Finishes once the edit is stored on this device. Sending it happens afterwards. */
    async save(details: {
      recordId: string;
      formVersion: number;
      author: string;
      changes: AnswerChange[];
    }): Promise<void> {
      const { device } = await opening;
      await device.save(details);
      await refresh();
      tabs.postMessage('changed');
      void syncNow();
    },

    async dismissRefused(opId: string): Promise<void> {
      const { device } = await opening;
      await device.dismissRefused(opId);
      await refresh();
      tabs.postMessage('changed');
    },

    syncNow,

    close() {
      closed = true;
      clearTimeout(timer);
      tabs.close();
      window.removeEventListener('online', syncWhenBack);
      document.removeEventListener('visibilitychange', syncWhenBack);
      void opening.then(({ store }) => store.close()).catch(() => undefined);
    },
  };
}

async function trySync(sync: () => Promise<void>): Promise<Connection> {
  try {
    await sync();
    return 'up-to-date';
  } catch (error) {
    if (error instanceof NoConnection) return 'offline';
    if (error instanceof ServerRefusal && error.status === 401) return 'no-access';
    console.error('Sync failed and will be retried.', error);
    return 'trouble';
  }
}
