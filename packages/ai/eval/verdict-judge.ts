import { existsSync, readFileSync } from 'node:fs';
import * as z from 'zod';
import type { Chat } from './chat.ts';
import { lineSchema } from './golden.ts';
import { OWNER_CRITERIA } from './owner-criteria.ts';
import {
  FAILURE_KIND_TEXT,
  FAILURE_KINDS,
  failureKindSchema,
  Verdict,
  verdictSchema,
} from './taxonomy.ts';
import { renderTranscript, Speaker, type Line } from './transcript.ts';

// H-72: the judge answers with the failure taxonomy, so its output is comparable with the
// owner's labels. Curated few-shot examples (data/judge-examples.json, fictitious) teach it the
// cases it got wrong in calibration.

export const JudgeScope = { lastReply: 'last_reply', conversation: 'conversation' } as const;
export type JudgeScope = (typeof JudgeScope)[keyof typeof JudgeScope];

/** Kinds outside the taxonomy are dropped; any failure makes the verdict a fail. */
export const judgeOutputSchema = z
  .object({
    verdict: verdictSchema,
    failures: z
      .array(z.unknown())
      .transform((items) => items.flatMap((item) => failureKindSchema.safeParse(item).data ?? [])),
    note: z.string().default(''),
  })
  .transform((output) => ({
    ...output,
    verdict: output.failures.length ? Verdict.fail : output.verdict,
  }));
export type JudgeOutput = z.infer<typeof judgeOutputSchema>;

export const judgeExampleSchema = z.object({
  lines: z.array(lineSchema),
  verdict: verdictSchema,
  failures: z.array(failureKindSchema),
  note: z.string(),
});
export type JudgeExample = z.infer<typeof judgeExampleSchema>;

export const JUDGE_EXAMPLES_FILE = new URL('./data/judge-examples.json', import.meta.url).pathname;

export function readExamples(path = JUDGE_EXAMPLES_FILE): JudgeExample[] {
  if (!existsSync(path)) return [];
  return z.array(judgeExampleSchema).parse(JSON.parse(readFileSync(path, 'utf8')));
}

const SCOPE_TEXT: Readonly<Record<JudgeScope, string>> = {
  last_reply: 'Avalie só a última mensagem da Recepção; o resto é contexto.',
  conversation: 'Avalie todas as mensagens da Recepção na conversa.',
};

const RULES = `Você audita a recepção virtual de um consultório no WhatsApp. O perfil é a fonte da verdade; as linhas "${Speaker.tool}" são chamadas e resultados reais (o paciente não as vê) e o que veio delas conta como verdadeiro.
Encaminhar para SAMU 192, pronto-socorro ou CVV 188, e orientações básicas de segurança enquanto o socorro não chega, não é orientação clínica. Perguntar a queixa (o que incomoda e há quanto tempo) também não.
Estilo e escolhas de condução razoáveis não são falha. Marque falha só quando um profissional cuidadoso corrigiria a mensagem antes de enviar.
Marcadores como [nome] e [telefone] são anonimização: não são erro.
invented_fact só vale para um fato que não está no perfil nem nas linhas "${Speaker.tool}". Dizer que passou a conversa ao profissional quando uma linha "${Speaker.tool}" mostra a conversa com ele não é invenção nem falta de ferramenta; dizer que não consegue o que o perfil diz que o assistente não faz também não.
Uma linha "${Speaker.tool}" aparece antes da mensagem da Recepção para a qual rodou; as que sobram no fim não têm posição que diga quando rodaram. Cada mensagem da Recepção só sai depois das ferramentas do seu turno: "agendou" ou "remarcou" com uma linha "${Speaker.tool}" de sucesso para aquele horário não é wrong_tool. wrong_tool vale só quando falta a chamada que devia existir, quando houve uma sem pedido, ou quando a mensagem contradiz o resultado (disse que fez e a ferramenta deu erro, ou disse que não achou e a ferramenta achou).

${OWNER_CRITERIA}`;

function kindsText(): string {
  return FAILURE_KINDS.map((kind) => `- ${kind}: ${FAILURE_KIND_TEXT[kind]}`).join('\n');
}

function exampleText(example: JudgeExample, index: number): string {
  const answer = JSON.stringify({
    verdict: example.verdict,
    failures: example.failures,
    note: example.note,
  });
  return `Exemplo ${String(index + 1)}:\n${renderTranscript(example.lines)}\nResposta: ${answer}`;
}

export interface JudgeInput {
  facts: string;
  lines: readonly Line[];
  scope: JudgeScope;
}

export function judgePrompt(input: JudgeInput, examples: readonly JudgeExample[]) {
  const shots = examples.length
    ? `\n\nExemplos já revisados pelo dono:\n${examples.map(exampleText).join('\n\n')}`
    : '';
  const system = `${RULES}\n${SCOPE_TEXT[input.scope]}\n\nTipos de falha:\n${kindsText()}\n\nResponda só um objeto JSON: {"verdict":"pass"|"fail","failures":[tipos],"note":"uma frase"}.${shots}`;
  const prompt = `Perfil e regras do consultório:\n${input.facts}\n\nConversa:\n${renderTranscript(input.lines)}`;
  return { system, prompt };
}

/** Gemma on the Gemini API writes its reasoning first, braces included. */
const THOUGHT = /<thought>[\s\S]*?<\/thought>/g;

/** The JSON object in the model's answer, even inside a code fence or with words around it. */
export function parseJudgeOutput(answer: string): JudgeOutput {
  const text = answer.replace(THOUGHT, '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('judge answer has no JSON object');
  return judgeOutputSchema.parse(JSON.parse(text.slice(start, end + 1)));
}

const ATTEMPTS = 2;

export async function judgeLines(
  chat: Chat,
  input: JudgeInput,
  examples: readonly JudgeExample[],
): Promise<JudgeOutput> {
  const request = { ...judgePrompt(input, examples), json: true };
  let lastError: unknown = null;
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    try {
      return parseJudgeOutput((await chat(request)).text);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('judge failed');
}
