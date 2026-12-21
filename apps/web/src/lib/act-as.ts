// H-209 (revised 21/12/2026): the operator inside a client's panel, as a debugging view. The choice
// lives in this tab only (sessionStorage): closing the tab or pressing "Sair do painel do cliente"
// ends it. The API checks the operator account on every call; this is only which client to ask for.

const KEY = 'ca-act-as';
export const ACT_AS_HEADER = 'x-act-as-tenant';
/** The event stream (EventSource) cannot send headers, so it carries the tenant in the query. */
export const ACT_AS_QUERY = 'actAs';

export interface ActAs {
  tenantId: string;
  name: string;
}

export function readActAs(): ActAs | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    return isActAs(value) ? value : null;
  } catch {
    return null;
  }
}

function isActAs(value: unknown): value is ActAs {
  if (!(value instanceof Object)) return false;
  const { tenantId, name } = value as Record<string, unknown>;
  // eslint-disable-next-line no-restricted-syntax -- typeof needs its literal to narrow
  return typeof tenantId === 'string' && typeof name === 'string';
}

/** A link the browser opens itself (`<img>`, `<audio>`, a new tab), with the tenant when acting. */
export function withActAs(url: string): string {
  const actAs = readActAs();
  if (!actAs) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}${ACT_AS_QUERY}=${encodeURIComponent(actAs.tenantId)}`;
}

/** Opens the client's panel in this tab (a full load, so no query of the operator's survives). */
export function enterActAs(value: ActAs, landing: string): void {
  sessionStorage.setItem(KEY, JSON.stringify(value));
  window.location.assign(landing);
}

export function leaveActAs(back: string): void {
  sessionStorage.removeItem(KEY);
  window.location.assign(back);
}
