import {
  ReadingKind,
  cleanReading,
  readingKindsFor,
  type RawReading,
  type Reading,
} from '@app/core';
import { readFeatures, type Db, type Prisma, type Tx } from '@app/db';

// H-53: an image the patient sent, read by the vision model through our gateway, for the
// enabled kinds only. The result is a suggestion stored for the professional; nothing is acted
// on, and neither the image nor what was read reaches the conversation model, logs or reports.

export type ReadImage = (input: {
  tenantId: string;
  kinds: readonly ReadingKind[];
  image: { bytes: Uint8Array; mime: string };
}) => Promise<RawReading>;

export interface ReadDeps {
  db: Db;
  readImage?: ReadImage | undefined;
  /** Ids and error names only (RN-38). */
  log: (fields: object, message: string) => void;
}

export interface ImageTarget {
  tenantId: string;
  messageId: string;
  conversationId: string;
  bytes: Uint8Array;
  mime: string;
}

const READ_FAILED = 'image reading failed';
const IMAGE_PREFIX = 'image/';

/** The kind read (for the message's media info), or undefined: off, unreadable, or "other". */
export async function readPatientImage(
  deps: ReadDeps,
  target: ImageTarget,
): Promise<ReadingKind | undefined> {
  if (!deps.readImage || !target.mime.startsWith(IMAGE_PREFIX)) return undefined;
  const { tenantId } = target;
  const states = await deps.db.withTenant(tenantId, (tx) => readFeatures(tx, tenantId));
  const kinds = readingKindsFor(states.filter((s) => s.enabled).map((s) => s.feature));
  if (kinds.length === 0) return undefined;
  try {
    const image = { bytes: target.bytes, mime: target.mime };
    const reading = cleanReading(await deps.readImage({ tenantId, kinds, image }), kinds);
    if (!reading) return undefined;
    await deps.db.withTenant(tenantId, (tx) => save(tx, { target, reading }));
    return reading.kind;
  } catch (error) {
    // A reading is a convenience: the image is stored and the turn goes on without it.
    const name = error instanceof Error ? error.name : typeof error;
    deps.log({ tenantId, messageId: target.messageId, error: name }, READ_FAILED);
    return undefined;
  }
}

/** Stores the reading for the professional. */
async function save(tx: Tx, { target, reading }: { target: ImageTarget; reading: Reading }) {
  const { contactId } = await tx.conversation.findUniqueOrThrow({
    where: { id: target.conversationId },
    select: { contactId: true },
  });
  const { kind, ...data } = reading;
  await tx.imageReading.upsert({
    where: { tenantId_messageId: { tenantId: target.tenantId, messageId: target.messageId } },
    create: {
      tenantId: target.tenantId,
      messageId: target.messageId,
      contactId,
      kind,
      data: data satisfies Prisma.InputJsonValue,
    },
    update: {},
  });
}
