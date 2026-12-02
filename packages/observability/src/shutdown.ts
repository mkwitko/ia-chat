const SIGNALS = ['SIGTERM', 'SIGINT'] as const;
const SHUTTING_DOWN = 'shutting down';
const SHUTDOWN_FAILED = 'shutdown failed';
const EXIT_OK = 0;
const EXIT_FAILURE = 1;
// Below the containers' stop_grace_period (30 s): exit on our own terms before Docker's SIGKILL.
const DEADLINE_MS = 25_000;

interface ShutdownLog {
  info: (fields: object, message: string) => void;
  error: (fields: object, message: string) => void;
}

/**
 * Graceful stop on SIGTERM/SIGINT (deploy, restart): runs `stop` (drain, close the queue and the
 * database), then exits 0. A failure or a hang past the deadline exits 1, so a stuck connection
 * never holds the stop until SIGKILL.
 */
export function onShutdown(log: ShutdownLog, stop: () => Promise<unknown>): void {
  for (const signal of SIGNALS) {
    process.once(signal, () => {
      log.info({ signal }, SHUTTING_DOWN);
      setTimeout(() => process.exit(EXIT_FAILURE), DEADLINE_MS).unref();
      stop().then(
        () => process.exit(EXIT_OK),
        (error: unknown) => {
          log.error({ err: error }, SHUTDOWN_FAILED);
          process.exit(EXIT_FAILURE);
        },
      );
    });
  }
}
