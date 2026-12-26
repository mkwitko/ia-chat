/**
 * Longest wait for a WhatsApp provider. Sends run inside a database transaction (the send lock), so
 * a call must always give up before the transaction does (`TENANT_TX_MS` in @app/db): otherwise the
 * message is delivered, the transaction rolls back and the retry sends it again.
 */
export const HttpTimeout = { callMs: 10_000, mediaMs: 30_000 } as const;
