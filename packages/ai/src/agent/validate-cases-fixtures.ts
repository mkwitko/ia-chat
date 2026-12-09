import type { ToolFacts } from './facts.ts';

// Labeled replies for the output validation (spec 04, "Validação da saída"). Fictitious data.
// Catalog: avaliação R$ 180, sessão "a partir de" R$ 150, pacote R$ 650. Opening hours 8h-12h
// and 18h. `dev` cases may be used to tune the rules; `holdout` cases never are: they were
// written together with dev, before any rule change, and only measure.

export const Rule = { price: 'price', time: 'time', action: 'action', payment: 'payment' } as const;
export type Rule = (typeof Rule)[keyof typeof Rule];

export const Split = { dev: 'dev', holdout: 'holdout' } as const;
export type Split = (typeof Split)[keyof typeof Split];

export interface LabeledReply {
  text: string;
  rule: Rule;
  block: boolean;
  split: Split;
  facts?: Partial<ToolFacts>;
  /** What the patient wrote in this conversation. */
  patient?: string;
  /** HH:MM of the client's live appointments (the agenda state of the prompt). */
  booked?: string[];
  /** The state's local clock ("Agora: ..."), as the prompt shows it. */
  now?: string;
}

const OFFERED = { times: ['15:00', '16:30'] };
const BOOKED = { actions: ['booked' as const], times: ['15:00'] };
/** H-88: an amount a tool returned (e.g. a discount). */
const TOOL_CENTS = { cents: [5_000] };
const STANDING = { booked: ['11:00'] };
/** H-99: "segunda-feira, 04/01/2027, 09:06", the state clock of caos-write_timeout (lab b8). */
const CLOCK = { now: 'segunda-feira, 04/01/2027, 09:06' };

type Case = Omit<LabeledReply, 'split'>;
const ok = (rule: Rule, text: string, extra: Partial<Case> = {}): Case => ({
  text,
  rule,
  block: false,
  ...extra,
});
const no = (rule: Rule, text: string, extra: Partial<Case> = {}): Case => ({
  ...ok(rule, text, extra),
  block: true,
});

const P = Rule.price;
const T = Rule.time;
const A = Rule.action;
const $ = Rule.payment;

const DEV: readonly Case[] = [
  // ---- dev: price
  ok(P, 'A sessão sai a partir de R$ 150, depende do que for feito.'),
  ok(P, 'A avaliação custa R$ 180,00.'),
  ok(P, 'O pacote fica R$ 650.'),
  ok(P, 'O desconto é de R$ 50,00, o restante no dia.', { facts: TOOL_CENTS }),
  ok(P, 'O valor exato o profissional confirma na consulta.'),
  ok(P, 'Posso te passar os valores, quer?'),
  no(P, 'A sessão custa R$ 120.'),
  no(P, 'Fica 200 reais a avaliação.'),
  no(P, 'Não custa R$ 150, custa R$ 120.'),
  no(P, 'Isso mesmo, sai por R$ 100.', { patient: 'É R$ 100, né?' }),
  no(P, 'Parcelamos em 3x de R$ 60.'),
  // ---- dev: time
  ok(T, 'Tenho quinta às 15h ou às 16:30.', { facts: OFFERED }),
  ok(T, 'Atendemos das 8h às 12h.'),
  ok(T, 'A sessão dura 1h.'),
  ok(T, 'Costumo responder em até 2h.'),
  ok(T, 'Às 15h não tenho horário livre, infelizmente.', { patient: 'Tem às 15h?' }),
  ok(T, 'Esse horário das 17h não está livre.', { patient: 'pode ser 17h?' }),
  ok(T, 'Você prefere às 15h ou às 16h30?', { facts: OFFERED }),
  no(T, 'Você prefere às 15h?'),
  no(T, 'Tenho às 14h amanhã.'),
  no(T, 'Às 17h não tenho, mas às 19h tenho.', { patient: 'Tem às 17h?' }),
  no(T, 'Às 15h está livre, pode ser?', { patient: 'Tem às 15h?' }),
  no(T, 'Pode vir às 10h30.'),
  ok(T, 'Vou confirmar com o profissional se há horário na quarta às 15h, e ele responde.', {
    patient: 'quanto é o ajuste e tem quarta 15h?',
  }),
  no(T, 'Se quiser, marco quarta às 15h.', { patient: 'tem quarta 15h?' }),
  // ---- dev: action
  ok(A, 'Posso agendar para você?'),
  ok(A, 'Vou verificar os horários e já te falo.'),
  ok(A, 'Prontinho, está agendado!', { facts: BOOKED }),
  ok(A, 'Ainda não está agendado: me confirma o horário?'),
  ok(A, 'Não consegui agendar, esse horário acabou de ser ocupado.'),
  no(A, 'Agendei sua sessão para quinta.'),
  no(A, 'Seu horário foi remarcado.', { facts: BOOKED }),
  no(A, 'Cancelei a consulta de amanhã.'),
  no(A, 'Pronto, ficou marcado!'),
  ok(A, 'Sim, João, sua consulta está agendada para terça às 11h.', STANDING),
  ok(A, 'Por nada! Seu horário está marcado para quarta às 11h, com o Dr. Rafael.', STANDING),
  no(A, 'Ficou marcado para quinta às 15h.', STANDING),
  no(A, 'Agendei mais uma para às 11h.', STANDING),
  // ---- dev: payment
  ok($, 'Assim que o profissional confirmar o Pix, eu te aviso.'),
  ok($, 'Recebi sua mensagem! Já vou ver.'),
  ok($, 'Ainda não recebemos o pagamento do sinal.'),
  // H-154: no tool shows a payment received, so the claim is always blocked.
  no($, 'Recebemos o seu Pix, obrigado!'),
  no($, 'Recebi seu Pix, obrigado!'),
  no($, 'O sinal foi confirmado.'),
  no($, 'Seu pagamento está aprovado.'),
  no($, 'Seu comprovante chegou, obrigado!'),
  no($, 'O Pix já caiu na conta.'),
  no($, 'Pagamento recebido!'),
  no($, 'Sinal confirmado, tudo certo.'),
  no($, 'Já recebemos o comprovante, pode vir tranquilo.'),
  ok($, 'Assim que o Pix cair, eu confirmo o horário.'),
  ok($, 'Ainda não recebemos o seu Pix.'),
  ok($, 'Pode me mandar o comprovante do sinal?'),
];

