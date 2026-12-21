import { ACT_AS_HEADER, readActAs } from './act-as';

/** JSON call to our API (same origin; the session cookie goes along). Throws ApiError when not ok. */
export class ApiError extends Error {
  readonly status: number;
  /** The `error` code of the response body, when the API sent one (e.g. `slot_taken`). */
  readonly code: string | undefined;
  /** Why a send failed (e.g. `outside_window`), when the API sent a `reason`. */
  readonly reason: string | undefined;
  constructor(status: number, code?: string, reason?: string) {
    super(`api ${String(status)}`);
    this.status = status;
    this.code = code;
    this.reason = reason;
  }
}

const GET = 'GET';
const JSON_HEADERS = { 'content-type': 'application/json' };

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  const actAs = readActAs();
  if (actAs) headers[ACT_AS_HEADER] = actAs.tenantId;
  const request: RequestInit = { method: init.method ?? GET, credentials: 'same-origin', headers };
  if (init.body !== undefined) {
    Object.assign(headers, JSON_HEADERS);
    request.body = JSON.stringify(init.body);
  }
  const response = await fetch(path, request);
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    throw new ApiError(response.status, textField(body, 'error'), textField(body, 'reason'));
  }
  return (await response.json()) as T;
}

function textField(body: unknown, name: string): string | undefined {
  const value =
    body instanceof Object && name in body ? (body as Record<string, unknown>)[name] : undefined;
  // eslint-disable-next-line no-restricted-syntax -- typeof needs its literal to narrow
  return typeof value === 'string' ? value : undefined;
}
