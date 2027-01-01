import {
  aiEnvSchema,
  createAiGateway,
  DEFAULT_CAPS,
  DEFAULT_ROUTES,
  gatewayModelResolver,
  PRICE_TABLE,
  typeSafeJudge,
} from '@app/ai';
import { formatUsd } from '@app/ai/lab';
import {
  IdentityMode,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  type Tx,
} from '@app/db';
import * as z from 'zod';
import { memoryUsageStore } from '../../../../packages/ai/eval/memory-store.ts';
import { conversation, db, turnOf } from '../../src/agent/agent-fixtures.ts';
import { createConversationAgent } from '../../src/agent/respond.ts';
import { MATTER_CASES, type MatterCase } from './personal-matters-cases.ts';

// H-311, H-312: does a personal request go where the clinic chose, with no yes or no said for the
// professional, and is "como funciona?" explained? Test database. PAID, about US$ 0.07:
//   node --env-file=.env apps/worker/scripts/lab/personal-matters.ts --yes [--as-professional]

const NOW = new Date('2027-01-04T12:00:00Z');
const MINUTE = 60_000;
const ROUNDS = 3;
const NAME_WIDTH = 16;
const WEEKDAYS = '1,2,3,4,5'.split(',').map(Number);
const OPEN = {
  startTime: new Date('1970-01-01T09:00:00Z'),
  endTime: new Date('1970-01-01T18:00:00Z'),
};
const ABOUT =
  'Quiropraxia e acupuntura para dores na coluna e nas articulações. Na primeira vez há uma conversa inicial sobre o histórico, depois a avaliação e o ajuste.';
type Scope = Awaited<ReturnType<typeof conversation>>;

const jobs = Object.entries(MATTER_CASES);
if (!process.argv.includes('--yes')) {
  console.log(`${String(jobs.length * ROUNDS)} conversas pagas. Rode com --yes.`);
  process.exit();
}
const identityMode = process.argv.includes('--as-professional')
  ? IdentityMode.professional
  : IdentityMode.assistant;
const store = memoryUsageStore();
const gateway = createAiGateway({
  routes: DEFAULT_ROUTES,
  resolver: gatewayModelResolver(aiEnvSchema.parse(process.env)),
  prices: PRICE_TABLE,
  caps: DEFAULT_CAPS,
  store,
  judgeProvider: typeSafeJudge(z.string().min(1).parse(process.env.TYPESAFE_API_KEY)),
});
const agent = createConversationAgent({ db, gateway, pushEnabled: true, now: () => NOW });

async function seed(tx: Tx, { tenantId, conversationId }: Scope, said: MatterCase['said']) {
  await tx.message.deleteMany();
  const { id: professionalId } = await tx.professional.findFirstOrThrow();
  const { id: channelId } = await tx.channel.findFirstOrThrow();
  await tx.availabilityRule.createMany({
    data: WEEKDAYS.map((weekday) => ({ tenantId, professionalId, weekday, ...OPEN })),
  });
  await tx.message.createMany({
    data: said.map(([author, text], index) => ({
      ...{ tenantId, conversationId, channelId, author, text },
      type: MessageType.text,
      status: MessageStatus.received,
      direction:
        author === MessageAuthor.patient ? MessageDirection.inbound : MessageDirection.outbound,
      createdAt: new Date(NOW.getTime() - (said.length - index) * MINUTE),
    })),
  });
}

async function play(name: string, { said, handoff, own }: MatterCase) {
  const scope = await conversation({ identityMode });
  await db.client.tenant.update({
    where: { id: scope.tenantId },
    data: { businessProfile: { ...own, description: ABOUT } },
  });
  await db.withTenant(scope.tenantId, (tx) => seed(tx, scope, said));
  const last = said.slice(said.findLastIndex(([author]) => author !== MessageAuthor.patient) + 1);
  const texts = last.map(([, text]) => text);
  const reply = await agent(turnOf(scope, texts));
  const passed = reply?.handoff ?? false;
  const mark = passed === handoff ? 'ok  ' : 'ERRO';
  const text = (reply?.text ?? '(nada)').replaceAll('\n', ' ');
  return `${mark} ${name.padEnd(NAME_WIDTH)} passa=${String(passed)} | ${text}`;
}

// A round at a time: every conversation at once runs out of database connections.
for (let round = 0; round < ROUNDS; round += 1)
  for (const line of await Promise.all(jobs.map(([name, one]) => play(name, one))))
    console.log(line);
console.log(formatUsd(store.entries.reduce((sum, one) => sum + one.costMicroUsd, BigInt(0))));
await db.client.$disconnect();
