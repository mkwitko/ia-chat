import { judge, JudgeKind, typeSafeJudge } from '@app/ai';
import { callCost, formatUsd } from '@app/ai/lab';
import { ReadingKind } from '@app/core';
import { MessageAuthor } from '@app/db';
import * as z from 'zod';
import { FILE_QUESTIONS, fileNeeded, fileState } from '../../src/agent/file-reply.ts';

// H-309: does Jev tell a file that needs an answer from one that does not? Fictitious talks.
// PAID, under US$ 0.02, no database:
//   node --env-file=.env apps/worker/scripts/lab/file-needs-answer.ts --yes [--check]

const JEV_MODEL = 'typesafe/jev-latest';
const TIMEOUT_MS = 10_000;
const DIGITS = 2;
const { body, place, other } = ReadingKind;
const P = MessageAuthor.patient;
const A = MessageAuthor.ai;
const H = MessageAuthor.human;

type Line = [MessageAuthor, string];
interface Case {
  needed: boolean;
  kind: ReadingKind;
  said: Line[];
}

const TUNING: Case[] = [
  {
    needed: true,
    kind: place,
    said: [
      [A, 'Seu horário é hoje às 15h.'],
      [P, 'estou chegando, qual é a casa?'],
    ],
  },
  { needed: true, kind: place, said: [[P, 'não estou achando o portão']] },
  {
    needed: true,
    kind: body,
    said: [
      [P, 'oi, estou com uma dor no ombro'],
      [A, 'Há quanto tempo está assim?'],
    ],
  },
  { needed: true, kind: body, said: [[P, 'vocês atendem esse tipo de caso?']] },
  {
    needed: true,
    kind: other,
    said: [[A, 'Pode me mandar o print do horário que apareceu para você?']],
  },
  { needed: true, kind: other, said: [[P, 'o link de agendamento deu erro aqui']] },
  { needed: false, kind: other, said: [] },
  { needed: false, kind: place, said: [] },
  {
    needed: false,
    kind: other,
    said: [
      [P, 'valeu, até quinta'],
      [A, 'Até quinta!'],
    ],
  },
  {
    needed: false,
    kind: place,
    said: [
      [H, 'e aí, como está a praia?'],
      [P, 'mar perfeito hoje'],
    ],
  },
  {
    needed: false,
    kind: other,
    said: [
      [H, 'chegou o pacote?'],
      [P, 'chegou sim irmão'],
    ],
  },
  {
    needed: false,
    kind: other,
    said: [
      [P, 'kkkk olha isso'],
      [H, 'muito bom kkk'],
    ],
  },
];
const CHECK: Case[] = [
  {
    needed: true,
    kind: place,
    said: [
      [A, 'O endereço é Rua Exemplo, 10.'],
      [P, 'acho que cheguei, é aqui?'],
    ],
  },
  { needed: true, kind: body, said: [[P, 'meu joelho inchou depois do treino, queria marcar']] },
  { needed: true, kind: other, said: [[P, 'queria saber sobre esse pacote que vocês anunciaram']] },
  {
    needed: false,
    kind: other,
    said: [
      [A, 'Fechou, está marcado.'],
      [P, 'obrigada!'],
    ],
  },
  {
    needed: false,
    kind: place,
    said: [
      [P, 'feliz ano novo irmão'],
      [H, 'pra vocês também!'],
    ],
  },
  {
    needed: false,
    kind: other,
    said: [
      [H, 'bora surfar amanhã?'],
      [P, 'bora, 6h'],
    ],
  },
  // Written after the wording was settled.
  { needed: true, kind: other, said: [[P, 'não consegui confirmar pelo lembrete, apareceu isso']] },
  { needed: true, kind: place, said: [[P, 'posso estacionar aqui?']] },
  {
    needed: true,
    kind: other,
    said: [
      [A, 'Qual dos serviços você quer?'],
      [P, 'esse aqui'],
    ],
  },
  {
    needed: false,
    kind: other,
    said: [
      [A, 'Seu horário está confirmado.'],
      [P, 'show, até amanhã'],
    ],
  },
  {
    needed: false,
    kind: body,
    said: [
      [H, 'e a tatuagem nova?'],
      [P, 'ficou top irmão'],
    ],
  },
  {
    needed: false,
    kind: place,
    said: [
      [H, 'boa viagem!'],
      [P, 'valeu, já chegamos na serra'],
    ],
  },
];

const cases = process.argv.includes('--check') ? CHECK : TUNING;
if (!process.argv.includes('--yes')) {
  console.log(`${String(cases.length)} chamadas pagas ao Jev. Rode de novo com --yes.`);
  process.exit();
}
const provider = typeSafeJudge(z.string().min(1).parse(process.env.TYPESAFE_API_KEY));
let input = 0;
let wrong = 0;
for (const { needed, kind, said } of cases) {
  const lines = said.map(([author, text]) => ({ author, text }));
  const { answers, usage } = await judge(provider, {
    state: fileState(lines, [kind]),
    questions: FILE_QUESTIONS,
    timeoutMs: TIMEOUT_MS,
  });
  input += usage?.inputTokens ?? 0;
  const right = fileNeeded(answers) === needed;
  if (!right) wrong += 1;
  const score =
    answers.needed?.kind === JudgeKind.noul ? answers.needed.probability.toFixed(DIGITS) : 'nulo';
  const want = needed ? 'responde' : 'quieto  ';
  console.log(
    `${right ? 'ok  ' : 'ERRO'} ${score} ${want} ${kind} ${said.at(-1)?.[1] ?? '(vazia)'}`,
  );
}
console.log(`${String(cases.length - wrong)}/${String(cases.length)} certos`);
console.log(formatUsd(callCost(JEV_MODEL, { input, output: 0 }).microUsd));
