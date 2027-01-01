import { UNANSWERED_DONE, UNANSWERED_TOOL_TEXT } from '@app/ai';
import { HandoffReason } from '@app/db';
import { tool } from 'ai';
import * as z from 'zod';
import { handoffCategory, handoffReason } from './handoff-reason.ts';
import type { Proposal } from './proposal.ts';

// Tools the conversation agent and the simulator share. The tenant comes from the caller's
// context, never from the model. The handoff only marks the intent (RF-35).

export const ToolName = {
  handoff: 'transferir_para_humano',
  unanswered: 'registrar_duvida_sem_resposta',
  rename: 'atualizar_nome_do_contato',
  email: 'registrar_email_do_contato',
  packages: 'consultar_saldo_de_pacotes',
  /** H-112: the discounts the owner registered; the only source of a discount the reply may state. */
  discounts: 'consultar_descontos',
  /** H-110: optional administrative pre-registration (full name, birth date, how they found us). */
  preregistration: 'registrar_cadastro_do_contato',
  /** JOR-03 (H-127): period, weekdays or service the patient said about himself; enumerated values. */
  preference: 'registrar_preferencia_do_paciente',
  /** H-210 (E): the Asaas payment link of the contact's charge; only with an approved account. */
  paymentLink: 'enviar_link_pagamento',
  /** H-301: not coming to a visit the system does not have (agreed straight with the professional). */
  absence: 'avisar_ausencia',
} as const;

export const AgendaToolName = {
  availability: 'consultar_horarios',
  book: 'agendar',
  reschedule: 'remarcar',
  cancel: 'cancelar',
  confirm: 'confirmar_presenca',
  list: 'listar_agendamentos_do_paciente',
  waitlist: 'entrar_lista_de_espera',
  /** H-83: the client's personal booking link, for more times than the offer shows. */
  bookingLink: 'enviar_link_agendamento',
} as const;

export const OK = { ok: true } as const;

/**
 * What the handoff really does (RF-35): the professional takes over this same WhatsApp
 * conversation. Saying so in the tool result lets the reply state it without inventing it,
 * and keeps the model from promising a deadline or another channel.
 */
export const HANDOFF_DONE = {
  ok: true,
  efeito:
    'O profissional assume esta mesma conversa no WhatsApp e responde por aqui quando puder. Não prometa prazo nem outro canal. Não faça mais perguntas nesta resposta, nem a da triagem. Se a pessoa já escolheu um horário oferecido que ainda não foi agendado e você sabe o nome, chame agendar antes de responder.',
} as const;

/** Free text the model writes is capped before it is stored (M-03). */
export const MAX_QUESTION_LENGTH = 300;

/** H-301: what the professional is told while the assistant goes on with the conversation. */
export const VisitNotice = {
  moved: 'visit_moved',
  absent: 'client_absent',
  arrived: 'client_arrived',
  /** H-302: inside, or rang and nobody came. */
  waiting: 'client_waiting',
  /** H-305: a photo or document came alone; nobody but the professional reads it. */
  file: 'client_file',
  /** H-310: says they paid; the professional checks it. */
  paid: 'client_paid',
} as const;
export type VisitNotice = (typeof VisitNotice)[keyof typeof VisitNotice];

export interface ToolEffects {
  handoff: boolean;
  /** H-306: set with `handoff`. */
  handoffReason?: HandoffReason;
  /** H-312: a seller's handoff was sent back once: a "no interest" answer then ends it there. */
  sellerSentBack?: boolean;
  /** H-301: a late move or an absence of this turn. */
  visitNotice?: VisitNotice;
  /** H-83: the booking link the tool made; the turn makes sure the reply carries it. */
  bookingLink?: string;
  /** H-210 (E): the payment link the tool returned; the turn makes sure the reply carries it. */
  paymentLink?: string;
  /** H-84, approve mode: what the effect tool would do; runs when the professional approves. */
  proposal?: Proposal;
  /**
   * H-119: the turn's first booking result (made or proposed); a second `agendar` gets it back.
   * H-122: a promise, set before the first await, so parallel calls cannot both book.
   */
  booking?: Promise<object | undefined>;
  /** H-248: what this turn wrote in the agenda, said in code; sent when the reply is blocked. */
  done?: string | undefined;
  /** H-164: `cancelar` was refused this turn for lack of a confirmation; the handoff waits for it. */
  cancelNeedsConfirmation?: boolean;
  /** H-307: a handoff over health was sent back once this turn; the second one goes through. */
  healthRechecked?: boolean;
  /** H-310: a handoff over a payment or a late absence was sent back once this turn. */
  handoffRechecked?: boolean;
}

/** H-307: "tem ajuste hoje? dor nas costas" went to the professional instead of getting times. */
export const HANDOFF_HEALTH_RECHECK = {
  erro: 'queixa_sem_transferir',
  instrucao:
    'Confira antes de passar a conversa. Se há sinal de urgência, chame esta ferramenta de novo agora com a categoria urgencia. Se a pessoa pediu para falar com o profissional ou pediu pela segunda vez orientação de saúde, chame de novo agora. Senão, contar uma dor ou queixa não é motivo para transferir: acolha em uma frase e siga o atendimento; se ela quer horário, consulte os horários e ofereça os mais próximos nesta resposta.',
} as const;

/** H-164: a cancel request that still has to be confirmed is no reason to hand off. */
export const HANDOFF_AFTER_CANCEL_ASK = {
  erro: 'cancelamento_aguarda_confirmacao',
  instrucao:
    'Não passe a conversa agora: um pedido de cancelamento dentro do prazo não é assunto para o profissional. Diga qual agendamento é (dia e hora) e pergunte se a pessoa confirma o cancelamento.',
} as const;

