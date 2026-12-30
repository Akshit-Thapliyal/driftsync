import type { SyncRequest, SyncResponse } from './api';
import type { DeviceStore, SeenEdit } from './device-store';
import type { Answer, Operation } from './operation';
import { maxOperationsPerSync, maxParents } from './operation';

/** Kept below the server's limit of 256 KB, to leave room for the rest of the request. */
const maxBatchBytes = 200 * 1024;

export type SendSync = (request: SyncRequest) => Promise<SyncResponse>;

/** Everything a device needs from the outside. The simulator passes in fakes. */
export type DeviceTools = {
  store: DeviceStore;
  send: SendSync;
  now: () => Date;
};

export type AnswerChange = {
  fieldId: string;
  value: Answer;
  /** The edits that were on screen when the person opened this field. */
  parents: SeenEdit[];
};

export type Device = ReturnType<typeof createDevice>;

export function createDevice({ store, send, now }: DeviceTools) {
  /** Saves on this device only. Works with no network. */
  function save(details: {
    recordId: string;
    formVersion: number;
    author: string;
    changes: AnswerChange[];
  }): Promise<Operation[]> {
    const { recordId, formVersion, author, changes } = details;
    const savedAt = now().toISOString();
    return store.saveEdits(
      changes.map((change) => ({
        ...change,
        // Anything beyond the limit simply stays undecided, and can be settled next.
        parents: change.parents.slice(0, maxParents),
        recordId,
        formVersion,
        author,
        savedAt,
      })),
    );
  }

  /**
   * Sends what is waiting and fetches what is new, until both sides match.
   * It is safe to stop anywhere: anything not confirmed is simply sent again,
   * and the server recognises operations it already has.
   */
  async function sync(): Promise<void> {
    let finished = false;
    while (!finished) {
      const batch = fitInOneRequest(await store.readWaiting(maxOperationsPerSync));
      const place = await store.readPlace();
      const reply = await send({ operations: batch, ...place });
      await store.applyReply(reply);

      const answered = new Set(reply.results.map((result) => result.opId));
      if (batch.some((operation) => !answered.has(operation.opId))) {
        throw new Error('The server did not answer for every operation.');
      }
      finished = !reply.hasMore && (await store.readWaiting(1)).length === 0;
    }
  }

  return { save, sync, dismissRefused: store.dismissRefused, readAll: store.readAll };
}

/** Long answers can make 100 operations too big, so stop at a size limit as well. */
export function fitInOneRequest(operations: Operation[]): Operation[] {
  const encoder = new TextEncoder();
  let bytes = 0;
  const end = operations.findIndex((operation) => {
    bytes += encoder.encode(JSON.stringify(operation)).length + 1;
    return bytes > maxBatchBytes;
  });
  return end === -1 ? operations : operations.slice(0, end);
}
