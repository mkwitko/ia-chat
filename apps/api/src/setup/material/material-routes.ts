import { MATERIAL_MAX_NAME, MATERIAL_MAX_SOURCE_CHARS } from '@app/core';
import { KnowledgeDocumentKind } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../../auth/access.ts';
import { requireTenant } from '../../auth/tenant-guard.ts';
import { HttpStatus } from '../../http.ts';
import type { PageFetcher } from '../../onboarding/prefill/safe-fetch.ts';
import { audit, AuditAction } from '../audit.ts';
import { notFound, parsed, tenantOf } from '../guarded.ts';
import { checkedText, extractFile } from './extract.ts';
import { extractSite, siteName, type SiteRead } from './site.ts';
import { listSources, MATERIAL_FULL, storeSource } from './store.ts';

// H-78, spec 10 "O que ele sabe responder": the professional's own material. Text is extracted
// here, checked, chunked and stored; the original file is dropped after the request.

const PATH = '/api/knowledge/sources';
const ITEM_PATH = '/api/knowledge/sources/:id';
const ENTITY = 'knowledge_document';
const PASTE_SLACK = 2;
const SourceKind = { file: 'file', text: 'text', site: 'site' } as const;
/** A 5 MB file in base64 (4/3 of it) plus room for the JSON around it. */
const BODY_LIMIT = 7_100_000;
/** Pasted text may carry spaces the normalization removes; the stored limit is checked after. */
const MAX_PASTE = MATERIAL_MAX_SOURCE_CHARS * PASTE_SLACK;
const MAX_URL = 2000;

const name = z.string().trim().min(1).max(MATERIAL_MAX_NAME);
const bodySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal(SourceKind.file), name, data: z.base64() }).strict(),
  z
    .object({
      kind: z.literal(SourceKind.text),
      name,
      text: z.string().max(MAX_PASTE),
    })
    .strict(),
  z.object({ kind: z.literal(SourceKind.site), url: z.url().max(MAX_URL) }).strict(),
]);
type Body = z.infer<typeof bodySchema>;
const paramsSchema = z.object({ id: z.uuid() });

export function registerMaterialRoutes(
  app: FastifyInstance,
  deps: { fetchPage: PageFetcher },
): void {
  const read = { preHandler: requireTenant(Permission.assistantRead) };
  const manage = { preHandler: requireTenant(Permission.assistantManage) };
  app.get(PATH, read, (request) =>
    tenantOf(request).withTenant(async (tx) => ({ sources: await listSources(tx) })),
  );
  app.post(PATH, { ...manage, bodyLimit: BODY_LIMIT }, (request, reply) =>
    addSource(request, reply, deps.fetchPage),
  );
  app.delete(ITEM_PATH, manage, removeSource);
}

async function read(body: Body, fetchPage: PageFetcher): Promise<SiteRead> {
  switch (body.kind) {
    case SourceKind.file:
      return extractFile(body.name, Buffer.from(body.data, 'base64'));
    case SourceKind.text:
      return checkedText(body.text, {
        kind: KnowledgeDocumentKind.text,
        sizeBytes: Buffer.byteLength(body.text),
      });
    case SourceKind.site:
      return extractSite(body.url, fetchPage);
  }
}

function refuse(reply: FastifyReply, error: string) {
  return reply.code(HttpStatus.unprocessable).send({ error });
}

async function addSource(request: FastifyRequest, reply: FastifyReply, fetchPage: PageFetcher) {
  const input = parsed(request, reply, bodySchema);
  if (!input) return reply;
  const { tenant, body } = input;
  const result = await read(body, fetchPage);
  if (!result.ok) return refuse(reply, result.error);
  const sourceName = body.kind === SourceKind.site ? siteName(body.url) : body.name;
  const stored = await tenant.withTenant(async (tx) => {
    const source = await storeSource(tx, {
      tenantId: tenant.tenantId,
      name: sourceName,
      kind: result.kind,
      sizeBytes: result.sizeBytes,
      text: result.text,
    });
    // The audit keeps what was added, never the text itself.
    if (source !== MATERIAL_FULL)
      await audit(tx, tenant, {
        entity: ENTITY,
        entityId: source.id,
        action: AuditAction.create,
        after: { name: source.name, kind: source.kind, chars: source.chars },
      });
    return source;
  });
  if (stored === MATERIAL_FULL) return refuse(reply, stored);
  return reply.code(HttpStatus.created).send(stored);
}

async function removeSource(request: FastifyRequest, reply: FastifyReply) {
  const params = paramsSchema.safeParse(request.params);
  if (!params.success) return notFound(reply);
  const tenant = tenantOf(request);
  const removed = await tenant.withTenant(async (tx) => {
    const before = await tx.knowledgeDocument.findFirst({
      where: { id: params.data.id },
      select: { id: true, name: true, kind: true, chars: true },
    });
    if (!before) return false;
    // Chunks go with it (cascade); approved questions stay, unlinked.
    await tx.knowledgeDocument.delete({ where: { id: before.id } });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: before.id,
      action: AuditAction.remove,
      before: { name: before.name, kind: before.kind, chars: before.chars },
    });
    return true;
  });
  return removed ? { ok: true } : notFound(reply);
}
