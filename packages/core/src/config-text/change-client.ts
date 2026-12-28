import * as z from 'zod';

// H-286: the changes about one client, part of the union in change.ts. The client is always an id
// found by the code (client-find.ts), never one the model wrote.

export const ClientField = {
  name: 'name',
  email: 'email',
  callName: 'callName',
  period: 'period',
  weekdays: 'weekdays',
  tagAdd: 'tagAdd',
  tagRemove: 'tagRemove',
  origin: 'origin',
  lost: 'lost',
  optOut: 'optOut',
} as const;
export type ClientField = (typeof ClientField)[keyof typeof ClientField];

const MAX_VALUE = 254;
const MAX_PACKAGE_NAME = 80;
const MAX_SESSIONS = 100;
const contactId = z.uuid();

export const CLIENT_CHANGES = [
  z.object({ kind: z.literal('client_mark'), contactId, returning: z.boolean() }),
  z.object({
    kind: z.literal('client_edit'),
    contactId,
    field: z.enum(ClientField),
    value: z.string().trim().max(MAX_VALUE),
  }),
  /** A package the client bought. */
  z.object({
    kind: z.literal('client_package'),
    contactId,
    name: z.string().trim().min(1).max(MAX_PACKAGE_NAME),
    sessions: z.int().min(1).max(MAX_SESSIONS),
    priceCents: z.int().nonnegative(),
    purchasedOn: z.iso.date(),
    paid: z.boolean(),
  }),
  /** One session of a package used (1) or given back (-1). */
  z.object({
    kind: z.literal('client_session'),
    contactId,
    packageId: z.uuid(),
    delta: z.union([z.literal(1), z.literal(-1)]),
  }),
] as const;
export type ClientChange = z.infer<(typeof CLIENT_CHANGES)[number]>;

export type ClientKind = ClientChange['kind'];

const CLIENT_KINDS: ReadonlySet<string> = new Set(
  CLIENT_CHANGES.map((schema) => schema.shape.kind.value),
);
/** For a change and for what the model wrote: both carry the kind. */
export const isClientChange = <T extends { kind: string }>(
  change: T,
): change is T & { kind: ClientKind } => CLIENT_KINDS.has(change.kind);
