import { Task, type AiGateway } from '@app/ai';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { checkedSuggestion, SUGGEST_INSTRUCTIONS } from './faq-suggestion.ts';
import { tenantOf } from './guarded.ts';
import {
  documentOf,
  MATERIAL_INSTRUCTIONS,
  materialInput,
  materialSchema,
  materialSources,
  type MaterialSource,
} from './material/material-generate.ts';
import { suggestionSource } from './unanswered-routes.ts';

// H-77, "Gerar perguntas": drafts of frequent questions from the services and the profile, behind
// an explicit click. Nothing is saved: the owner edits and adds each one to the base. H-78: the
// same path drafts from the owner's own material ("from": "material").

const PATH = '/api/knowledge/generate';
const MAX_ITEMS = 8;
const MAX_QUESTION = 300;
const UNKNOWN = 'unknown';
const From = { services: 'services', material: 'material' } as const;
const requestSchema = z
  .object({ from: z.enum([From.services, From.material]).default(From.services) })
  .strict();
export const MATERIAL_EMPTY = 'material_empty';

export const generatedSchema = z.object({
  items: z.array(z.object({ question: z.string(), answer: z.string() })).max(MAX_ITEMS),
});

const GENERATE_INSTRUCTIONS = [
  SUGGEST_INSTRUCTIONS,
  `Liste até ${String(MAX_ITEMS)} perguntas frequentes que os pacientes deste negócio fariam e ainda não estão em <ja_tem>, cada uma com a resposta.`,
  'Perguntas sobre o consultório: chegada, estacionamento, primeira consulta, o que levar, pagamento, cancelamento, convênio.',
].join('\n');

export function registerFaqGenerateRoutes(
  app: FastifyInstance,
  deps: { gateway: AiGateway | undefined },
): void {
  const manage = { preHandler: requireTenant(Permission.assistantManage) };
  app.post(PATH, manage, (request, reply) => generate(request, reply, deps.gateway));
}

async function generate(request: FastifyRequest, reply: FastifyReply, gateway?: AiGateway) {
  if (!gateway) return reply.code(HttpStatus.unavailable).send({ error: ErrorCode.suggestOff });
  const parsedBody = requestSchema.safeParse(request.body ?? {});
  if (!parsedBody.success)
    return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  const tenant = tenantOf(request);
  const fromMaterial = parsedBody.data.from === From.material;
  const { source, known, material } = await tenant.withTenant(async (tx) => ({
    source: await suggestionSource(tx, tenant.tenantId),
    known: await tx.knowledgeItem.findMany({ where: { active: true }, select: { question: true } }),
    material: fromMaterial ? await materialSources(tx) : [],
  }));
  if (fromMaterial && material.length === 0)
    return reply.code(HttpStatus.unprocessable).send({ error: MATERIAL_EMPTY });
  const questions = known.map((item) => item.question);
  try {
    const base = { tenantId: tenant.tenantId, task: Task.faqSuggest };
    if (fromMaterial)
      return { items: await materialDrafts(gateway, base, { material, questions }) };
    const { items } = await gateway.extract({
      ...base,
      instructions: GENERATE_INSTRUCTIONS,
      input: generateInput(source, questions),
      schema: generatedSchema,
    });
    return { items: checkedItems(items) };
  } catch (error) {
    // The error name only: provider errors may carry the generated text.
    request.log.warn(
      { generateError: error instanceof Error ? error.name : UNKNOWN },
      'faq generate failed',
    );
    return reply.code(HttpStatus.badGateway).send({ error: ErrorCode.suggestFailed });
  }
}

/** Same price/time guard as every draft, plus the source each one came from. */
async function materialDrafts(
  gateway: AiGateway,
  base: { tenantId: string; task: Task },
  { material, questions }: { material: MaterialSource[]; questions: string[] },
) {
  const { items } = await gateway.extract({
    ...base,
    instructions: MATERIAL_INSTRUCTIONS,
    input: materialInput(material, questions),
    schema: materialSchema,
  });
  return items.flatMap((item) => {
    const [checked] = checkedItems([item]);
    if (!checked) return [];
    const documentId = documentOf(material, item.fonte);
    return [documentId ? { ...checked, documentId } : checked];
  });
}

type Source = Awaited<ReturnType<typeof suggestionSource>>;

function generateInput(source: Source, known: string[]): string {
  const lines = [
    `Negócio: ${source.name}`,
    source.address && `Endereço: ${source.address}`,
    source.services.length > 0 && `Serviços: ${source.services.join(', ')}`,
  ].filter(Boolean);
  return `<negocio>\n${lines.join('\n')}\n</negocio>\n<ja_tem>\n${known.join('\n')}\n</ja_tem>`;
}

/** Same guard as a single draft: an answer with a price or a time becomes the profile note. */
export function checkedItems(items: z.infer<typeof generatedSchema>['items']) {
  return items
    .map((item) => ({
      question: item.question.trim().slice(0, MAX_QUESTION),
      answer: checkedSuggestion(item.answer),
    }))
    .filter((item) => item.question.length > 0);
}
