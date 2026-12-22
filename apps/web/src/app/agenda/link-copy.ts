// Panel copy in pt-BR for linking a Google event to a patient (H-224; RN-56).

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

const ACTION = 'Ligar a paciente';

export const LinkCopy = defineMessages({
  [Locale.ptBR]: {
    action: ACTION,
    title: 'Ligar este horário a um paciente',
    body: 'Vira um atendimento do paciente: ele recebe os lembretes, pode confirmar, e o assistente consegue remarcar ou cancelar. O evento continua no seu Google Agenda.',
    suggested: 'Paciente',
    other: 'Escolher outro paciente',
    confirm: ACTION,
    back: 'Voltar',
    done: 'Pronto. Agora é um atendimento do paciente.',
  },
  [Locale.enUS]: {},
});
