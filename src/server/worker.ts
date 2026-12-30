import {
  createProjectRequestSchema,
  publishFormRequestSchema,
  syncRequestSchema,
  type CreatedProject,
} from '../core/api';
import { json, readJson, RequestProblem } from './http';
import { networkOf } from './network-of';
import type { Env } from './project-object';
import { hashToken, newProjectId, newToken } from './tokens';

export { CounterObject } from './counter-object';
export { ProjectObject } from './project-object';

const minute = 60_000;
const creationLimits = {
  perAddress: { count: 20, periodMs: 10 * minute },
  everyone: { count: 500, periodMs: 24 * 60 * minute },
};

export default {
  async fetch(request, env): Promise<Response> {
    const requestId = crypto.randomUUID();
    const startedAt = Date.now();
    const { route, answer } = findRoute(request);

    let response: Response;
    let errorCode: string | undefined;
    try {
      response = await answer(request, env);
    } catch (error) {
      const problem = toProblem(error, requestId);
      errorCode = problem.code;
      response = json(
        { error: { code: problem.code, message: problem.message, requestId } },
        problem.status,
      );
    }

    // The route pattern is logged, not the real path. Tokens and answers are never logged.
    console.log(
      JSON.stringify({
        requestId,
        route,
        status: response.status,
        durationMs: Date.now() - startedAt,
        errorCode,
      }),
    );
    return response;
  },
} satisfies ExportedHandler<Env>;

type Handler = (request: Request, env: Env) => Promise<Response>;

function findRoute(request: Request): { route: string; answer: Handler } {
  const { pathname } = new URL(request.url);
  const { method } = request;

  if (pathname === '/api/health' && method === 'GET') {
    return { route: 'GET /api/health', answer: checkHealth };
  }
  if (pathname === '/api/projects' && method === 'POST') {
    return { route: 'POST /api/projects', answer: createProject };
  }

  const match = /^\/api\/projects\/([a-z0-9]{16})(\/sync|\/forms)?$/.exec(pathname);
  const projectId = match?.[1];
  if (projectId && match[2] === '/forms' && method === 'POST') {
    return {
      route: 'POST /api/projects/:id/forms',
      answer: (req, env) => publishForm(req, env, projectId),
    };
  }
  if (projectId && match[2] === '/sync' && method === 'POST') {
    return {
      route: 'POST /api/projects/:id/sync',
      answer: (req, env) => syncProject(req, env, projectId),
    };
  }
  if (projectId && !match[2] && method === 'GET') {
    return {
      route: 'GET /api/projects/:id',
      answer: (req, env) => describeProject(req, env, projectId),
    };
  }

  // Links such as /p/abc/review are screens in the app. A missing file must stay an error,
  // because a browser could store the page for later as if it were the script it asked for.
  const isFile = /\.[^/]*$/.test(pathname);
  if (method === 'GET' && !pathname.startsWith('/api/') && !isFile) {
    return { route: 'GET app', answer: openApp };
  }

  return {
    route: 'unknown',
    answer: () => Promise.reject(new RequestProblem(404, 'not_found', 'There is nothing here.')),
  };
}

function openApp(request: Request, env: Env): Promise<Response> {
  return env.ASSETS.fetch(new URL('/', request.url));
}

async function checkHealth(_request: Request, env: Env): Promise<Response> {
  try {
    await env.PROJECTS.getByName('health-check').ping();
    return json({ status: 'ok', commit: env.COMMIT });
  } catch {
    throw new RequestProblem(503, 'storage_unavailable', 'Storage is not responding.');
  }
}

async function createProject(request: Request, env: Env): Promise<Response> {
  const { name, demo } = await readJson(request, createProjectRequestSchema);
  await limitCreation(request, env);

  const created: CreatedProject = {
    projectId: newProjectId(),
    headOfficeToken: newToken(),
    fieldToken: newToken(),
  };
  await env.PROJECTS.getByName(created.projectId).create(
    name,
    await hashToken(created.headOfficeToken),
    await hashToken(created.fieldToken),
    demo,
  );
  return json(created, 201);
}

/** Protects the free daily quota. Cloudflare sets this header itself, so callers cannot fake it. */
async function limitCreation(request: Request, env: Env): Promise<void> {
  const address = request.headers.get('CF-Connecting-IP');
  if (!address || address === '127.0.0.1' || address === '::1') return; // running locally

  const { perAddress, everyone } = creationLimits;
  const own = env.COUNTERS.getByName(`address:${networkOf(address)}`);
  if (!(await own.take(perAddress.count, perAddress.periodMs))) {
    throw new RequestProblem(
      429,
      'too_many_projects',
      'Too many projects were created just now. Please try again in 10 minutes.',
    );
  }
  if (!(await env.COUNTERS.getByName('everyone').take(everyone.count, everyone.periodMs))) {
    throw new RequestProblem(
      429,
      'daily_limit',
      'DriftSync has reached its limit of new projects for today. Please try again tomorrow.',
    );
  }
}

async function describeProject(request: Request, env: Env, projectId: string): Promise<Response> {
  const tokenHash = await readTokenHash(request);
  const summary = await env.PROJECTS.getByName(projectId).summary(tokenHash);
  if (!summary) throw noAccess();
  return json(summary);
}

async function syncProject(request: Request, env: Env, projectId: string): Promise<Response> {
  const tokenHash = await readTokenHash(request);
  const body = await readJson(request, syncRequestSchema);
  const response = await env.PROJECTS.getByName(projectId).sync(tokenHash, body);
  if (!response) throw noAccess();
  return json(response);
}

async function publishForm(request: Request, env: Env, projectId: string): Promise<Response> {
  const tokenHash = await readTokenHash(request);
  const body = await readJson(request, publishFormRequestSchema);
  const result = await env.PROJECTS.getByName(projectId).publish(tokenHash, body);
  if (result === 'no-access') throw noAccess();
  if (result === 'not-allowed') {
    throw new RequestProblem(403, 'not_allowed', 'Only head office can change the form.');
  }
  if ('problem' in result) {
    const status = result.problem === 'form_out_of_date' ? 409 : 400;
    throw new RequestProblem(status, result.problem, result.message);
  }
  return json({ form: result.form }, 201);
}

async function readTokenHash(request: Request): Promise<string> {
  const match = /^Bearer ([a-z0-9]{32})$/.exec(request.headers.get('Authorization') ?? '');
  if (!match?.[1]) throw noAccess();
  return hashToken(match[1]);
}

/** One message for "no such project" and "wrong link", so nobody can probe for projects. */
function noAccess(): RequestProblem {
  return new RequestProblem(401, 'no_access', 'This link is wrong, or the project has expired.');
}

function toProblem(error: unknown, requestId: string): RequestProblem {
  if (error instanceof RequestProblem) return error;
  console.error(JSON.stringify({ requestId, unexpected: String(error) }));
  return new RequestProblem(
    500,
    'unexpected',
    'Something went wrong on our side. Please try again.',
  );
}
