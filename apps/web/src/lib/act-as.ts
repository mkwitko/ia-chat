// H-209: the operator inside a client's panel. The choice lives in this tab only (sessionStorage):
// closing the tab or pressing "Sair do painel do cliente" ends it. The API checks the grant on
// every call; this is only which client the panel asks for.

const KEY = 'ca-act-as';
export const ACT_AS_HEADER = 'x-act-as-tenant';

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

/** Opens the client's panel in this tab (a full load, so no query of the operator's survives). */
export function enterActAs(value: ActAs, landing: string): void {
  sessionStorage.setItem(KEY, JSON.stringify(value));
  window.location.assign(landing);
}

export function leaveActAs(back: string): void {
  sessionStorage.removeItem(KEY);
  window.location.assign(back);
}
