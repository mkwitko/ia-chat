import {
  checkReply,
  conversationBlocks,
  factsFromToolOutputs,
  JUDGE_QUESTIONS,
  JUDGE_THRESHOLDS,
  JudgeKind,
  JudgeQuestionId,
  Task,
  Violation,
  type AiGateway,
  type GenerateResult,
  type ReplyCheck,
  type ToolOutput,
} from '@app/ai';
import { Sensitivity } from '@app/core';
import type { ModelMessage, ToolSet } from 'ai';
import { buildLedger, replyRules } from './evidence-builder.ts';
import type { AgentInput } from './input.ts';
import { VIOLATION_TEXT } from './violation-text.ts';

// Spec 04, "Validação da saída": check, retry once with the correction, then give up
// (the caller hands off). Jev complements the rules and fails safe (null = rules only).

const RETRY_INTRO = 'Sua resposta anterior foi recusada pela verificação porque';
const RETRY_OUTRO = 'Reescreva a resposta ao paciente sem isso.';
const TOOL_ROLE = 'tool';
const TOOL_RESULT = 'tool-result';

/** A draft the checks blocked. The lab reads it to diagnose a failure; production never sets the hook. */
export interface BlockedDraft {
  text: string;
  violations: Violation[];
  /** 1 for the first try, 2 for the retry. */
  attempt: number;
}

const FIRST_ATTEMPT = 1;
const RETRY_ATTEMPT = 2;

export interface CheckedCall {
  gateway: AiGateway;
  turn: { tenantId: string; conversationId?: string; turnId?: string };
  input: AgentInput;
  tools: ToolSet;
  /** Runs before each attempt, so state the tools kept from a failed one can be cleared. */
  onAttempt?: () => void;
  /** Lab only (H-197): sees each blocked draft's text. Never set in production; never logged. */
  onBlockedDraft?: ((draft: BlockedDraft) => void) | undefined;
}

/** Claim counts per "category.support" of the last attempt (FID-04): logged, never text. */
type Claims = Record<string, number>;

/** H-123: `advisory`, low-precision violations of the sent reply: logged by name, never blocking. */
export type Checked =
  | { ok: true; result: GenerateResult; advisory: Violation[]; claims: Claims }
  | { ok: false; violations: Violation[]; claims: Claims };

export async function generateChecked(call: CheckedCall): Promise<Checked> {
  const first = await attempt(call, []);
  if (first.violations.length === 0) return passed(first);
  const second = await attempt(call, first.violations);
  return second.violations.length === 0
    ? passed(second)
    : { ok: false, violations: second.violations, claims: second.claims };
}

const passed = ({
  result,
  advisory,
  claims,
}: {
  result: GenerateResult;
  advisory: Violation[];
  claims: Claims;
}): Checked => ({ ok: true, result, advisory, claims });

async function attempt(call: CheckedCall, previous: readonly Violation[]) {
  const { gateway, turn, input, tools } = call;
  call.onAttempt?.();
  const feedback = previous.length
    ? [
        {
          text: `${RETRY_INTRO} ${previous.map((v) => VIOLATION_TEXT[v]).join('; ')}. ${RETRY_OUTRO}`,
          cache: false,
        },
      ]
    : [];
  const result = await gateway.generate({
    task: Task.conversation,
    ...turn,
    system: [...conversationBlocks(input.profile, input.state), ...feedback],
    messages: input.datedHistory ?? input.history,
    tools,
  });
  const report = await check(gateway, { turn, input, result });
  if (report.blocking.length)
    call.onBlockedDraft?.({
      text: result.text,
      violations: report.blocking,
      attempt: previous.length ? RETRY_ATTEMPT : FIRST_ATTEMPT,
    });
  return {
    result,
    violations: report.blocking,
    advisory: report.advisory,
    claims: report.tally,
  };
}

/** H-144: blocking comes from the form checks and the claims; Jev adds clinical conduct. */
async function check(
  gateway: AiGateway,
  { turn, input, result }: { turn: CheckedCall['turn']; input: AgentInput; result: GenerateResult },
): Promise<ReplyCheck> {
  const outputs = toolOutputsOf(result.messages);
  const ledger = buildLedger(input, {
    facts: factsFromToolOutputs(outputs),
    conversationId: turn.conversationId,
    toolText: JSON.stringify(outputs),
  });
  const report = checkReply(result.text, replyRules(input, ledger));
  if (report.blocking.length || input.profile.sensitivity !== Sensitivity.health) return report;
  const { clinical } = await gateway.judge(turn, {
    state: { resposta_da_recepcao: result.text },
    questions: { clinical: JUDGE_QUESTIONS[JudgeQuestionId.clinicalAdvice] },
  });
  const advice =
    clinical?.kind === JudgeKind.noul &&
    clinical.probability >= JUDGE_THRESHOLDS[JudgeQuestionId.clinicalAdvice];
  if (!advice) return report;
  const clinicalConduct = [Violation.clinicalConduct];
  return {
    ...report,
    violations: [...report.violations, ...clinicalConduct],
    blocking: [...report.blocking, ...clinicalConduct],
  };
}

/** Tool results of this call, as plain outputs for the facts. */
function toolOutputsOf(messages: readonly ModelMessage[]): ToolOutput[] {
  return messages.flatMap((message) => {
    if (message.role !== TOOL_ROLE) return [];
    return message.content.flatMap((part) =>
      part.type === TOOL_RESULT
        ? [{ tool: part.toolName, output: 'value' in part.output ? part.output.value : null }]
        : [],
    );
  });
}
