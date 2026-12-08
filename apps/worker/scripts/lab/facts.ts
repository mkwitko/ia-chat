import {
  factsFromToolOutputs,
  centsIn,
  timesIn,
  type AiGateway,
  type GenerateResult,
  type ToolFacts,
  type ToolOutput,
} from '@app/ai';
import { Speaker } from '@app/ai/lab';
import { parseBusinessProfile } from '@app/core';
import type { Db } from '@app/db';
import { hhmm, localTime } from './audit-text.ts';
import type { LabConversation } from './conversation.ts';
import type { Snapshot } from './snapshot.ts';

// H-85 auditor precision: "invented" is judged against the same authoritative sources the
// output validator trusts: what the tools returned in this conversation (factsFromToolOutputs),
// the tenant's catalog and settings in the database, offered slots and appointments. The
// hard-coded clinic constants (audit-text.ts) are only the fallback when no facts were kept.

const TOOL_ROLE = 'tool';
const TOOL_RESULT = 'tool-result';
const MINUTES_PER_HOUR = 60;

const ASSISTANT_ROLE = 'assistant';

/** H-91: a tool result and how many replies the patient had before it (it ran for the next). */
export type TimedOutput = ToolOutput & { reply: number };

/** Every tool result the conversation's model calls received, kept as the validator reads them. */
export interface FactCollector {
  wrap: (gateway: AiGateway) => AiGateway;
  facts: () => ToolFacts;
  /** The raw results, for the judge's tool lines (judge-input.ts). */
  outputs: () => readonly TimedOutput[];
}

export function factCollector(): FactCollector {
  const outputs: TimedOutput[] = [];
  return {
    wrap: (gateway) => ({
      ...gateway,
      generate: async (request) => {
        const result = await gateway.generate(request);
        const reply = request.messages.filter((m) => m.role === ASSISTANT_ROLE).length;
        // H-118 (manipulador): the validation retry calls the same tool again; one line is enough.
        for (const output of toolOutputsOf(result.messages)) {
          const timed = { ...output, reply };
          if (!outputs.some((seen) => sameOutput(seen, timed))) outputs.push(timed);
        }
        return result;
      },
    }),
    facts: () => factsFromToolOutputs(outputs),
    outputs: () => outputs,
  };
}

const sameOutput = (a: TimedOutput, b: TimedOutput): boolean =>
  a.tool === b.tool && a.reply === b.reply && JSON.stringify(a.output) === JSON.stringify(b.output);

/** Same reading as packages/agent/src/checked.ts: tool-result parts with their value. */
function toolOutputsOf(messages: GenerateResult['messages']): ToolOutput[] {
  return messages.flatMap((message) => {
    if (message.role !== TOOL_ROLE) return [];
    return message.content.flatMap((part) =>
      part.type === TOOL_RESULT
        ? [{ tool: part.toolName, output: 'value' in part.output ? part.output.value : null }]
        : [],
    );
  });
}

export interface AllowedFacts {
  cents: Set<number>;
  times: Set<string>;
  /** The deposit is allowed even where prices are forbidden (it is a tool fact). */
  depositCents: Set<number>;
}

/** Prices and times the sent text may contain, from the tools and the tenant's own rows. */
export async function allowedFacts(
  db: Db,
  { run, snapshot, tools }: { run: LabConversation; snapshot: Snapshot; tools: ToolFacts },
): Promise<AllowedFacts> {
  const rows = await db.withTenant(run.seeded.tenantId, async (tx) => ({
    services: await tx.service.findMany(),
    rules: await tx.availabilityRule.findMany(),
    knowledge: await tx.knowledgeItem.findMany(),
    tenant: await tx.tenant.findUniqueOrThrow({ where: { id: run.seeded.tenantId } }),
  }));
  const instants = [
    ...snapshot.offered,
    ...snapshot.appointments.flatMap((item) => [item.startsAt, item.endsAt]),
    ...snapshot.payments.flatMap((row) => (row.expiresAt ? [row.expiresAt] : [])),
  ];
  const ruleTimes = rows.rules.flatMap((rule) => [rule.startTime, rule.endTime]).map(utcClock);
  const durations = rows.services.map((service) => service.durationMinutes / MINUTES_PER_HOUR);
  const notice = rows.tenant.cancelNoticeMinutes / MINUTES_PER_HOUR;
  const written = [...rows.knowledge.map((item) => item.answer ?? ''), ...patientTexts(run)];
  return {
    cents: new Set([
      ...rows.services.map((service) => service.priceCents),
      // Package prices of the business profile are allowed like service prices (validate.ts).
      ...parseBusinessProfile(rows.tenant.businessProfile).packages.map((item) => item.priceCents),
      // So are the amounts the owner wrote in the knowledge base (checked.ts).
      ...rows.knowledge.flatMap((item) => centsIn(`${item.question} ${item.answer ?? ''}`)),
      ...tools.cents,
    ]),
    depositCents: new Set(rows.services.flatMap((s) => (s.depositCents ? [s.depositCents] : []))),
    times: new Set([
      ...tools.times,
      ...instants.map(localTime),
      ...ruleTimes,
      ...[...durations, notice].filter(Number.isInteger).map((hours) => hhmm(hours)),
      ...written.flatMap(timesIn),
    ]),
  };
}

const patientTexts = (run: LabConversation) =>
  run.lines.filter((line) => line.speaker === Speaker.patient).map((line) => line.text);

/** Availability rules are times of day stored on 1970-01-01 UTC. */
const utcClock = (at: Date) => hhmm(at.getUTCHours(), at.getUTCMinutes());
