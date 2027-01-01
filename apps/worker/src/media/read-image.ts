import {
  ReadingKind,
  cleanReading,
  fileSeen,
  readingKindsFor,
  type FileSeen,
  type RawReading,
  type Reading,
} from '@app/core';
import { readFeatures, type Db, type Prisma, type Tx } from '@app/db';

// H-53: a file the patient sent, read by the vision model through our gateway. The fields of an
// enabled kind are a suggestion stored for the professional. H-309: the assistant gets the kind of
// the file, and the value and date of a receipt; nothing else read reaches it, logs or reports.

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
const READABLE = /^(?:image\/|application\/pdf)/;
/** ponytail: a longer PDF is rarely a receipt or an exam; it gets the answer of an unread file. */
const MAX_PDF_BYTES = 5_000_000;
const PDF = 'application/pdf';

/** What the assistant may know of the file (the message's media info); undefined: not read. */
export async function readPatientImage(
  deps: ReadDeps,
  target: ImageTarget,
): Promise<FileSeen | undefined> {
  if (!deps.readImage || !READABLE.test(target.mime)) return undefined;
  if (target.mime.startsWith(PDF) && target.bytes.length > MAX_PDF_BYTES) return undefined;
  const { tenantId } = target;
  const states = await deps.db.withTenant(tenantId, (tx) => readFeatures(tx, tenantId));
  const kinds = readingKindsFor(states.filter((s) => s.enabled).map((s) => s.feature));
  try {
    const image = { bytes: target.bytes, mime: target.mime };
    const raw = await deps.readImage({ tenantId, kinds, image });
    const reading = cleanReading(raw, kinds);
    if (reading) await deps.db.withTenant(tenantId, (tx) => save(tx, { target, reading }));
    return fileSeen(raw);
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