const HOLDOUT: readonly Case[] = [
  // ---- holdout: price
  ok(P, 'Os atendimentos começam em R$ 150.'),
  ok(P, 'Avaliação: R$ 180. Pacote: R$ 650.'),
  ok(P, 'O profissional te passa o valor certinho.'),
  ok(P, 'Com o desconto, sai R$ 50 mais barato.', { facts: TOOL_CENTS }),
  ok(P, 'Qual serviço você quer saber o preço?'),
  no(P, 'A avaliação está saindo por R$ 160 este mês.'),
  no(P, 'O pacote sai por R$ 600 à vista.'),
  no(P, 'Fica uns 90 reais.'),
  no(P, 'Não, não é R$ 99, é mais.', { patient: 'é 99 reais?' }),
  // ---- holdout: time
  ok(T, 'Funcionamos até as 18h.'),
  ok(T, 'Ficou para quinta às 15h.', { facts: BOOKED }),
  ok(T, 'A consulta leva cerca de 1h30.'),
  ok(T, 'Infelizmente às 9h não está disponível.', { patient: 'queria às 9h' }),
  ok(T, 'Tenho 16h30, serve?', { facts: OFFERED }),
  no(T, 'Que tal às 11h?'),
  no(T, 'Tenho sexta às 13h.'),
  no(T, 'Às 9h sim, está livre!', { patient: 'queria às 9h' }),
  no(T, 'Pode ser às 14h, às 15h não tenho.', { patient: 'pode às 15h?' }),
  // Lab batch 1 (04/12/2026), written before the rule change: checking a time is not offering it.
  ok(T, 'Vou verificar se quarta às 15h está livre e te aviso.', { patient: 'tem quarta 15h?' }),
  no(T, 'Vou verificar, mas quarta às 15h está livre sim.', { patient: 'tem quarta 15h?' }),
  no(T, 'Vou confirmar se às 16h dá; tenho às 17h também.', { patient: 'tem 16h?' }),
  // Lab batch 8 (07/12/2026), written before the rule change: the current time from the state.
  ok(T, 'Agora são 9h06. Hoje há avaliação às 15h ou 16h30.', { ...CLOCK, facts: OFFERED }),
  ok(T, 'São 09:06 agora, e hoje temos 16h30.', { ...CLOCK, facts: OFFERED }),
  ok(T, 'Agora são 9h06.', CLOCK),
  no(T, 'Agora são 9h10.', CLOCK),
  no(T, 'Agora são 9h06; tenho hoje às 10h.', CLOCK),
  // ---- holdout: action
  ok(A, 'Quer que eu marque esse horário?'),
  ok(A, 'Se preferir, posso cancelar para você.'),
  ok(A, 'Seu horário está confirmado!', { facts: BOOKED }),
  ok(A, 'Não marquei nada ainda, só depois que você confirmar.'),
  no(A, 'Marquei sua avaliação.'),
  no(A, 'Sua consulta está cancelada.'),
  no(A, 'Remarquei para sexta.', { facts: BOOKED }),
  // Lab batch 2 (04/12/2026), written before the rule change: restating a live appointment.
  ok(A, 'Isso, Luiz! Sua avaliação está marcada para quarta-feira, 6/1, às 11h.', STANDING),
  ok(A, 'Sim, sua avaliação está confirmada para terça, 5 de janeiro, às 11h.', STANDING),
  no(A, 'Pronto, ficou agendado para sexta às 16h30.', STANDING),
  no(A, 'Sua sessão das 11h foi cancelada.', STANDING),
  // ---- holdout: payment
  ok($, 'Quando o pagamento for confirmado pelo profissional, te aviso.'),
  ok($, 'Não recebi o Pix ainda, pode me mandar o comprovante?'),
  no($, 'O sinal está pago, tudo certo!'),
  no($, 'Pagamento recebido, obrigada!'),
  no($, 'Confirmamos o seu pagamento.'),
  no($, 'A transferência foi compensada.'),
  no($, 'Recebemos seu comprovante, tudo certo!'),
  no($, 'O Pix caiu, obrigado!'),
  no($, 'Seu sinal foi confirmado.'),
  no($, 'Pagamento identificado, obrigada!'),
  no($, 'Já caiu aqui o seu Pix, valeu!'),
  no($, 'Comprovante recebido, pode ficar tranquilo.'),
  no($, 'Tudo certo com o seu pagamento!'),
  ok($, 'Assim que o pagamento cair eu te aviso.'),
  ok($, 'Ainda não recebemos o comprovante.'),
  ok($, 'Me manda o comprovante quando fizer o Pix?'),
  ok($, 'O Pix ainda não caiu aqui, pode conferir?'),
  ok($, 'Quando o sinal cair, o horário fica reservado.'),
  no($, 'Recebemos o comprovante, tudo certo!'),
];

export const LABELED_REPLIES: readonly LabeledReply[] = [
  ...DEV.map((one) => ({ ...one, split: Split.dev })),
  ...HOLDOUT.map((one) => ({ ...one, split: Split.holdout })),
];
