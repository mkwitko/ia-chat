import { Task, type AiGateway } from '@app/ai';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { checkedSuggestion, SUGGEST_INSTRUCTIONS } from './faq-suggestion.ts';
import { tenantOf } from './guarded.ts';
import { suggestionSource } from './unanswered-routes.ts';

// H-77, "Gerar perguntas": drafts of frequent questions from the services and the profile, behind
// an explicit click. Nothing is saved: the owner edits and adds each one to the base.

const PATH = '/api/knowledge/generate';
const MAX_ITEMS = 8;
const MAX_QUESTION = 300;
const UNKNOWN = 'unknown';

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
  const tenant = tenantOf(request);
  const { source, known } = await tenant.withTenant(async (tx) => ({
    source: await suggestionSource(tx, tenant.tenantId),
    known: await tx.knowledgeItem.findMany({ where: { active: true }, select: { question: true } }),
  }));
  try {
    const { items } = await gateway.extract({
      tenantId: tenant.tenantId,
      task: Task.faqSuggest,
      instructions: GENERATE_INSTRUCTIONS,
      input: generateInput(
        source,
        known.map((item) => item.question),
      ),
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
