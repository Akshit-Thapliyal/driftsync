import { DurableObject } from 'cloudflare:workers';
import type {
  ProjectSummary,
  PublishFormRequest,
  Role,
  SyncRequest,
  SyncResponse,
} from '../core/api';
import { expiresAt, shouldNoteUse, type ProjectLife } from '../core/expiry';
import { firstFormFields } from '../core/form';
import { publishForm, receiveSync, type PublishResult } from '../core/server-log';
import type { CounterObject } from './counter-object';
import { createLogStorage } from './log-storage';

const maxOperations = { demo: 5_000, other: 20_000 };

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

  create(name: string, headOfficeTokenHash: string, fieldTokenHash: string, demo = false): void {
    const startedAt = Date.now();
    const now = new Date(startedAt).toISOString();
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
    this.keepLife({ demo, createdAt: startedAt, lastUsedAt: startedAt });
  }

  /** Returns null for a wrong token and for a project that does not exist. */
  summary(tokenHash: string): ProjectSummary | null {
    const access = this.checkAccess(tokenHash);
    if (!access) return null;
    const formVersion = this.log.formsAfter(0).at(-1)?.version ?? 1;
    const { name, role, life } = access;
    return { name, role, formVersion, expiresAt: new Date(expiresAt(life)).toISOString() };
  }

  /**
   * Cloudflare holds the reply until the writes are safely stored,
   * so "accepted" never reaches a device too early.
   */
  sync(tokenHash: string, request: SyncRequest): SyncResponse | null {
    const access = this.checkAccess(tokenHash);
    if (!access) return null;
    const limit = access.life.demo ? maxOperations.demo : maxOperations.other;
    return this.ctx.storage.transactionSync(() =>
      receiveSync(this.log, request, new Date().toISOString(), limit),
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

  /** Cloudflare calls this at the time set in `keepLife`. */
  override async alarm(): Promise<void> {
    const life = this.ctx.storage.kv.get<ProjectLife>('life');
    if (life && expiresAt(life) > Date.now()) return this.ctx.storage.setAlarm(expiresAt(life));
    await this.ctx.storage.deleteAll();
  }

  private keepLife(life: ProjectLife): ProjectLife {
    this.ctx.storage.kv.put('life', life);
    void this.ctx.storage.setAlarm(expiresAt(life));
    return life;
  }

  /** Projects made before expiry existed have nothing stored, so their time starts now. */
  private noteUse(): ProjectLife {
    const now = Date.now();
    const life = this.ctx.storage.kv.get<ProjectLife>('life');
    if (!life) return this.keepLife({ demo: false, createdAt: now, lastUsedAt: now });
    return shouldNoteUse(life, now) ? this.keepLife({ ...life, lastUsedAt: now }) : life;
  }

  private checkAccess(tokenHash: string): { name: string; role: Role; life: ProjectLife } | null {
    // Asking for a random project ID must not create tables, so look before reading.
    const [table] = this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'project'");
    if (!table) return null;

    const project = this.sql.exec<ProjectRow>('SELECT * FROM project').one();
    const role = findRole(tokenHash, project);
    return role && { name: project.name, role, life: this.noteUse() };
  }
}

function findRole(tokenHash: string, project: ProjectRow): Role | null {
  if (tokenHash === project.head_office_token_hash) return 'head-office';
  if (tokenHash === project.field_token_hash) return 'field';
  return null;
}
