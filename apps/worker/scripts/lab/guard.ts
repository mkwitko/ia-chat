// H-85: the lab writes tenants, conversations and appointments, so it only ever touches a
// database whose name says it is a lab one, and it never holds a credential of a real adapter.

export const LAB_DB_ENV = 'LAB_DATABASE_URL';
const LAB_SUFFIX = '_eval';
const PRODUCTION = 'production';

/** Credentials of adapters the lab fakes; removed so a wiring mistake fails instead of sending. */
const REAL_ADAPTER_KEYS = [
  'META_ACCESS_TOKEN',
  'META_TOKEN_KEY',
  'META_APP_SECRET',
  'WAHA_URL',
  'WAHA_API_KEY',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_TOKEN_KEY',
  'ASAAS_API_KEY',
  'ASAAS_API_KEY_PROD',
  'PUSH_VAPID_PRIVATE_KEY',
  'RESEND_API_KEY',
  'DATABASE_URL',
  'MIGRATION_DATABASE_URL',
] as const;

export class LabGuardError extends Error {}

/** The lab database URL; refuses anything whose database name does not end in "_eval". */
export function labDatabaseUrl(env: Record<string, string | undefined>): string {
  if (env.NODE_ENV === PRODUCTION) throw new LabGuardError('the lab never runs in production');
  const raw = env[LAB_DB_ENV];
  if (!raw) throw new LabGuardError(`${LAB_DB_ENV} is not set (see scripts/lab-db.sh)`);
  const name = decodeURIComponent(new URL(raw).pathname.slice(1));
  if (!name.endsWith(LAB_SUFFIX))
    throw new LabGuardError(
      `refusing database "${name}": a lab database name ends in ${LAB_SUFFIX}`,
    );
  return raw;
}

/** Drops real adapter credentials from the environment the run sees (fail closed). */
export function scrubRealAdapters(env: Record<string, string | undefined>): void {
  for (const key of REAL_ADAPTER_KEYS) Reflect.deleteProperty(env, key);
}
