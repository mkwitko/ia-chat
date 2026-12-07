import { createAiGateway, DEFAULT_CAPS, dbUsageStore, PRICE_TABLE, type AiGateway } from '@app/ai';
import {
  addCost,
  callCost,
  chatPatient,
  ZERO_COST,
  type Budget,
  type Chat,
  type Cost,
  type JudgeProvider,
  type ModelResolver,
  type RouteTable,
  type UsageStore,
} from '@app/ai/lab';
import type { Db } from '@app/db';
import type { ChaosPort } from './chaos.ts';
import type { ReviewJudge } from './review-judge.ts';
import { tapedChat, tapedJudge, tapedResolver, TapeChannel, type Tape } from './tape.ts';

// H-85: the per-conversation wiring. The gateway is the production one (routes, prices, caps,
// ai_usage in the lab database); its model and Jev answers and the patient pass through the
// conversation's tape, and every paid answer is metered against the run's ceiling. The judge
// (H-97) runs after the conversation, live only: a replay reads the code, not the judge.

const JEV_OFF: JudgeProvider = { ask: () => Promise.reject(new Error('jev off in this run')) };

export interface LabWiring {
  db: Db;
  routes: RouteTable;
  /** Live sources; absent in replay, where the tape answers everything. */
  live?: {
    resolver: ModelResolver;
    jev: JudgeProvider | null;
    patient: { model: string; chat: Chat };
    /** H-97: the paid judge, charged to `budget` (review-judge.ts). */
    judge: ReviewJudge;
    budget: Budget;
  };
  jev: boolean;
}

export interface JobWiring {
  tape: Tape;
  gateway: AiGateway;
  patient: ReturnType<typeof chatPatient>;
  /** The same taped, metered patient model, for the behavioral patient's wording. */
  patientChat: Chat;
  cost: () => Cost;
}

export function jobWiring(wiring: LabWiring, tape: Tape, port?: ChaosPort): JobWiring {
  let spent: Cost = ZERO_COST;
  const charge = (cost: Cost) => {
    spent = addCost(spent, cost);
    wiring.live?.budget.record(cost);
  };
  const metered = (source: { model: string; chat: Chat } | undefined): Chat | undefined =>
    source &&
    (async (request) => {
      const reply = await source.chat(request);
      charge(callCost(source.model, reply.usage));
      return reply;
    });
  const jev = wiring.jev ? tapedJudge(tape, wiring.live?.jev ?? JEV_OFF) : JEV_OFF;
  const patientChat = tapedChat(tape, TapeChannel.patient, metered(wiring.live?.patient));
  const gateway = createAiGateway({
    routes: wiring.routes,
    resolver: tapedResolver(tape, wiring.live?.resolver, port),
    prices: PRICE_TABLE,
    caps: DEFAULT_CAPS,
    store: meteredStore(dbUsageStore(wiring.db), charge),
    judgeProvider: jev,
  });
  return {
    tape,
    gateway,
    patient: chatPatient(patientChat),
    patientChat,
    cost: () => spent,
  };
}

/** ai_usage as production writes it, plus the cost of each row for the run's ceiling. */
function meteredStore(store: UsageStore, charge: (cost: Cost) => void): UsageStore {
  return {
    spend: (scope) => store.spend(scope),
    record: async (entry) => {
      charge({ neurons: 0, microUsd: entry.costMicroUsd });
      await store.record(entry);
    },
  };
}
