import {
  aiEnvSchema,
  createAiGateway,
  DEFAULT_CAPS,
  DEFAULT_ROUTES,
  gatewayModelResolver,
  PRICE_TABLE,
} from '@app/ai';
import { configGaps } from '@app/core';
import { chatTurn } from '../src/config-text/chat.ts';
import { ChatRole, type ChatLine } from '../src/config-text/instructions.ts';
import { freeInLab, resultsInLab } from './config-chat-free.ts';
import { CASES as ALL, READY, type Case, type Turn } from './config-chat-cases.ts';

// H-276: does the real model ask for what is missing, prepare only what was said and point to the
// right screen? Fictitious account and conversations, no database. PAID, about US$ 0.10:
//   node --env-file=.env apps/api/scripts/config-chat.ts --yes
// With --only=agenda, just the cases whose name starts so.
// With --fallback the same cases run on the route's fallback model.

const ONLY = '--only=';
const only = process.argv.find((arg) => arg.startsWith(ONLY))?.slice(ONLY.length);
const CASES = ALL.filter(({ name }) => !only || name.startsWith(only));
const REPEAT = 2;
const SPEAKERS = 2;
const MICRO = 1_000_000;
const CENT_DIGITS = 4;
if (!process.argv.includes('--yes')) {
  console.log(`${String(CASES.length * REPEAT)} chamadas pagas. Rode de novo com --yes.`);
  process.exit();
}

const { fallback } = DEFAULT_ROUTES.config_text;
const routes =
  process.argv.includes('--fallback') && fallback
    ? { ...DEFAULT_ROUTES, config_text: { primary: fallback } }
    : DEFAULT_ROUTES;
let spent = 0n;
let calls = 0;
let reserve = 0;
const gateway = createAiGateway({
  routes,
  resolver: gatewayModelResolver(aiEnvSchema.parse(process.env)),
  prices: PRICE_TABLE,
  caps: DEFAULT_CAPS,
  store: {
    record: (entry) => {
      spent += entry.costMicroUsd;
      calls += 1;
      if (entry.usedFallback) reserve += 1;
      return Promise.resolve();
    },
    spend: () => Promise.resolve({ turn: 0n, conversation: 0n, tenantMonth: 0n }),
  },
  judgeProvider: { ask: () => Promise.reject(new Error('no judge here')) },
});

const ERROR = 'FALHOU: ';
const FAILED: Turn = { reply: '', changes: [], links: [], lists: [], answers: [], refused: [] };

function run({ said, state = READY }: Case): Promise<Turn> {
  const lines: ChatLine[] = said.map((text, index) => ({
    role: (said.length - index) % SPEAKERS === 1 ? ChatRole.owner : ChatRole.assistant,
    text,
  }));
  const about = { state, gaps: configGaps([], state), lines };
  const turn = chatTurn({
    gateway,
    tenantId: 'lab',
    free: freeInLab,
    results: resultsInLab,
    ...about,
  });
  return turn.catch((error: unknown) => ({ ...FAILED, reply: `${ERROR}${String(error)}` }));
}

/** A few at a time: all at once is refused by the provider and measures the reserve model. */
const AT_ONCE = 12;
const waiting = [...CASES];
const results: { one: Case; turns: Turn[] }[] = [];
async function work(): Promise<void> {
  for (let one = waiting.shift(); one; one = waiting.shift()) {
    const turns = await Promise.all(Array.from({ length: REPEAT }, () => run(one)));
    results.push({ one, turns });
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, work));
let wrong = 0;
for (const { one, turns } of results) {
  const isRight = (turn: Turn) => !turn.reply.startsWith(ERROR) && one.right(turn);
  const right = turns.filter(isRight).length;
  wrong += turns.length - right;
  console.log(`${String(right)}/${String(REPEAT)} ${one.name}: ${turns[0]?.reply ?? ''}`);
  for (const turn of turns.filter((each) => !isRight(each)))
    console.log(`   ERRADO: ${JSON.stringify(turn)}`);
}
console.log(`${String(reserve)} de ${String(calls)} respostas do modelo reserva`);
console.log(`US$ ${(Number(spent) / MICRO).toFixed(CENT_DIGITS)}`);
if (wrong > 0) process.exitCode = 1;
