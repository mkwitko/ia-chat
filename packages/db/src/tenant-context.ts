import type { Db, Tx } from './index.ts';

/** Postgres setting that carries the current tenant; read by app_current_tenant() in SQL. */
export const TENANT_SETTING = 'app.tenant_id';

/** Prefix of the error raised by app_current_tenant() (migration 20261124120000_tenant_context). */
export const TENANT_CONTEXT_MISSING = 'tenant context missing';

export const INVALID_TENANT_ID = 'withTenant: tenantId must be a UUID';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/**
 * JOR-01 (H-125): `withTenant` in a read-only transaction, for the assistant's read tools. The
 * tenant is set first; going read-only is allowed at any point of a transaction, so any write
 * after it fails in Postgres.
 */
export function withTenantReadOnly<T>(
  db: Db,
  tenantId: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return db.withTenant(tenantId, async (tx) => {
    await tx.$executeRaw`set transaction read only`;
    return fn(tx);
  });
}

/** The same database for a reader: every `withTenant` it runs is read-only. */
export function readOnly(db: Db): Db {
  return {
    client: db.client,
    withTenant: (tenantId, fn) => withTenantReadOnly(db, tenantId, fn),
  };
}
