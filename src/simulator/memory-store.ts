import {
  planReply,
  replaceRefusedParents,
  sequenceOf,
  type DeviceStore,
  type RefusedOperation,
} from '../core/device-store';
import type { FormVersion } from '../core/form';
import type { Operation } from '../core/operation';

/** Behaves like the browser's storage, but lives in memory so tests are fast and repeatable. */
export function createMemoryStore(newDeviceId: () => string): DeviceStore {
  const operations = new Map<string, Operation>();
  const waiting = new Set<string>();
  const refused: RefusedOperation[] = [];
  const forms = new Map<number, FormVersion>();
  let identity = { deviceId: newDeviceId(), nextSequence: 1 };
  let position = 0;

  return {
    async saveEdits(edits) {
      const { deviceId, nextSequence } = identity;
      const saved = edits.map((edit, index) => ({
        ...edit,
        parents: replaceRefusedParents(edit.parents, refused),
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
      if (plan.needsNewDeviceId) identity = { deviceId: newDeviceId(), nextSequence: 1 };
      position = Math.max(position, reply.nextPosition);
    },

    async dismissRefused(opId) {
      const index = refused.findIndex(({ operation }) => operation.opId === opId);
      if (index >= 0) refused.splice(index, 1);
    },

    async readAll() {
      return {
        forms: [...forms.values()].sort((first, second) => first.version - second.version),
        operations: [...operations.values()],
        waiting: new Set(waiting),
        refused: [...refused],
      };
    },
  };
}
