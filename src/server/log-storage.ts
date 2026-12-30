import { formVersionSchema, type FormVersion } from '../core/form';
import { operationSchema, type Operation } from '../core/operation';
import type { LogEntry, LogStorage } from '../core/server-log';

/** Reads and writes one project's operation log and forms in SQLite. */
export function createLogStorage(sql: SqlStorage): LogStorage {
  return {
    findOperation(opId: string): Operation | null {
      const [row] = sql.exec<{ body: string }>('SELECT body FROM operations WHERE op_id = ?', opId);
      return row ? readOperation(row.body) : null;
    },

    addOperation(operation: Operation, receivedAt: string): void {
      sql.exec(
        'INSERT INTO operations (op_id, body, received_at) VALUES (?, ?, ?)',
        operation.opId,
        JSON.stringify(operation),
        receivedAt,
      );
    },

    /** Positions only ever grow and nothing is deleted, so the last one is also the count. */
    lastPosition(): number {
      const row = sql
        .exec<{ last: number | null }>('SELECT MAX(position) AS last FROM operations')
        .one();
      return row.last ?? 0;
    },

    *operationsAfter(position: number): Generator<LogEntry> {
      // Rows are read one at a time, so stopping early also stops the reading.
      const rows = sql.exec<{ position: number; body: string }>(
        'SELECT position, body FROM operations WHERE position > ? ORDER BY position',
        position,
      );
      for (const row of rows) {
        yield { position: row.position, operation: readOperation(row.body) };
      }
    },

    formsAfter(version: number): FormVersion[] {
      return sql
        .exec<{ body: string }>(
          'SELECT body FROM forms WHERE version > ? ORDER BY version',
          version,
        )
        .toArray()
        .map((row) => formVersionSchema.parse(JSON.parse(row.body)));
    },

    addForm(form: FormVersion): void {
      sql.exec(
        'INSERT INTO forms (version, body) VALUES (?, ?)',
        form.version,
        JSON.stringify(form),
      );
    },
  };
}

function readOperation(body: string): Operation {
  return operationSchema.parse(JSON.parse(body));
}
