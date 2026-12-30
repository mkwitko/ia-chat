import { VisitNotice } from '@app/agent';
import { listUpcoming, readOnly } from '@app/db';
import { tool } from 'ai';
import * as z from 'zod';
import type { ToolContext } from './tools.ts';

// H-301 (pilot, 30/12/2026): "hoje não consigo ir" about a visit agreed straight with the
// professional. There is nothing to cancel here: they are told, and the assistant offers times.

const HAS_BOOKING = {
  erro: 'tem_agendamento',
  instrucao: 'A pessoa tem agendamento no sistema: siga a regra de cancelar ou remarcar.',
} as const;
const TOLD = {
  ok: true,
  efeito:
    'O profissional recebe um aviso de que a pessoa não vem. Não diga que cancelou. Nesta mesma resposta, acolha em poucas palavras, diga que vai avisar o profissional e ofereça outros horários com consultar_horarios, a partir do dia que ela disse que pode. Se ela não quiser marcar agora, só fique à disposição.',
} as const;

/**
 * "não vai conseguir vir", "não poderá comparecer", "vai faltar": a handoff reason about absence.
 * Never a symptom: "falta de ar", "ausência de sensibilidade", "não consegue ir ao banheiro".
 */
const ABSENCE_REASON =
  /\bausencia\b(?! de\b)|\bfaltar(?:a)?\b|\bnao (?:\w+ ){0,2}(?:ir|vir|vira|vem|comparecer|comparecera)\b(?! ao banheiro)/;
export const isAbsenceReason = (reason: string): boolean => ABSENCE_REASON.test(reason);

export function absenceTool(context: ToolContext) {
  const { db, tenantId, contactId, now, effects } = context;
  return tool({
    description:
      'Avisa o profissional que a pessoa não vem a um atendimento que não está no sistema (listar_agendamentos_do_paciente veio vazia). Não transfere a conversa.',
    inputSchema: z.object({}),
    execute: async () => {
      const upcoming = await listUpcoming(readOnly(db), { tenantId, contactId, now });
      if (upcoming.length > 0) return HAS_BOOKING;
      effects.visitNotice = VisitNotice.absent;
      return TOLD;
    },
  });
}
