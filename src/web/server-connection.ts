import type { z } from 'zod';
import {
  createProjectResponseSchema,
  errorResponseSchema,
  projectSummarySchema,
  publishFormResponseSchema,
  syncResponseSchema,
  type CreatedProject,
  type ProjectSummary,
  type PublishFormRequest,
  type SyncRequest,
  type SyncResponse,
} from '../core/api';

/** The server answered, but said no. */
export class ServerRefusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** No usable answer came back, so we cannot know whether the request arrived. */
export class NoConnection extends Error {
  constructor() {
    super('Could not reach the server. Check your connection and try again.');
  }
}

export function createProject(name: string, demo = false): Promise<CreatedProject> {
  return send('/api/projects', createProjectResponseSchema, { body: { name, demo } });
}

export function readProject(projectId: string, token: string): Promise<ProjectSummary> {
  return send(`/api/projects/${projectId}`, projectSummarySchema, { token });
}

export function syncWithServer(
  projectId: string,
  token: string,
  request: SyncRequest,
): Promise<SyncResponse> {
  return send(`/api/projects/${projectId}/sync`, syncResponseSchema, { token, body: request });
}

export function publishForm(projectId: string, token: string, request: PublishFormRequest) {
  return send(`/api/projects/${projectId}/forms`, publishFormResponseSchema, {
    token,
    body: request,
  });
}

async function send<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  options: { token?: string; body?: unknown },
): Promise<z.infer<Schema>> {
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(path, {
      method: options.body === undefined ? 'GET' : 'POST',
      headers: options.token ? { Authorization: `Bearer ${options.token}` } : {},
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(15_000),
    });
    body = await response.json();
  } catch {
    throw new NoConnection();
  }

  if (!response.ok) {
    const refusal = errorResponseSchema.safeParse(body);
    if (!refusal.success) throw new NoConnection();
    const { code, message } = refusal.data.error;
    throw new ServerRefusal(response.status, code, message);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new NoConnection();
  return parsed.data;
}

export function explain(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