/** H-292: "8h para 9h" went to the professional over a deadline that had not passed. */
export const HANDOFF_BEFORE_MOVE = {
  erro: 'remarcacao_dentro_do_prazo',
  instrucao:
    'Não passe a conversa agora: ainda dá tempo de remarcar. Consulte os horários com remarcando, confirme o novo horário com a pessoa e chame remarcar.',
} as const;

/** H-301: somebody not coming is no reason to stop answering; the professional is told. */
export const HANDOFF_ABSENCE = {
  erro: 'ausencia_sem_transferir',
  instrucao:
    'Não passe a conversa. Chame avisar_ausencia (se ainda não chamou), consulte os horários e ofereça outros, na mesma resposta.',
} as const;

/** H-310: told by the turn itself; only a problem with the payment needs the professional. */
export const HANDOFF_PAID = {
  erro: 'pagamento_informado',
  instrucao:
    'O profissional já recebe um aviso de que a pessoa disse que pagou. Não passe a conversa só por isso: agradeça, diga que o profissional vai conferir, sem confirmar nem negar o pagamento, e siga o atendimento. Se há problema com o pagamento (valor errado, devolução, cobrança que a pessoa contesta), reclamação ou pedido de falar com uma pessoa, chame esta ferramenta de novo agora.',
} as const;

/** H-312: live, the model said no to a seller and passed the conversation on all the same. */
export const HANDOFF_SELLER = {
  erro: 'vendedor_nao_passa',
  instrucao:
    'O consultório escolheu não receber propostas de vendedor ou de outra empresa. Não passe a conversa: agradeça e diga em uma frase que não há interesse, sem dizer que alguém vê ou responde depois. Mas se é um amigo ou conhecido (favor, dinheiro, rifa, convite), se foi o profissional quem procurou essa pessoa ou empresa, ou se a mensagem é cobrança, entrega ou resposta a algo que ele pediu, chame esta ferramenta de novo agora, sem dizer que não há interesse.',
} as const;

/** H-310: too late to cancel, but the clinic still moves the visit. */
export const HANDOFF_OFFER_MOVE = {
  erro: 'ofereca_outro_horario',
  instrucao:
    'Não passe a conversa ainda: o prazo para cancelar passou, mas este agendamento ainda pode ser remarcado. Consulte os horários com remarcando (com remarcar_so_no_mesmo_dia, só no mesmo dia), diga que dá para trocar e ofereça os livres nesta resposta. Se a pessoa já disse que não quer outro horário, ou se nenhum servir, chame esta ferramenta de novo agora.',
} as const;

/** H-301: the person is at the door and the professional is told by the turn itself. */
export const HANDOFF_ON_ARRIVAL = {
  erro: 'pessoa_chegou',
  instrucao:
    'Não passe a conversa: o profissional já recebe um aviso da chegada. Responda agora como a pessoa entra (a orientação de chegada do perfil: campainha, portão, sala) e, se ajudar, o endereço, sem dizer que responde depois.',
} as const;

/** H-191: a handoff whose reason is a placeholder ("Não aplicável") was no real handoff: the model
 * called it by habit and then answered normally (live run 11/12). */
const PLACEHOLDER_REASON = /^\s*(?:n[ãa]o\s+aplic|n\/?a\b|nenhum|sem\s+motivo)/i;
export const HANDOFF_NO_REASON = {
  erro: 'transferencia_sem_motivo',
  instrucao:
    'Não há motivo para passar a conversa. Responda a pessoa normalmente, sem chamar esta ferramenta.',
} as const;

/** H-177: a code check on the handoff; an object back is the refusal (nothing is handed off). */
export type HandoffGuard = (motivo: string, reason: HandoffReason) => Promise<object | undefined>;

export function handoffTool(effects: ToolEffects, guard?: HandoffGuard) {
  return tool({
    description:
      'Passa a conversa para o profissional: pedido do paciente, reclamação, urgência ou assunto que você não resolve.',
    inputSchema: z.object({ motivo: z.string(), categoria: handoffCategory }),
    execute: async ({ motivo, categoria }): Promise<object> => {
      if (effects.cancelNeedsConfirmation) return HANDOFF_AFTER_CANCEL_ASK;
      if (PLACEHOLDER_REASON.test(motivo)) return HANDOFF_NO_REASON;
      const reason = handoffReason(categoria);
      const refusal = await guard?.(motivo, reason);
      if (refusal) return refusal;
      if (reason === HandoffReason.health && !effects.healthRechecked) {
        effects.healthRechecked = true;
        return HANDOFF_HEALTH_RECHECK;
      }
      effects.handoff = true;
      effects.handoffReason = reason;
      return HANDOFF_DONE;
    },
  });
}

/**
 * `record` stores the question (the worker) or does nothing (the simulator). H-79: it also hands
 * the conversation to the professional, the honest "não sei". H-294: an object back from `guard` is
 * the refusal (nothing recorded, nothing handed off).
 */
export function unansweredTool(
  record: (question: string) => Promise<unknown>,
  effects: ToolEffects,
  guard?: () => Promise<object | undefined>,
) {
  return tool({
    description: UNANSWERED_TOOL_TEXT,
    inputSchema: z.object({ pergunta: z.string().min(1).max(MAX_QUESTION_LENGTH) }),
    execute: async ({ pergunta }): Promise<object> => {
      const refusal = await guard?.();
      if (refusal) return refusal;
      await record(pergunta);
      effects.handoff = true;
      effects.handoffReason = HandoffReason.no_answer;
      return UNANSWERED_DONE;
    },
  });
}
