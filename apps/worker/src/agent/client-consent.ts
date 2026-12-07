import { prefilter, PrefilterKind, type PrefilterMessage } from '@app/agent';
import {
  ConsentActor,
  ConsentCategory,
  ConsentSource,
  recordConsent,
  ConsentKind,
  type Db,
} from '@app/db';

// M-01: the client's own words are the only way consent changes from the conversation.

interface ClientConsent {
  tenantId: string;
  contactId: string;
  kind: ConsentKind;
}

export function recordClientConsent(db: Db, { tenantId, contactId, kind }: ClientConsent) {
  return db.withTenant(tenantId, (tx) =>
    recordConsent(tx, {
      tenantId,
      contactId,
      kind,
      category: ConsentCategory.all,
      source: ConsentSource.patient_message,
      actor: { type: ConsentActor.contact },
      now: new Date(),
    }),
  );
}

export function isOptedOut(db: Db, tenantId: string, contactId: string): Promise<boolean> {
  return db.withTenant(tenantId, async (tx) => {
    const contact = await tx.contact.findUnique({
      where: { tenantId_id: { tenantId, id: contactId } },
      select: { optOutAt: true },
    });
    return contact?.optOutAt != null;
  });
}

/**
 * Records the consent the client's own words ask for: an opt-out whatever else the message says
 * (urgency, restricted tenant), an opt-in only after an opt-out. Returns what it recorded.
 */
export async function recordConsentWords(
  db: Db,
  {
    tenantId,
    contactId,
    messages,
  }: { tenantId: string; contactId: string; messages: readonly PrefilterMessage[] },
): Promise<ConsentKind | null> {
  // No urgency terms: the word lists for consent run on their own, urgency does not mask them.
  const { kind } = prefilter(messages, []);
  if (kind === PrefilterKind.optOut) {
    await recordClientConsent(db, { tenantId, contactId, kind: ConsentKind.opt_out });
    return ConsentKind.opt_out;
  }
  if (kind !== PrefilterKind.optIn || !(await isOptedOut(db, tenantId, contactId))) return null;
  await recordClientConsent(db, { tenantId, contactId, kind: ConsentKind.opt_in });
  return ConsentKind.opt_in;
}
