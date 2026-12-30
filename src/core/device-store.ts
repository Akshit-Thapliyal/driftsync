import type { SyncResponse } from './api';
import type { FormVersion } from './form';
import type { Operation } from './operation';

/**
 * An edit that was on screen. The ID alone is not enough: a copy of this device may have used
 * the same ID for another edit, and then only the time tells the two apart.
 */
export type SeenEdit = Pick<Operation, 'opId' | 'savedAt'>;

/** An operation before the device has given it an ID. */
export type NewOperation = Omit<Operation, 'opId' | 'parents'> & { parents: SeenEdit[] };

/** An answer the server would not take. It stays on the device so the person can fix it. */
export type RefusedOperation = {
  operation: Operation;
  reason: string;
  /** No longer shown, but remembered, because an open form may still build on it. */
  dismissed?: boolean;
};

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
  /** The person has dealt with this refused answer, so stop showing it. */
  dismissRefused(opId: string): Promise<void>;
  readAll(): Promise<DeviceContents>;
};

/** What a store must change when a reply arrives. Shared, so every store behaves the same. */
export type ReplyPlan = {
  synced: Operation[];
  /** Waiting edits that were built on a refused or unknown one, with their parents put right. */
  corrected: Operation[];
  refused: RefusedOperation[];
  /** Another copy of this device used the same IDs, for example a cloned browser profile. */
  needsNewDeviceId: boolean;
};

/** Which of this device's own edits `planReply` needs to look at. */
export function editsToLookUp(reply: SyncResponse, waiting: Operation[]): string[] {
  const unknown = new Set(
    reply.results.filter(({ reason }) => reason === 'parent_unknown').map(({ opId }) => opId),
  );
  const theirParents = waiting.filter(({ opId }) => unknown.has(opId));
  return [
    ...[...reply.results, ...reply.operations].map(({ opId }) => opId),
    ...theirParents.flatMap(({ parents }) => parents),
  ];
}

export function planReply(
  reply: SyncResponse,
  local: {
    deviceId: string | undefined;
    waiting: Operation[];
    /** Returns what this device already holds under an operation ID. */
    find: (opId: string) => Operation | undefined;
  },
): ReplyPlan {
  const waitingIds = new Set(local.waiting.map(({ opId }) => opId));
  const synced = new Map<string, Operation>();
  const refused = new Map<string, RefusedOperation>();
  const withUnknownParent = new Set<string>();
  let copyFound = false;

  for (const { opId, outcome, reason = 'unknown' } of reply.results) {
    const operation = local.find(opId);
    // An edit built on a refused one keeps waiting. It is corrected below.
    if (!operation || reason === 'parent_refused') continue;
    // A late reply to another tab. What it refused has been put right and accepted since.
    if (outcome === 'rejected' && !waitingIds.has(opId)) continue;
    // Leave out the parent nobody has. If this device has them all, that cannot help.
    if (reason === 'parent_unknown' && !operation.parents.every(local.find)) {
      withUnknownParent.add(opId);
      continue;
    }
    if (outcome === 'rejected') refused.set(opId, { operation, reason });
    else synced.set(opId, operation);
  }

  for (const operation of reply.operations) {
    const mine = local.find(operation.opId);
    if (mine && !refused.has(operation.opId) && !sameEdit(mine, operation)) {
      refused.set(operation.opId, { operation: mine, reason: 'id_already_used' });
    }
    // An edit with our ID that we never made. Our next edits would reuse its numbers.
    if (!mine && deviceIdOf(operation) === local.deviceId) copyFound = true;
    synced.set(operation.opId, operation);
  }

  const refusals = [...refused.values()];
  const corrected = local.waiting
    .filter(({ opId, parents }) => {
      const stillWaiting = !refused.has(opId) && !synced.has(opId);
      const needsChange =
        withUnknownParent.has(opId) || parents.some((parent) => refused.has(parent));
      return stillWaiting && needsChange;
    })
    .map((operation) => {
      const parents = replaceRefusedParents(operation.parents, refusals);
      const known = parents.filter(local.find);
      return { ...operation, parents: withUnknownParent.has(operation.opId) ? known : parents };
    });

  return {
    synced: [...synced.values()],
    corrected,
    refused: refusals,
    needsNewDeviceId: copyFound || refusals.some(({ reason }) => reason === 'id_already_used'),
  };
}

/** Turns the edits a person had on screen into the parents of their new edit. */
export function chooseParents(seen: SeenEdit[], refused: RefusedOperation[]): string[] {
  const parents = seen.flatMap(({ opId, savedAt }) => {
    const refusal = refused.find(
      ({ operation }) => operation.opId === opId && operation.savedAt === savedAt,
    );
    return refusal ? replaceRefusedParents(refusal.operation.parents, refused) : [opId];
  });
  return [...new Set(parents)];
}

/**
 * A refused edit never reached anyone else. So an edit made on top of it really replaces
 * whatever the refused edit had replaced.
 */
export function replaceRefusedParents(parents: string[], refused: RefusedOperation[]): string[] {
  const parentsOf = new Map(refused.map(({ operation }) => [operation.opId, operation.parents]));
  const result = new Set<string>();
  const checked = new Set<string>();
  const toCheck = [...parents];

  for (const opId of toCheck) {
    if (checked.has(opId)) continue;
    checked.add(opId);
    const older = parentsOf.get(opId);
    // The loop also visits what is added here, because the older edit may be refused as well.
    if (older) toCheck.push(...older);
    else result.add(opId);
  }
  return [...result];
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
