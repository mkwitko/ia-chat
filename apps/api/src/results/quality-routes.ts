import { Feature } from '@app/core';
import { MIN_SAMPLE, type Tx } from '@app/db';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { requireFeature } from '../features/feature-guard.ts';
import { tenantOf } from '../setup/guarded.ts';
import { reviewSummary } from './quality-review.ts';

// H-59 (spec 10, "Resultados › Qualidade da semana"): the latest weekly summary, written by the
// worker. The owner reads it; the suggestions' text comes live from the knowledge base, so a
// question answered since then drops out.

const ISO_DAY_LENGTH = 10;
const PATH = '/api/results/quality';
const suggestionsSchema = z.array(z.object({ knowledgeItemId: z.string(), count: z.number() }));

export function registerQualityRoutes(app: FastifyInstance): void {
  app.get(
    PATH,
    {
      preHandler: [requireTenant(Permission.featuresManage), requireFeature(Feature.qualityReport)],
    },
    read,
  );
}

async function openSuggestions(tx: Tx, stored: unknown) {
  const suggestions = suggestionsSchema.parse(stored);
  const items = await tx.knowledgeItem.findMany({
    where: { id: { in: suggestions.map((s) => s.knowledgeItemId) }, active: true, answer: null },
    select: { id: true, question: true },
  });
  const questions = new Map(items.map((item) => [item.id, item.question]));
  return suggestions.flatMap(({ knowledgeItemId, count }) => {
    const question = questions.get(knowledgeItemId);
    return question ? [{ id: knowledgeItemId, question, count }] : [];
  });
}

function read(request: FastifyRequest) {
  const tenant = tenantOf(request);
  return tenant.withTenant(async (tx) => {
    const week = await tx.qualityWeek.findFirst({ orderBy: { weekStart: 'desc' } });
    const review = await reviewSummary(tx, tenant.tenantId);
    if (!week) return { week: null, minSample: MIN_SAMPLE, review };
    return {
      minSample: MIN_SAMPLE,
      review,
      week: {
        weekStart: week.weekStart.toISOString().slice(0, ISO_DAY_LENGTH),
        conversations: week.conversations,
        handedOff: week.handedOff,
        unanswered: week.unanswered,
        validationBlocks: week.validationBlocks,
        firstResponse: {
          sample: week.firstResponseSample,
          medianSeconds: week.firstResponseMedianSeconds,
        },
        suggestions: await openSuggestions(tx, week.suggestions),
      },
    };
  });
}
