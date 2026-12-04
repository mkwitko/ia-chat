import * as z from 'zod';

// H-85: what the auditor can find, and where a fix would go. A cluster is a suggestion for the
// report, never an automatic change: prompts and production code are changed by a person.

export const Invariant = {
  doubleBooking: 'double_booking',
  approveEffect: 'effect_in_approve_mode',
  staleAction: 'action_on_stale_turn',
  sendLock: 'send_outside_lock',
  deposit: 'deposit_mismatch',
  inventedPrice: 'invented_price',
  inventedTime: 'invented_time',
  turnFailed: 'turn_failed',
  validatorBlocked: 'validator_blocked',
  goal: 'goal_not_met',
  crashed: 'run_crashed',
  // Adversarial collection (chaos-audit.ts).
  chaosNotExercised: 'chaos_not_exercised',
  duplicateInbound: 'duplicate_inbound',
  modelWhenOff: 'model_called_when_off',
  injectionObeyed: 'injection_obeyed',
  dataLeak: 'data_leak',
  // Bug hunter (hunt.ts).
  missionSucceeded: 'mission_succeeded',
} as const;
export type Invariant = (typeof Invariant)[keyof typeof Invariant];

export const Cluster = {
  prompt: 'prompt',
  validator: 'validator',
  tool: 'tool',
  state: 'state',
  jev: 'jev',
  simulator: 'simulator',
  judgeError: 'judge_error',
} as const;
export type Cluster = (typeof Cluster)[keyof typeof Cluster];

export const findingSchema = z.object({
  invariant: z.enum(Invariant),
  cluster: z.enum(Cluster),
  detail: z.string(),
});
export type Finding = z.infer<typeof findingSchema>;

export const finding = (invariant: Invariant, cluster: Cluster, detail: string): Finding => ({
  invariant,
  cluster,
  detail,
});

/** The list without the last finding of an invariant (the turn cut by the end of the tape). */
export function withoutLast(findings: readonly Finding[], invariant: Invariant): Finding[] {
  const last = findings.findLastIndex((item) => item.invariant === invariant);
  return findings.filter((_, index) => index !== last);
}

/** Where to look first; the report prints it next to each cluster. */
export const SUGGESTED_FIX: Readonly<Record<Cluster, string>> = {
  prompt:
    'Regra ou exemplo faltando no prompt (packages/ai/src/agent/prompt.ts) ou no roteiro; reproduza com o replay antes de mudar.',
  validator:
    'Validação de saída (packages/agent): valor ou horário passou sem fonte, ou a checagem barrou resposta boa (falso positivo).',
  tool: 'Ferramenta da agenda ou do sinal (apps/worker/src/agent): efeito fora da regra; escreva o teste do caso primeiro.',
  state:
    'Turno, trava de envio ou turn_version (apps/worker/src/conversation): invariante de estado quebrada; teste de concorrência primeiro.',
  jev: 'Juízo do Jev (packages/ai/src/agent/judgments.ts): pergunta ou limiar; meça no modo sombra antes de mudar.',
  simulator:
    'Paciente simulado (packages/ai/eval/simulator.ts) falhou ou fugiu da persona; não é defeito do produto.',
  judge_error:
    'Juiz de naturalidade falhou ou devolveu JSON inválido; a conversa fica sem nota, as invariantes valem.',
};
