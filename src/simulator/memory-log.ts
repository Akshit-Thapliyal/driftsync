import type { FormVersion } from '../core/form';
import type { Operation } from '../core/operation';
import type { LogStorage } from '../core/server-log';

/** The server's log in memory. It must behave like the SQLite one. */
export function createMemoryLog(): LogStorage {
  const operations: Operation[] = [];
  const forms: FormVersion[] = [];
  const byId = new Map<string, Operation>();

  return {
    findOperation: (opId) => byId.get(opId) ?? null,
    addOperation(operation) {
      operations.push(operation);
      byId.set(operation.opId, operation);
    },
    lastPosition: () => operations.length,
    operationsAfter: (position, limit) =>
      operations
        .slice(position, position + limit)
        .map((operation, index) => ({ position: position + index + 1, operation })),
    formsAfter: (version) => forms.filter((form) => form.version > version),
    addForm: (form) => void forms.push(form),
  };
}
