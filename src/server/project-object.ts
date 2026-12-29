import { DurableObject } from 'cloudflare:workers';
import type {
  ProjectSummary,
  PublishFormRequest,
  Role,
  SyncRequest,
  SyncResponse,
} from '../core/api';
import { firstFormFields } from '../core/form';
import { publishForm, receiveSync, type PublishResult } from '../core/server-log';
import type { CounterObject } from './counter-object';
import { createLogStorage } from './log-storage';

const maxOperations = 20_000;

export type Env = {
  PROJECTS: DurableObjectNamespace<ProjectObject>;
  COUNTERS: DurableObjectNamespace<CounterObject>;
  ASSETS: Fetcher;
  COMMIT: string;
};

type ProjectRow = { name: string; head_office_token_hash: string; field_token_hash: string };

/** One instance per project. It handles one call at a time, which gives the log a clear order. */
export class ProjectObject extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  private log = createLogStorage(this.sql);

  create(name: string, headOfficeTokenHash: string, fieldTokenHash: string): void {
    const now = new Date().toISOString();
    this.ctx.storage.transactionSync(() => {
      this.sql.exec(`
        CREATE TABLE project (
          name TEXT NOT NULL,
          head_office_token_hash TEXT NOT NULL,
          field_token_hash TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE forms (version INTEGER PRIMARY KEY, body TEXT NOT NULL);
        CREATE TABLE operations (
          position INTEGER PRIMARY KEY,
          op_id TEXT NOT NULL UNIQUE,
          body TEXT NOT NULL,
          received_at TEXT NOT NULL
        );
      `);
      this.sql.exec(
        'INSERT INTO project VALUES (?, ?, ?, ?)',
        name,
        headOfficeTokenHash,
        fieldTokenHash,
        now,
      );
      this.log.addForm({ version: 1, fields: firstFormFields, changes: [], publishedAt: now });
    });
  }

  /** Returns null for a wrong token and for a project that does not exist. */
  summary(tokenHash: string): ProjectSummary | null {
    const access = this.checkAccess(tokenHash);
    if (!access) return null;
    const formVersion = this.log.formsAfter(0).at(-1)?.version ?? 1;
    return { name: access.name, role: access.role, formVersion };
  }

  /**
   * Cloudflare holds the reply until the writes are safely stored,
   * so "accepted" never reaches a device too early.
   */
  sync(tokenHash: string, request: SyncRequest): SyncResponse | null {
    if (!this.checkAccess(tokenHash)) return null;
    return this.ctx.storage.transactionSync(() =>
      receiveSync(this.log, request, new Date().toISOString(), maxOperations),
    );
  }

  publish(
    tokenHash: string,
    request: PublishFormRequest,
  ): PublishResult | 'no-access' | 'not-allowed' {
    const access = this.checkAccess(tokenHash);
    if (!access) return 'no-access';
    if (access.role !== 'head-office') return 'not-allowed';
    return this.ctx.storage.transactionSync(() =>
      publishForm(this.log, request, new Date().toISOString()),
    );
  }

  ping(): boolean {
    return this.sql.exec<{ ok: number }>('SELECT 1 AS ok').one().ok === 1;
  }

  private checkAccess(tokenHash: string): { name: string; role: Role } | null {
    // Asking for a random project ID must not create tables, so look before reading.
    const [table] = this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'project'");
    if (!table) return null;

    const project = this.sql.exec<ProjectRow>('SELECT * FROM project').one();
    if (tokenHash === project.head_office_token_hash)
      return { name: project.name, role: 'head-office' };
    if (tokenHash === project.field_token_hash) return { name: project.name, role: 'field' };
    return null;
  }
}
