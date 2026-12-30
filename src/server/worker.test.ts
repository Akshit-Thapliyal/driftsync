import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createProjectResponseSchema,
  projectSummarySchema,
  syncResponseSchema,
  type CreatedProject,
  type SyncResponse,
} from '../core/api';
import type { ProjectLife } from '../core/expiry';
import type { Operation } from '../core/operation';

let project: CreatedProject;
let caller = 0;

beforeEach(async () => {
  const response = await create({ name: 'North district' });
  project = createProjectResponseSchema.parse(await response.json());
});

describe('creating a project', () => {
  it('gives two different links and starts with form version 1', async () => {
    expect(project.headOfficeToken).not.toBe(project.fieldToken);
    const head = await call(`/${project.projectId}`, { token: project.headOfficeToken });
    const field = await call(`/${project.projectId}`, { token: project.fieldToken });
    expect(await head.json()).toEqual({
      name: 'North district',
      role: 'head-office',
      formVersion: 1,
      expiresAt: expect.any(String) as string,
    });
    expect(await field.json()).toMatchObject({ role: 'field' });
  });

  it.each([[{ name: '  ' }], [{ name: 'x'.repeat(81) }], [{}], [{ name: 'A', admin: true }]])(
    'refuses %j',
    async (body) => {
      const response = await create(body);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'invalid_request' } });
    },
  );

  it('stops one address after 20 projects without affecting another', async () => {
    const statuses = await Promise.all(
      Array.from({ length: 25 }, async () => (await create({ name: 'Again' }, '9.9.9.9')).status),
    );
    expect(statuses.filter((status) => status === 201)).toHaveLength(20);
    expect(statuses.filter((status) => status === 429)).toHaveLength(5);
    expect((await create({ name: 'Someone else' }, '8.8.8.8')).status).toBe(201);
  });
});

describe('counting who creates projects', () => {
  it('treats one IPv6 connection as one person', async () => {
    const statuses = await Promise.all(
      Array.from(
        { length: 25 },
        async (_, i) => (await create({ name: 'Again' }, `2001:db8:1:2::${i}`)).status,
      ),
    );
    expect(statuses.filter((status) => status === 201)).toHaveLength(20);
    expect((await create({ name: 'Neighbour' }, '2001:db8:1:3::1')).status).toBe(201);
  });
});

describe('limits', () => {
  /** Pretends the log is already this long. Positions only grow, so the last one is the count. */
  async function fillTo(position: number) {
    await sync({ operations: [operation(1)] });
    await runInDurableObject(env.PROJECTS.getByName(project.projectId), (_, { storage }) => {
      storage.sql.exec('UPDATE operations SET position = ?', position);
    });
  }

  const saveTwo = async () => {
    const { results } = await sync({ operations: [operation(2), operation(3)] });
    return results.map(({ outcome, reason }) => reason ?? outcome);
  };

  it('stops a project at 20,000 answers', async () => {
    await fillTo(19_999);
    expect(await saveTwo()).toEqual(['accepted', 'project_full']);
  });

  it('stops a demo at 5,000 answers', async () => {
    const response = await create({ name: 'Demo', demo: true });
    project = createProjectResponseSchema.parse(await response.json());
    await fillTo(4_999);
    expect(await saveTwo()).toEqual(['accepted', 'project_full']);
  });

  it('allows 500 new projects a day for everyone together, then starts again', async () => {
    const pretendUsed = (used: number, endsAt: number) =>
      runInDurableObject(env.COUNTERS.getByName('everyone'), (_, { storage }) =>
        storage.kv.put('count', { used, endsAt }),
      );
    await pretendUsed(499, Date.now() + 60_000);
    expect((await create({ name: 'Last one' }, '7.7.7.1')).status).toBe(201);
    const refused = await create({ name: 'Too many' }, '7.7.7.2');
    expect(refused.status).toBe(429);
    expect(await refused.json()).toMatchObject({ error: { code: 'daily_limit' } });

    await pretendUsed(500, Date.now() - 1);
    expect((await create({ name: 'Next day' }, '7.7.7.3')).status).toBe(201);
  });
});

it('never writes a link or an answer to the logs', async () => {
  const log = vi.spyOn(console, 'log');
  await sync({ operations: [operation(1)] });
  await call(`/${project.projectId}/sync`, { token: project.fieldToken, rawBody: '{' });
  const written = JSON.stringify(log.mock.calls);
  log.mockRestore();

  expect(written).toContain('/sync');
  for (const secret of [project.fieldToken, project.projectId, 'Harbour Mill']) {
    expect(written).not.toContain(secret);
  }
});

