import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { PreregField } from './prereg-api';

// H-110: "Cadastro do paciente novo". pt-BR, for the professional.

export const PreregCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Cadastro do paciente novo',
    intro:
      'Depois que um paciente novo marca, o assistente pergunta uma vez, numa frase curta, o que você escolher abaixo. O paciente pode pular.',
    switchLabel: 'Pedir o cadastro ao paciente novo',
    switchHint: 'Desligado, o assistente não pergunta nada disso.',
    fieldsHeading: 'O que ele pergunta',
    fields: {
      [PreregField.fullName]: {
        label: 'Nome completo',
        hint: 'Só se ele ainda souber apenas o primeiro nome.',
      },
      [PreregField.birthDate]: {
        label: 'Data de nascimento',
        hint: 'Fica na ficha do cliente, como data.',
      },
      [PreregField.heardFrom]: {
        label: 'Como conheceu o consultório',
        hint: 'Indicação, Instagram, Google, passou na frente ou outro. Aparece em Resultados.',
      },
    },
    privacyNote:
      'São só dados de cadastro. O assistente nunca pergunta queixa, dor ou histórico de saúde, e nada disso vai para relatório ou registro técnico.',
    notInPlan: 'Disponível no plano Consultório ou acima.',
    seePlans: 'Ver planos',
    summaryOff: 'Desligado · nome, nascimento e como conheceu o consultório',
    summaryOn: (count: number) =>
      `Ligado · ${String(count)} ${count === 1 ? 'campo' : 'campos'} depois do 1º agendamento`,
  },
  [Locale.enUS]: {},
});
