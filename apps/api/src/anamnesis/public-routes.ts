import {
  answerSheet,
  answersSchema,
  encryptToken,
  hashSecret,
  parseQuestions,
  readLinkToken,
} from '@app/core';
import type { Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { ErrorCode, HttpStatus } from '../http.ts';

// H-81: the client's side of the questionnaire, without login. The link is the credential: one
// form, single use, ANAMNESIS_LINK_TTL_DAYS. The page gets only the business name and the
// questions; the answers are encrypted before they touch the database and never logged. The
// token travels in the URL fragment and the request body, never in a path a log line keeps.
// POST /api/anamnesis/view { token } -> { business, questions, state }
// POST /api/anamnesis/answers { token, answers: (string | null)[] } -> { sent: true }

const VIEW_PATH = '/api/anamnesis/view';
const ANSWERS_PATH = '/api/anamnesis/answers';

export const FormState = { open: 'open', closed: 'closed' } as const;

const MAX_TOKEN = 128;
const tokenSchema = z.object({ token: z.string().max(MAX_TOKEN) });
const bodySchema = tokenSchema.extend({ answers: answersSchema }).strict();

export function registerAnamnesisPublicRoutes(app: FastifyInstance, key: string | undefined) {
  app.post(VIEW_PATH, show);
  app.post(ANSWERS_PATH, (request, reply) => submit(request, reply, key));
}

interface Found {
  tenantId: string;
  form: NonNullable<Awaited<ReturnType<typeof findForm>>>;
}

function findForm(tx: Tx, secret: string) {
  return tx.anamnesisForm.findUnique({
    where: { secretHash: hashSecret(secret) },
    select: {
      id: true,
      questions: true,
      expiresAt: true,
      answeredAt: true,
      tenant: { select: { name: true } },
    },
  });
}

async function lookup(request: FastifyRequest): Promise<Found | null> {
  const token = tokenSchema.safeParse(request.body);
  const link = token.success ? readLinkToken(token.data.token) : null;
  if (!link) return null;
  const form = await request.server.db.withTenant(link.tenantId, (tx) => findForm(tx, link.secret));
  return form ? { tenantId: link.tenantId, form } : null;
}

const isOpen = (form: Found['form'], now: Date) => !form.answeredAt && form.expiresAt > now;

async function show(request: FastifyRequest, reply: FastifyReply) {
  const found = await lookup(request);
  if (!found) return reply.code(HttpStatus.notFound).send({ error: ErrorCode.notFound });
  const open = isOpen(found.form, new Date());
  return {
    business: found.form.tenant.name,
    questions: open ? parseQuestions(found.form.questions) : [],
    state: open ? FormState.open : FormState.closed,
  };
}

async function submit(request: FastifyRequest, reply: FastifyReply, key: string | undefined) {
  if (!key) return reply.code(HttpStatus.unavailable).send({ error: ErrorCode.anamnesisOff });
  const found = await lookup(request);
  if (!found) return reply.code(HttpStatus.notFound).send({ error: ErrorCode.notFound });
  const now = new Date();
  if (!isOpen(found.form, now))
    return reply.code(HttpStatus.gone).send({ error: ErrorCode.linkClosed });
  const body = bodySchema.safeParse(request.body);
  const sheet = body.success
    ? answerSheet(parseQuestions(found.form.questions), body.data.answers)
    : null;
  if (!sheet) return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  const answers = encryptToken(JSON.stringify(sheet), key);
  // Only an open form is written: a second send in a race finds nothing to update.
  const { count } = await request.server.db.withTenant(found.tenantId, (tx) =>
    tx.anamnesisForm.updateMany({
      where: { id: found.form.id, answeredAt: null },
      data: { answers, answeredAt: now },
    }),
  );
  if (count === 0) return reply.code(HttpStatus.gone).send({ error: ErrorCode.linkClosed });
  return { sent: true };
}
