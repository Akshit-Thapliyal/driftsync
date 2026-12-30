import {
  planReply,
  chooseParents,
  sequenceOf,
  type DeviceStore,
  type RefusedOperation,
} from '../core/device-store';
import type { FormVersion } from '../core/form';
import type { Operation } from '../core/operation';

export type MemoryStore = DeviceStore & {
  /** An exact copy, ID included, like restoring a backup on a second computer. */
  copy(newDeviceId: () => string): MemoryStore;
};

/** Behaves like the browser's storage, but lives in memory so tests are fast and repeatable. */
export function createMemoryStore(newDeviceId: () => string): MemoryStore {
  return openMemoryStore(newDeviceId, {
    operations: new Map<string, Operation>(),
    waiting: new Set<string>(),
    refused: [] as RefusedOperation[],
    forms: new Map<number, FormVersion>(),
    identity: { deviceId: newDeviceId(), nextSequence: 1 },
    position: 0,
  });
}

type Contents = {
  operations: Map<string, Operation>;
  waiting: Set<string>;
  refused: RefusedOperation[];
  forms: Map<number, FormVersion>;
  identity: { deviceId: string; nextSequence: number };
  position: number;
};

function openMemoryStore(newDeviceId: () => string, contents: Contents): MemoryStore {
  const { operations, waiting, refused, forms } = contents;
  let { identity, position } = contents;

  return {
    copy: (nextId) =>
      openMemoryStore(
        nextId,
        structuredClone({ operations, waiting, refused, forms, identity, position }),
      ),

    async saveEdits(edits) {
      const { deviceId, nextSequence } = identity;
      const saved = edits.map((edit, index) => ({
        ...edit,
        parents: chooseParents(edit.parents, refused),
        opId: `${deviceId}:${nextSequence + index}`,
      }));
      // IndexedDB refuses to overwrite an edit, so this must too.
      if (saved.some(({ opId }) => operations.has(opId))) throw new Error('ID already in use.');

      for (const operation of saved) {
        operations.set(operation.opId, operation);
        waiting.add(operation.opId);
      }
      identity = { deviceId, nextSequence: nextSequence + edits.length };
      return saved;
    },

    async readWaiting(limit) {
      return [...waiting]
        .flatMap((opId) => operations.get(opId) ?? [])
        .sort((first, second) => sequenceOf(first) - sequenceOf(second))
        .slice(0, limit);
    },

    async readPlace() {
      return { afterPosition: position, knownFormVersion: Math.max(0, ...forms.keys()) };
    },

    async applyReply(reply) {
      const plan = planReply(reply, {
        deviceId: identity.deviceId,
        waiting: [...waiting].flatMap((opId) => operations.get(opId) ?? []),
        find: (opId) => operations.get(opId),
      });
      for (const { operation } of plan.refused) {
        operations.delete(operation.opId);
        waiting.delete(operation.opId);
      }
      refused.push(...plan.refused);
      for (const operation of plan.corrected) operations.set(operation.opId, operation);
      for (const operation of plan.synced) {
        operations.set(operation.opId, operation);
        waiting.delete(operation.opId);
      }
      for (const form of reply.forms) forms.set(form.version, form);
      if (plan.needsNewDeviceId) identity = { ...identity, deviceId: newDeviceId() };
      position = Math.max(position, reply.nextPosition);
    },

    async dismissRefused(opId) {
      for (const refusal of refused) {
        if (refusal.operation.opId === opId) refusal.dismissed = true;
      }
    },

    async readAll() {
      return {
        forms: [...forms.values()].sort((first, second) => first.version - second.version),
        operations: [...operations.values()],
        waiting: new Set(waiting),
        refused: refused.filter(({ dismissed }) => !dismissed),
      };
    },
  };
}
