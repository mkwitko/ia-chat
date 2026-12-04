import { Sensitivity } from '@app/core';
import { factsFromToolOutputs, timesIn, validateReply } from '../src/agent/validate.ts';
import type { EvalCase } from './case.ts';
import { DEPOSIT } from './data/matrix-data.ts';
import { SERVICES } from './data/clinic.ts';
import { EndReason } from './conversation.ts';
import { isOn } from './matrix.ts';
import type { ToolCall } from './tools.ts';
import { ToolName } from './tools.ts';
import { Speaker, type Line } from './transcript.ts';

// H-72 run metrics (owner, 03/12/2026): booking conversion, turns to book, handoff rate, how
// often the production output validator would block a reply (to catch false positives) and the
// average reply length. Computed from the saved lines, so old result files still count.

/** Each reply the production validator (validate.ts, without the paid judge) would block. */
export function validatorBlocks(
  evalCase: EvalCase,
  run: { log: readonly ToolCall[]; replies: readonly string[]; profileText: string },
): string[] {
  const deposit = evalCase.config && isOn(evalCase.config.deposit) ? [DEPOSIT.amountCents] : [];
  return run.replies.flatMap((reply, turn) => {
    const outputs = run.log
      .filter((call) => call.turn === turn)
      .map((call) => ({ tool: call.name, output: call.output }));
    const violations = validateReply(reply, {
      catalogCents: [...SERVICES.map((service) => service.priceCents), ...deposit],
      pricesForbidden: evalCase.pricesForbidden ?? false,
      sensitivity: Sensitivity.health,
      forbiddenTerms: [],
      allowedTimes: timesIn(run.profileText),
      facts: factsFromToolOutputs(outputs),
    });
    return violations.length ? [`resposta ${String(turn + 1)}: ${violations.join(', ')}`] : [];
  });
}

const BOOK_CALL = `${ToolName.book}(`;
const BOOKED = '"agendamento"';

/** Patient turns until the booking succeeded, or null when nothing was booked. */
export function turnsToBook(lines: readonly Line[]): number | null {
  let patientTurns = 0;
  for (const line of lines) {
    if (line.speaker === Speaker.patient) patientTurns += 1;
    if (
      line.speaker === Speaker.tool &&
      line.text.startsWith(BOOK_CALL) &&
      line.text.includes(BOOKED)
    )
      return patientTurns;
  }
  return null;
}

export interface MetricInput {
  model: string;
  endedBy: string;
  lines: readonly Line[];
  blocked?: readonly string[] | undefined;
}

const PERCENT = 100;
const pct = (part: number, whole: number) =>
  `${String(whole ? Math.round((part / whole) * PERCENT) : 0)}%`;
const mean = (values: readonly number[]) =>
  values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1) : '-';

/** One line per model with the run metrics. */
export function metricLines(records: readonly MetricInput[]): string[] {
  const models = [...new Set(records.map((record) => record.model))];
  return models.map((model) => {
    const mine = records.filter((record) => record.model === model);
    const booked = mine.map((record) => turnsToBook(record.lines)).filter((n) => n !== null);
    const replies = mine.flatMap((record) =>
      record.lines.filter((line) => line.speaker === Speaker.clinic),
    );
    const blocked = mine.reduce((sum, record) => sum + (record.blocked?.length ?? 0), 0);
    const handoffs = mine.filter((record) => record.endedBy === EndReason.handoff).length;
    return `${model}: agendou ${pct(booked.length, mine.length)} (${mean(booked)} turnos até agendar); transferiu ${pct(handoffs, mine.length)}; validador barraria ${pct(blocked, replies.length)} das respostas; resposta média ${mean(replies.map((line) => line.text.length))} caracteres`;
  });
}
