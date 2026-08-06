import { json, type RequestEvent } from '@sveltejs/kit';

export const AUTH_JSON_BODY_MAX_BYTES = 32 * 1024;
export const DEVICE_JSON_BODY_MAX_BYTES = 16 * 1024;

class RequestBodyTooLargeError extends Error {}

async function readBoundedBody(request: Request, maxBytes: number): Promise<string> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    const parsedLength = Number(contentLength);
    if (!Number.isSafeInteger(parsedLength) || parsedLength < 0 || parsedLength > maxBytes) {
      throw new RequestBodyTooLargeError();
    }
  }

  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      throw new RequestBodyTooLargeError();
    }
    chunks.push(value);
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

export async function parseJsonBody<T>(request: Request, maxBytes: number): Promise<{ body: T } | { error: Response }> {
  try {
    const parsed: unknown = JSON.parse(await readBoundedBody(request, maxBytes));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { error: errorResponse('Invalid JSON body', 400) };
    }
    return { body: parsed as T };
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return { error: errorResponse('Request body is too large', 413) };
    return { error: errorResponse('Invalid JSON body', 400) };
  }
}

export function errorResponse(message: string, status: number, headers?: HeadersInit) {
  return json({ error: message }, { status, headers });
}

export function requireUser(event: RequestEvent): string | Response {
  if (!event.locals.userId) return errorResponse('Authentication required', 401);
  return event.locals.userId;
}
