import { exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createProjectResponseSchema,
  syncResponseSchema,
  type CreatedProject,
  type SyncResponse,
} from '../core/api';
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
