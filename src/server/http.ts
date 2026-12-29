import type { z } from 'zod';

const maxBodyBytes = 256 * 1024;

/** A problem worth explaining to the person using the app. */
export class RequestProblem extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function readJson<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.infer<Schema>> {
  const text = await readLimitedText(request);

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new RequestProblem(400, 'invalid_json', 'The request was not valid JSON.');
  }

  const parsed = schema.safeParse(body);
  if (parsed.success) return parsed.data;

  const [issue] = parsed.error.issues;
  const where = issue?.path.join('.') || 'request';
  throw new RequestProblem(400, 'invalid_request', `Check "${where}": ${issue?.message}`);
}

/** Counts bytes while reading, because a sender can lie about Content-Length. */
async function readLimitedText(request: Request): Promise<string> {
  if (!request.body) return '';

  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for await (const chunk of request.body) {
    size += chunk.byteLength;
    if (size > maxBodyBytes) {
      throw new RequestProblem(413, 'too_large', 'That is too much data for one request.');
    }
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

export function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
