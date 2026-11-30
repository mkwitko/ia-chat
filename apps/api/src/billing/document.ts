import { isValidDocument, normalizeDocument } from '@app/core';
import { Prisma } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { parsed } from '../setup/guarded.ts';

// S-05 (RF-81): the CPF or CNPJ used to charge the subscription; one account per document.

const DOCUMENT_PATH = '/api/billing/document';
const UNIQUE_VIOLATION = 'P2002';
const MAX_DOCUMENT_INPUT = 32;
const documentBody = z.object({ document: z.string().max(MAX_DOCUMENT_INPUT) }).strict();

export function registerDocumentRoute(app: FastifyInstance): void {
  app.put(DOCUMENT_PATH, { preHandler: requireTenant(Permission.billingManage) }, saveDocument);
}

/** RF-81: a CPF or CNPJ opens one account only; a second tenant with the same document gets 409. */
async function saveDocument(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, documentBody);
  if (!input) return reply;
  if (!isValidDocument(input.body.document))
    return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  const { tenant, body } = input;
  try {
    await tenant.withTenant((tx) =>
      tx.tenant.update({
        where: { id: tenant.tenantId },
        data: { document: normalizeDocument(body.document) },
      }),
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION)
      return reply.code(HttpStatus.conflict).send({ error: ErrorCode.documentTaken });
    throw error;
  }
  return reply.code(HttpStatus.ok).send({ ok: true });
}
