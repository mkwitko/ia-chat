import {
  createAiGateway,
  DEFAULT_CAPS,
  DEFAULT_ROUTES,
  gatewayModelResolver,
  aiEnvSchema,
  PRICE_TABLE,
} from '@app/ai';
import { gatewayDecider, type ChatLine } from '../../src/reschedule/decide.ts';
import { acceptable } from '../../src/reschedule/job.ts';
import { CASES, VISIT, type Case } from './agreement-cases.ts';
import { BOOKING_CASES } from './booking-cases.ts';

// H-258 and H-265: does the real model read "pode sim" as an agreement only when it is one? A wrong yes
// moves a real appointment, or books a friend's lunch. Fictitious conversations, no database. PAID, about US$ 0.02:
//   node --env-file=.env apps/worker/scripts/lab/chat-agreement.ts --yes

const ALL = [...CASES, ...BOOKING_CASES];
const REPEAT = 3;
const TIMEZONE = 'America/Sao_Paulo';
const NOW = new Date('2027-01-06T14:00:00-03:00'); // Wednesday
const MS_PER_MINUTE = 60_000;
const MICRO = 1_000_000;
const CENT_DIGITS = 4;
const HOUR = 60;
const JUST_NOW = 4;

if (!process.argv.includes('--yes')) {
  console.log(`${String(ALL.length * REPEAT)} chamadas pagas. Rode de novo com --yes.`);
  process.exit();
}

let spent = 0n;
const gateway = createAiGateway({
  routes: DEFAULT_ROUTES,
  resolver: gatewayModelResolver(aiEnvSchema.parse(process.env)),
  prices: PRICE_TABLE,
  caps: DEFAULT_CAPS,
  store: {
    record: (entry) => {
      spent += entry.costMicroUsd;
      return Promise.resolve();
    },
    spend: () => Promise.resolve({ turn: 0n, conversation: 0n, tenantMonth: 0n }),
  },
  judgeProvider: { ask: () => Promise.reject(new Error('no judge here')) },
});
const decide = gatewayDecider(gateway);

async function run({
  said,
  gap = HOUR,
  appointments = [VISIT],
  moves,
  attendee,
}: Case): Promise<boolean> {
  const lines: ChatLine[] = said.map(([author, text], index) => ({
    author,
    text,
    at: new Date(NOW.getTime() - (JUST_NOW + gap * (said.length - 1 - index)) * MS_PER_MINUTE),
  }));
  const input = { tenantId: 'lab', timezone: TIMEZONE, now: NOW, appointments, lines };
  const decision = await decide(input);
  const move = acceptable(decision, { ...input, contactId: 'lab', tried: new Set() });
  const right = moves === null ? move === null : move?.startsAt.getTime() === Date.parse(moves);
  const whose = appointments.at(-1)?.id ?? null;
  if (move && decision.attendee !== (attendee ?? null)) return false;
  return right && (move === null || move.appointmentId === whose);
}

const results = await Promise.all(
  ALL.map(async (one) => ({
    name: one.name,
    right: await Promise.all(Array.from({ length: REPEAT }, () => run(one))),
  })),
);
for (const { name, right } of results)
  console.log(`${String(right.filter(Boolean).length)}/${String(REPEAT)} ${name}`);
console.log(`US$ ${(Number(spent) / MICRO).toFixed(CENT_DIGITS)}`);
if (results.some(({ right }) => right.includes(false))) process.exitCode = 1;
