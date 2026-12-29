import type { SyncResponse } from './api';
import type { FormVersion } from './form';
import type { Operation } from './operation';

/** An operation before the device has given it an ID. */
export type NewOperation = Omit<Operation, 'opId'>;

/** An answer the server would not take. It stays on the device so the person can fix it. */
export type RefusedOperation = { operation: Operation; reason: string };

export type SyncPlace = { afterPosition: number; knownFormVersion: number };

export type DeviceContents = {
  forms: FormVersion[];
  operations: Operation[];
  /** IDs of operations the server has not confirmed yet. */
  waiting: Set<string>;
  refused: RefusedOperation[];
};

/**
 * Where a device keeps its data. The app uses IndexedDB and the simulator uses memory.
 * Each method must happen completely or not at all, even if the app is closed halfway.
 */
export type DeviceStore = {
  /** Gives each operation the next ID on this device, saves it and marks it as waiting. */
  saveEdits(edits: NewOperation[]): Promise<Operation[]>;
  /** Oldest first. */
  readWaiting(limit: number): Promise<Operation[]>;
  readPlace(): Promise<SyncPlace>;
  applyReply(reply: SyncResponse): Promise<void>;
  /** The person has dealt with this refused answer and no longer needs it. */
  dismissRefused(opId: string): Promise<void>;
  readAll(): Promise<DeviceContents>;
};

/** What a store must change when a reply arrives. Shared, so every store behaves the same. */
export type ReplyPlan = {
  synced: Operation[];
  refused: RefusedOperation[];
  /** Another copy of this device used the same IDs, for example a cloned browser profile. */
  needsNewDeviceId: boolean;
};

/** `findLocal` returns what this device already holds under an operation ID. */
export function planReply(
  reply: SyncResponse,
  deviceId: string | undefined,
  findLocal: (opId: string) => Operation | undefined,
): ReplyPlan {
  const synced = new Map<string, Operation>();
  const refused = new Map<string, RefusedOperation>();
  let copyFound = false;

  for (const { opId, outcome, reason = 'unknown' } of reply.results) {
    const operation = findLocal(opId);
    if (!operation) continue;
    if (outcome === 'rejected') refused.set(opId, { operation, reason });
    else synced.set(opId, operation);
  }

  for (const operation of reply.operations) {
    const local = findLocal(operation.opId);
    if (local && !refused.has(operation.opId) && !sameEdit(local, operation)) {
      refused.set(operation.opId, { operation: local, reason: 'id_already_used' });
    }
    // An edit with our ID that we never made. Our next edits would reuse its numbers.
    if (!local && deviceIdOf(operation) === deviceId) copyFound = true;
    synced.set(operation.opId, operation);
  }

  return {
    synced: [...synced.values()],
    refused: [...refused.values()],
    needsNewDeviceId:
      copyFound || [...refused.values()].some(({ reason }) => reason === 'id_already_used'),
  };
}

function sameEdit(first: Operation, second: Operation): boolean {
  return (
    first.recordId === second.recordId &&
    first.fieldId === second.fieldId &&
    first.value === second.value &&
    first.savedAt === second.savedAt
  );
}

function deviceIdOf(operation: Operation): string | undefined {
  return operation.opId.split(':')[0];
}

export function sequenceOf(operation: Operation): number {
  return Number(operation.opId.split(':')[1]);
}
