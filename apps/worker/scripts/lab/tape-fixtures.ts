import { DEFAULT_ROUTES } from '@app/ai';
import { createDb, type Db } from '@app/db';
import { afterAll } from 'vitest';
import type { LabJob } from './conversation.ts';
import { LAB_DB_ENV, labDatabaseUrl } from './guard.ts';
import { runJob, type LabRecord } from './job.ts';
import { createTape, TapeMode, type TapeData } from './tape.ts';

// Hand-written tape pieces for the lab's database tests (no network).

export const enabled = Boolean(process.env[LAB_DB_ENV]);
const pool = enabled ? createDb(labDatabaseUrl(process.env), { max: 4 }) : null;
afterAll(() => pool?.client.$disconnect());
export const labDb = (): Db => {
  if (!pool) throw new Error(`${LAB_DB_ENV} is not set`);
  return pool;
};

const usage = {
  inputTokens: { total: 900, noCache: 900, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 30, text: 30, reasoning: 0 },
};
export const text = (value: string) => ({
  content: [{ type: 'text', text: value }],
  finishReason: { unified: 'stop', raw: 'stop' },
  usage,
  warnings: [],
});
export const call = (toolName: string, input: object) => ({
  content: [
    { type: 'tool-call', toolCallId: `call-${toolName}`, toolName, input: JSON.stringify(input) },
  ],
  finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
  usage,
  warnings: [],
});
export const SERVICE = 'Avaliação quiropráxica (primeira consulta)';
export const SLOT = '2027-01-05T11:00:00-03:00';
export const OFFER = [
  call('consultar_horarios', { servico: SERVICE, a_partir_de: '2027-01-05' }),
  text('Tenho amanhã no fim da manhã. Pode ser?'),
];
export const BOOK = call('agendar', {
  servico: SERVICE,
  inicio: SLOT,
  nome_paciente: 'Carlos Teste',
  confirmado: true,
});
export const chat = (value: string) => ({ text: value, usage: { input: 10, output: 5 } });
export const JUDGE = [chat('{"verdict":"pass","failures":[],"note":"ok"}')];

/** One lab job replayed from a hand-written tape on the lab database. */
export function replayJob(job: LabJob, tape: TapeData, maxTurns: number): Promise<LabRecord> {
  return runJob(job, {
    wiring: { db: labDb(), routes: DEFAULT_ROUTES, jev: false },
    tape: createTape(TapeMode.replay, tape),
    maxTurns,
    stop: () => null,
    examples: [],
  });
}
