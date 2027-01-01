import type { TurnDeps } from '../conversation/turn.ts';
import type { Notifier } from '../notify/index.ts';

const NOTIFY_FAILED = 'push notification failed';

/** Fire and forget: a failing push must never fail the turn. */
export function detachedNotify(
  notifier: Notifier,
  log: { warn: (fields: object, message: string) => void },
): NonNullable<TurnDeps['notify']> {
  return (input) => {
    notifier(input).catch((error: unknown) => {
      log.warn(
        { tenantId: input.tenantId, reason: input.reason, error: String(error) },
        NOTIFY_FAILED,
      );
    });
  };
}