describe('expiry', () => {
  const day = 24 * 3_600_000;
  const stub = () => env.PROJECTS.getByName(project.projectId);
  const open = () => call(`/${project.projectId}`, { token: project.fieldToken });

  function pretend(life: Partial<ProjectLife> | null) {
    return runInDurableObject(stub(), (_, { storage }) => {
      const saved = storage.kv.get<ProjectLife>('life');
      if (life && saved) storage.kv.put('life', { ...saved, ...life });
      else storage.kv.delete('life');
    });
  }

  function readLastUse() {
    return runInDurableObject(
      stub(),
      (_, { storage }) => storage.kv.get<ProjectLife>('life')?.lastUsedAt,
    );
  }

  it('deletes all data once nobody has used the project for 30 days', async () => {
    await sync({ operations: [operation(1)] });
    await pretend({ lastUsedAt: Date.now() - 31 * day });
    expect(await runDurableObjectAlarm(stub())).toBe(true);

    expect((await open()).status).toBe(401);
    const left = await runInDurableObject(stub(), (_, { storage }) =>
      storage.sql
        .exec("SELECT name FROM sqlite_master WHERE name NOT LIKE '\\_cf%' ESCAPE '\\'")
        .toArray(),
    );
    expect(left).toEqual([]);
  });

  it('keeps a project that was used after its alarm was set', async () => {
    await sync({ operations: [operation(1)] });
    expect(await runDurableObjectAlarm(stub())).toBe(true);
    expect((await sync({})).operations).toHaveLength(1);
    // The alarm set itself again, so the project will still expire one day.
    expect(await runDurableObjectAlarm(stub())).toBe(true);
  });

  it('deletes a demo after 24 hours even while it is in use', async () => {
    const response = await create({ name: 'Demo', demo: true });
    project = createProjectResponseSchema.parse(await response.json());
    await pretend({ createdAt: Date.now() - day - 1 });
    await runDurableObjectAlarm(stub());
    expect((await open()).status).toBe(401);
  });

  it('gives a project another 30 days whenever somebody uses it', async () => {
    await pretend({ lastUsedAt: Date.now() - 29 * day });
    await open();
    expect(await readLastUse()).toBeGreaterThan(Date.now() - day);
  });

  it('starts counting for a project made before expiry existed', async () => {
    await pretend(null);
    const summary = projectSummarySchema.parse(await (await open()).json());
    expect(Date.parse(summary.expiresAt)).toBeGreaterThan(Date.now() + 29 * day);
    expect(await readLastUse()).toBeGreaterThan(Date.now() - day);
  });
});

describe('access', () => {
  it('gives the same answer for a wrong token, a missing token and an unknown project', async () => {
    const wrong = 'a'.repeat(32);
    const responses = [
      await call(`/${project.projectId}`, { token: wrong }),
      await call(`/${project.projectId}`, {}),
      await call('/zzzzzzzzzzzzzzzz', { token: wrong }),
      await call(`/${project.projectId}/sync`, { token: wrong, body: emptySync }),
    ];
    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: { code: 'no_access' } });
    }
  });
});

describe('sync', () => {
  it('returns a saved operation to another device', async () => {
    const saved = await sync({ operations: [operation(1)] });
    expect(saved.results).toEqual([{ opId: 'device-aaaa:1', outcome: 'accepted' }]);

    const other = await sync({}, project.headOfficeToken);
    expect(other.operations).toEqual([operation(1)]);
    expect(other.forms.map((form) => form.version)).toEqual([1]);
  });

  it('stores the same operation once, however often it arrives', async () => {
    await sync({ operations: [operation(1), operation(1)] });
    const again = await sync({ operations: [operation(1)] });
    expect(again.results[0]?.outcome).toBe('duplicate');
    expect(again.operations).toHaveLength(1);
  });

  it('never overwrites an operation when its ID is reused', async () => {
    await sync({ operations: [operation(1)] });
    const reused = await sync({ operations: [{ ...operation(1), value: 'Changed' }] });
    expect(reused.results[0]).toMatchObject({ outcome: 'rejected', reason: 'id_already_used' });
    expect(reused.operations[0]?.value).toBe('Harbour Mill');
  });

  it('saves the good operations around a bad one', async () => {
    const { results, operations } = await sync({
      operations: [operation(1), { ...operation(2), value: 5 }, { nonsense: true }, operation(4)],
    });
    expect(results.map((result) => result.outcome)).toEqual([
      'accepted',
      'rejected',
      'rejected',
      'accepted',
    ]);
    expect(operations.map((saved) => saved.opId)).toEqual(['device-aaaa:1', 'device-aaaa:4']);
  });

  it('only sends what the device has not seen', async () => {
    const first = await sync({ operations: [operation(1)] });
    const second = await sync({
      operations: [operation(2)],
      afterPosition: first.nextPosition,
      knownFormVersion: 1,
    });
    expect(second.operations.map((saved) => saved.opId)).toEqual(['device-aaaa:2']);
    expect(second.forms).toEqual([]);
  });

  it('splits a long log into pages without gaps', async () => {
    for (let batch = 0; batch < 6; batch++) {
      const operations = Array.from({ length: 100 }, (_, i) => operation(batch * 100 + i + 1));
      await sync({ operations, afterPosition: 100_000 });
    }
    const first = await sync({});
    const second = await sync({ afterPosition: first.nextPosition });
    expect([first.operations.length, first.hasMore]).toEqual([500, true]);
    expect([second.operations.length, second.hasMore]).toEqual([100, false]);
    const ids = [...first.operations, ...second.operations].map((saved) => saved.opId);
    expect(new Set(ids).size).toBe(600);
  });

  it('refuses oversized and broken requests', async () => {
    const path = `/${project.projectId}/sync`;
    const token = project.fieldToken;
    const tooMany = await call(path, {
      token,
      body: { ...emptySync, operations: Array(101).fill(0) },
    });
    const tooLarge = await call(path, { token, rawBody: 'x'.repeat(300_000) });
    const broken = await call(path, { token, rawBody: '{' });
    expect([tooMany.status, tooLarge.status, broken.status]).toEqual([400, 413, 400]);
  });
});

