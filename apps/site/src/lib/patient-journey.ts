import { Feature, FEATURE_PLAN, PlanId } from '@app/core';
import { PLAN_NAMES } from './plans-view.ts';

// The patient's timeline on the landing: what the reception does before and after the booking.
// The plan of each step comes from FEATURE_PLAN (single source); what is not built yet is `soon`.

export interface JourneyStep {
  title: string;
  text: string;
  /** Plan that includes the step, when it is not in Essencial. */
  plan?: string | undefined;
  soon?: boolean;
}

const planOf = (feature: Feature): string | undefined => {
  const id = FEATURE_PLAN[feature];
  return id === PlanId.essencial ? undefined : PLAN_NAMES[id];
};

export const JOURNEY: readonly JourneyStep[] = [
  {
    title: 'Antes de marcar',
    text: 'Responde a qualquer hora, entende áudio, diz o preço do seu cadastro e mostra os horários reais.',
  },
  {
    title: 'Marcação',
    text: 'Marca no seu Google Agenda e confirma com a pessoa. Se for para outra pessoa, marca no nome dela.',
  },
  {
    title: 'Lembrete com botão de confirmar',
    text: 'Um toque confirma ou avisa que não vai. A falta vira aviso, não surpresa.',
    plan: planOf(Feature.reminderButtons),
  },
  {
    title: 'Horário cancelado, vaga preenchida',
    text: 'Quem estava na lista de espera recebe o horário que vagou.',
    plan: planOf(Feature.waitlist),
  },
  {
    title: 'Depois da consulta',
    text: 'Pede a avaliação e lembra o retorno de quem sumiu.',
    plan: planOf(Feature.reviewRequest),
  },
  {
    title: 'Você no comando, sempre',
    text: 'Aprova antes de enviar ou assume a conversa quando quiser. O assistente para.',
  },
  {
    title: 'Todo mês, a conta',
    text: '“Trouxe R$ X; sua mensalidade é R$ Y.”',
    soon: true,
  },
];
