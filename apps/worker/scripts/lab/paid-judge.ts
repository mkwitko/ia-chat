import { aiEnvSchema, gatewayModelResolver } from '@app/ai';
import {
  callCost,
  chatFor,
  judgeLines,
  judgePrompt,
  readExamples,
  type Budget,
  type Chat,
  type JudgeInput,
} from '@app/ai/lab';
import type { LabJob } from './conversation.ts';
import { excusePlan } from './judge-input.ts';
import type { Judged } from './strong.ts';

// H-96: the naturalness judge on a paid model through the Vercel AI Gateway (the production
// gateway key, no retention). The same prompt as the free judge. Every call, a retry or a failed
// one included, is charged to the budget the moment it returns.

type Env = Record<string, string | undefined>;

export interface PaidJudge {
  chars: (input: JudgeInput) => number;
  judge: (input: JudgeInput, job: LabJob) => Promise<Judged>;
}

export function paidJudge(model: string, { env, budget }: { env: Env; budget: Budget }): PaidJudge {
  const resolver = gatewayModelResolver(aiEnvSchema.parse(env));
  const chat = chatFor(model, { env: { ...env }, resolver: () => resolver });
  const examples = readExamples();
  return {
    chars: (input) => {
      const { system, prompt } = judgePrompt(input, examples);
      return system.length + prompt.length;
    },
    judge: async (input, job) => {
      let microUsd = 0n;
      const metered: Chat = async (request) => {
        const reply = await chat(request);
        const cost = callCost(model, reply.usage);
        budget.record(cost);
        microUsd += cost.microUsd;
        return reply;
      };
      const output = excusePlan(job, await judgeLines(metered, input, examples));
      return { output, microUsd };
    },
  };
}
