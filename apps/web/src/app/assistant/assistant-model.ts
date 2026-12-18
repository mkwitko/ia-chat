import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { TopicStatus, type TopicSummary } from '../clinic/clinic-model';
import { Trigger } from './anamnesis-api';
import { AssistantCopy } from './assistant-copy';
import { Autonomy, type IdentityMode } from './settings-api';

// The values of the "Assistente" summary, in plain words (owner, 26/11/2026).

export const AssistantSummaryCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Assistente',
    intro: 'Como o assistente conversa com os pacientes e o que ele sabe responder.',
    howHeading: 'Como ele responde',
    whatHeading: 'O que ele sabe e envia',
    abilitiesHeading: 'O que ele entende',
    advancedSummary: 'Avançado',
    autonomy: 'Quanto o assistente faz sozinho',
    identity: 'Como ele se apresenta',
    autonomyAndIdentity: 'Como ele atende',
    playbook: 'Roteiro de atendimento',
    playbookReady: 'Ainda no roteiro pronto da sua área',
    playbookSteps: (count: number) =>
      count === 1 ? '1 passo no roteiro' : `${String(count)} passos no roteiro`,
    playbookOff: 'Nenhum passo ligado',
    anamnesis: 'Anamnese',
    anamnesisOff: 'Desligada · perguntas para o cliente responder antes da 1ª consulta',
    anamnesisAuto: (count: number) =>
      `${String(count)} ${count === 1 ? 'pergunta' : 'perguntas'} · enviadas depois do 1º agendamento`,
    anamnesisLink: (count: number) =>
      `${String(count)} ${count === 1 ? 'pergunta' : 'perguntas'} · só quando você mandar o link`,
    tone: 'Jeito de escrever',
    knowledge: 'O que ele sabe responder',
    messages: 'Mensagens automáticas',
    test: 'Testar o assistente',
    testHint: 'Converse com ele como se fosse um paciente. Nada é enviado.',
    toneDone: 'Escreve do seu jeito',
    // H-77: the import is hard to find; the row says where it is.
    toneDefault: 'Ainda no jeito padrão · importe conversas do WhatsApp para ele aprender',
    answers: (count: number) => (count === 1 ? '1 resposta' : `${String(count)} respostas`),
    waiting: (count: number) =>
      count === 1 ? '1 pergunta esperando você' : `${String(count)} perguntas esperando você`,
    followUpOn: 'Lembrar quem parou de responder: ligado',
    reviewOn: 'Pedir avaliação no Google: ligado',
    allOff: 'Nenhuma ligada',
    join: ' · ',
  },
  [Locale.enUS]: {},
});

const Copy = AssistantSummaryCopy;
const labelOf = <T extends string>(list: readonly { value: T; label: string }[], value: T) =>
  list.find((choice) => choice.value === value)?.label ?? '';

/** "Desligado" asks for attention: patients get only the away message. */
export function autonomySummary(autonomy: Autonomy): TopicSummary {
  return {
    value: labelOf(AssistantCopy.autonomy, autonomy),
    status: autonomy === Autonomy.off ? TopicStatus.todo : TopicStatus.done,
  };
}

export function identitySummary(mode: IdentityMode): TopicSummary {
  return { value: labelOf(AssistantCopy.identity, mode), status: TopicStatus.done };
}

export function toneSummary(set: boolean): TopicSummary {
  return set
    ? { value: Copy.toneDone, status: TopicStatus.done }
    : { value: Copy.toneDefault, status: TopicStatus.optional };
}

/** H-77: no saved roteiro yet means the area's ready one is offered (and nothing is in the prompt). */
export function playbookSummary(steps: readonly { enabled: boolean }[] | null): TopicSummary {
  if (!steps) return { value: Copy.playbookReady, status: TopicStatus.optional };
  const on = steps.filter((step) => step.enabled).length;
  if (on === 0) return { value: Copy.playbookOff, status: TopicStatus.optional };
  return { value: Copy.playbookSteps(on), status: TopicStatus.done };
}

/** H-81: off by default, so "Opcional"; on, how many questions and when they go. */
export function anamnesisSummary(view: {
  enabled: boolean;
  trigger: string;
  questions: readonly { enabled: boolean }[] | null;
}): TopicSummary {
  const on = (view.questions ?? []).filter((question) => question.enabled).length;
  if (!view.enabled || on === 0) return { value: Copy.anamnesisOff, status: TopicStatus.optional };
  const value = view.trigger === Trigger.linkOnly ? Copy.anamnesisLink(on) : Copy.anamnesisAuto(on);
  return { value, status: TopicStatus.done };
}

/** Questions the assistant could not answer are the owner's to-do. */
export function knowledgeSummary(answers: number, waiting: number): TopicSummary {
  const parts = [Copy.answers(answers), ...(waiting ? [Copy.waiting(waiting)] : [])];
  return {
    value: parts.join(Copy.join),
    status: waiting ? TopicStatus.todo : TopicStatus.done,
  };
}

export function messagesSummary(followUp: boolean, review: boolean): TopicSummary {
  const on = [...(followUp ? [Copy.followUpOn] : []), ...(review ? [Copy.reviewOn] : [])];
  if (on.length === 0) return { value: Copy.allOff, status: TopicStatus.optional };
  return { value: on.join(Copy.join), status: TopicStatus.done };
}
