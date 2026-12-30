import { openDB, type DBSchema } from 'idb';
import {
  chooseParents,
  editsToLookUp,
  planReply,
  sequenceOf,
  type DeviceStore,
  type RefusedOperation,
} from '../../core/device-store';
import type { FormVersion } from '../../core/form';
import type { Operation } from '../../core/operation';

type SavedOperation = { opId: string; state: 'waiting' | 'synced'; operation: Operation };

type Database = DBSchema & {
  operations: { key: string; value: SavedOperation; indexes: { state: string } };
  refused: { key: number; value: RefusedOperation };
  forms: { key: number; value: FormVersion };
  meta: {
    key: string;
    value:
      | { key: 'identity'; deviceId: string; nextSequence: number }
      | { key: 'place'; position: number };
  };
};

/**
 * Keeps one device's data in IndexedDB.
 *
 * Every method uses a single transaction. The browser either keeps all of it or none of it,
 * so an answer can never be saved without also being queued for the server.
 */
export async function openBrowserStore(
  name: string,
  newDeviceId: () => string,
): Promise<DeviceStore & { close: () => void }> {
  const db = await openDB<Database>(name, 1, {
    upgrade(database) {
      const operations = database.createObjectStore('operations', { keyPath: 'opId' });
      operations.createIndex('state', 'state');
      database.createObjectStore('refused', { autoIncrement: true });
      database.createObjectStore('forms', { keyPath: 'version' });
      database.createObjectStore('meta', { keyPath: 'key' });
    },
    // Another tab needs to upgrade or delete this database, so do not stand in its way.
    blocking: (_current, _blocked, event) => (event.target as IDBDatabase).close(),
  });

  return {
    close: () => db.close(),

    async saveEdits(edits) {
      const tx = db.transaction(['operations', 'refused', 'meta'], 'readwrite', {
        durability: 'strict',
      });
      const saved = await tx.objectStore('meta').get('identity');
      const refused = await tx.objectStore('refused').getAll();
      // Read and advanced inside the transaction, so two tabs can never use the same number.
      const identity =
        saved?.key === 'identity'
          ? saved
          : { key: 'identity' as const, deviceId: newDeviceId(), nextSequence: 1 };

      const operations = edits.map((edit, index) => ({
        ...edit,
        parents: chooseParents(edit.parents, refused),
        opId: `${identity.deviceId}:${identity.nextSequence + index}`,
      }));
      const nextSequence = identity.nextSequence + edits.length;
      await Promise.all([
        ...operations.map((operation) =>
          tx.objectStore('operations').add({ opId: operation.opId, state: 'waiting', operation }),
        ),
        tx.objectStore('meta').put({ ...identity, nextSequence }),
        tx.done,
      ]);
      return operations;
    },

    async readWaiting(limit) {
      const rows = await db.getAllFromIndex('operations', 'state', 'waiting');
      return rows
        .map((row) => row.operation)
        .sort((first, second) => sequenceOf(first) - sequenceOf(second))
        .slice(0, limit);
    },

    async readPlace() {
      const tx = db.transaction(['forms', 'meta']);
      const [versions, place] = await Promise.all([
        tx.objectStore('forms').getAllKeys(),
        tx.objectStore('meta').get('place'),
      ]);
      return {
        afterPosition: place?.key === 'place' ? place.position : 0,
        knownFormVersion: versions.at(-1) ?? 0,
      };
    },

    async applyReply(reply) {
      const tx = db.transaction(['operations', 'refused', 'forms', 'meta'], 'readwrite');
      const operations = tx.objectStore('operations');
      const meta = tx.objectStore('meta');

      const identity = await meta.get('identity');
      const deviceId = identity?.key === 'identity' ? identity.deviceId : undefined;
      const rows = await operations.index('state').getAll('waiting');
      const waiting = rows.map((row) => row.operation);
      const local = await readLocal(operations, editsToLookUp(reply, waiting));
      const plan = planReply(reply, {
        deviceId,
        waiting,
        find: (opId) => local.get(opId),
      });
      const place = await meta.get('place');
      const position = place?.key === 'place' ? place.position : 0;

      await Promise.all([
        ...plan.refused.flatMap((refusal) => [
          operations.delete(refusal.operation.opId),
          tx.objectStore('refused').add(refusal),
        ]),
        ...plan.corrected.map((operation) =>
          operations.put({ opId: operation.opId, state: 'waiting', operation }),
        ),
        ...plan.synced.map((operation) =>
          operations.put({ opId: operation.opId, state: 'synced', operation }),
        ),
        ...reply.forms.map((form) => tx.objectStore('forms').put(form)),
        // Keeps counting, because waiting edits are sent in number order and an edit must never
        // arrive before the one it was built on.
        plan.needsNewDeviceId && identity?.key === 'identity'
          ? meta.put({ ...identity, deviceId: newDeviceId() })
          : undefined,
        // Another tab may already be further along, so never move backwards.
        meta.put({ key: 'place', position: Math.max(position, reply.nextPosition) }),
        tx.done,
      ]);
    },

    async dismissRefused(opId) {
      const tx = db.transaction('refused', 'readwrite');
      let cursor = await tx.store.openCursor();
      while (cursor) {
        if (cursor.value.operation.opId === opId) {
          await cursor.update({ ...cursor.value, dismissed: true });
        }
        cursor = await cursor.continue();
      }
      await tx.done;
    },

    async readAll() {
      const tx = db.transaction(['operations', 'refused', 'forms']);
      const [rows, refused, forms] = await Promise.all([
        tx.objectStore('operations').getAll(),
        tx.objectStore('refused').getAll(),
        tx.objectStore('forms').getAll(),
      ]);
      return {
        forms,
        refused: refused.filter(({ dismissed }) => !dismissed),
        operations: rows.map((row) => row.operation),
        waiting: new Set(rows.filter((row) => row.state === 'waiting').map((row) => row.opId)),
      };
    },
  };
}

async function readLocal(
  store: { get(key: string): Promise<SavedOperation | undefined> },
  opIds: string[],
): Promise<Map<string, Operation>> {
  const rows = await Promise.all([...new Set(opIds)].map((opId) => store.get(opId)));
  return new Map(rows.flatMap((row) => (row ? [[row.opId, row.operation] as const] : [])));
}