describe('publishing a form', () => {
  const path = () => `/${project.projectId}/forms`;
  const rename = { kind: 'rename', fieldId: 'site', label: 'Building' };

  it('adds a version that reaches devices, and accepts edits from both versions', async () => {
    const body = { baseVersion: 1, changes: [rename, { kind: 'remove', fieldId: 'notes' }] };
    const response = await call(path(), { token: project.headOfficeToken, body });
    expect(response.status).toBe(201);

    const old = { ...operation(1), fieldId: 'notes' };
    const { forms, results } = await sync({
      operations: [
        old,
        { ...operation(2), formVersion: 2 },
        { ...old, opId: 'device-aaaa:3', formVersion: 2 },
      ],
      knownFormVersion: 1,
    });
    expect(forms).toMatchObject([{ version: 2, changes: body.changes }]);
    expect(forms[0]?.fields[0]?.label).toBe('Building');
    expect(results.map(({ outcome }) => outcome)).toEqual(['accepted', 'accepted', 'rejected']);
  });

  it('refuses a field link', async () => {
    const body = { baseVersion: 1, changes: [rename] };
    const response = await call(path(), { token: project.fieldToken, body });
    expect(response.status).toBe(403);
    expect((await sync({})).forms).toHaveLength(1);
  });

  it('lets only one of two simultaneous publishers win', async () => {
    const body = { baseVersion: 1, changes: [rename] };
    const token = project.headOfficeToken;
    const both = await Promise.all([call(path(), { token, body }), call(path(), { token, body })]);
    expect(both.map(({ status }) => status).sort()).toEqual([201, 409]);
  });

  it('explains a change that cannot work', async () => {
    const body = { baseVersion: 1, changes: [{ kind: 'remove', fieldId: 'gone' }] };
    const response = await call(path(), { token: project.headOfficeToken, body });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'invalid_change' } });
  });
});

it('reports health and rejects unknown routes', async () => {
  const health = await exports.default.fetch('https://test/api/health');
  expect(await health.json()).toEqual({ status: 'ok', commit: 'local' });
  expect((await exports.default.fetch('https://test/api/nothing')).status).toBe(404);
});

const emptySync = { operations: [], afterPosition: 0, knownFormVersion: 0 };

function operation(sequence: number): Operation {
  return {
    opId: `device-aaaa:${sequence}`,
    recordId: 'record-aaaa',
    fieldId: 'site',
    value: 'Harbour Mill',
    formVersion: 1,
    parents: [],
    author: 'Asha',
    savedAt: '2026-12-01T09:00:00.000Z',
  };
}

/** Each call uses a new address, so the creation limit does not affect other tests. */
function create(body: unknown, address = `10.0.0.${++caller}`): Promise<Response> {
  return exports.default.fetch('https://test/api/projects', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': address },
    body: JSON.stringify(body),
  });
}

function call(
  path: string,
  options: { token?: string; body?: unknown; rawBody?: string },
): Promise<Response> {
  const body = options.rawBody ?? (options.body ? JSON.stringify(options.body) : undefined);
  return exports.default.fetch(`https://test/api/projects${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: options.token ? { Authorization: `Bearer ${options.token}` } : {},
    body,
  });
}

async function sync(changes: object, token = project.fieldToken): Promise<SyncResponse> {
  const response = await call(`/${project.projectId}/sync`, {
    token,
    body: { ...emptySync, ...changes },
  });
  expect(response.status).toBe(200);
  return syncResponseSchema.parse(await response.json());
}
