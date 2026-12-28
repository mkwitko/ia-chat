// Panel copy in pt-BR for "Horários começam a cada" (H-226).

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

export const SlotStepCopy = defineMessages({
  [Locale.ptBR]: {
    label: 'Horários começam a cada',
    hint: 'Define em que minutos o assistente e o link oferecem os horários. Com 30 min: 9h, 9h30, 10h…',
    followDuration: 'Seguir a duração do atendimento',
    minutes: (count: number) => `${String(count)} min`,
  },
  [Locale.enUS]: {},
});

export const NearVisitsCopy = defineMessages({
  [Locale.ptBR]: {
    label: 'Juntar com os horários já marcados',
    hint: 'O assistente oferece primeiro os horários colados em quem já está marcado, para você atender um cliente depois do outro. Se a pessoa pedir uma hora que está livre, ele marca nela.',
  },
  [Locale.enUS]: {},
});
