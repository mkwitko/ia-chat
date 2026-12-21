import * as z from 'zod';

// H-214: the `message_template_status_update` webhook field (Meta docs read 21/12/2026). It names
// only the WABA (entry.id), so it is routed apart from the message batches.

export const TEMPLATE_STATUS_FIELD = 'message_template_status_update';

const valueSchema = z.object({
  event: z.string(),
  message_template_name: z.string(),
  message_template_language: z.string().optional(),
  reason: z.string().nullish(),
});
const bodySchema = z.object({
  entry: z.array(
    z.object({
      id: z.string(),
      changes: z.array(z.object({ field: z.string(), value: z.unknown() })),
    }),
  ),
});

export interface TemplateStatusChange {
  wabaId: string;
  name: string;
  /** Meta's event: APPROVED, REJECTED, PAUSED... */
  event: string;
  reason: string | undefined;
}

/** Status changes in a signed webhook body; anything unreadable or of another field is skipped. */
export function parseTemplateStatusChanges(rawBody: Buffer): TemplateStatusChange[] {
  const body = bodySchema.safeParse(JSON.parse(rawBody.toString('utf8')));
  if (!body.success) return [];
  return body.data.entry.flatMap((entry) =>
    entry.changes
      .filter((change) => change.field === TEMPLATE_STATUS_FIELD)
      .flatMap((change) => {
        const value = valueSchema.safeParse(change.value);
        if (!value.success) return [];
        const { event, message_template_name: name, reason } = value.data;
        return [{ wabaId: entry.id, name, event, reason: reason ?? undefined }];
      }),
  );
}
