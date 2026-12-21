// Panel copy in pt-BR for the agenda (RN-56): second person, no software jargon.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

const DAY_LABEL = 'Dia';

export const AgendaCopy = defineMessages({
  [Locale.ptBR]: {
    loadFailed: 'Não conseguimos carregar a agenda. Confira a conexão e tente de novo.',
    retry: 'Tentar de novo',
    today: 'Hoje',
    previous: 'Anterior',
    next: 'Próximo',
    viewLabel: 'Visão da agenda',
    day: DAY_LABEL,
    week: 'Semana',
    newBooking: 'Novo agendamento',
    settings: 'Mudar horários de atendimento e folgas',
    hint: 'Aqui ficam os seus atendimentos. Toque em um para remarcar ou cancelar. Para marcar alguém, use “Novo agendamento”.',
    emptyDay: {
      title: 'Nenhum atendimento neste dia',
      body: 'Quando o assistente marcar uma consulta, ela aparece aqui. Você também pode marcar um paciente agora.',
    },
    emptyWeek: 'Nada marcado neste dia.',
    googleBusy: 'Ocupado no Google Agenda',
    busyShort: 'Ocupado',
    fromGoogle: 'Da sua agenda do Google. Para mudar, use o Google Agenda.',
    refresh: 'Atualizar a agenda',
    weekGrid: 'Semana em horários',
    toMark: (count: number) => (count === 1 ? '1 a marcar' : `${String(count)} a marcar`),
    bookOn: (day: string) => `Novo agendamento em ${day}`,
    openDay: (day: string) => `Abrir ${day}`,
    now: 'Agora',
    busyUntil: (time: string) => `até ${time}`,
    weekStrip: 'Escolha o dia',
    dayCount: (day: string, count: number) => {
      if (count === 0) return `${day}: nada marcado`;
      return count === 1 ? `${day}: 1 atendimento` : `${day}: ${String(count)} atendimentos`;
    },
    noPatient: 'Paciente sem nome',
    byAssistant: 'Marcado pelo assistente',
    byYou: 'Marcado por você',
    byLink: 'Marcado pelo cliente no link',
    notSynced: 'Não sincronizado com o Google',
    vacation: 'Férias',
    block: 'Bloqueado',
    reschedule: 'Remarcar',
    cancel: 'Cancelar consulta',
    cancelled: 'Atendimento cancelado.',
    rescheduled: 'Atendimento remarcado.',
    booked: 'Atendimento marcado.',
    failed: 'Não conseguimos concluir. Tente de novo em instantes.',
    /** H-131: the panel may book over a waitlist offer, after this. */
    held: {
      title: 'Este horário está guardado para um cliente da lista de espera',
      body: 'O assistente ofereceu esta vaga a ele há pouco e ela fica guardada por até 30 minutos. Se você marcar agora, ele perde a vaga.',
      confirm: 'Marcar mesmo assim',
    },
    errors: {
      slot_taken: 'Esse horário acabou de ser ocupado. Escolha outro.',
      horario_indisponivel: 'Esse horário está fora da sua disponibilidade. Escolha outro.',
      limite_de_agendamentos: 'Esse paciente já tem o máximo de agendamentos futuros.',
      servico_nao_encontrado: 'Escolha um serviço da lista.',
      sem_profissional: 'Cadastre o profissional antes de agendar.',
      profissional_nao_encontrado: 'Esse profissional não faz este serviço. Escolha outro horário.',
      agenda_externa_indisponivel:
        'Não conseguimos consultar o seu Google Agenda agora. Nada foi marcado. Tente de novo ou reconecte em Disponibilidade.',
      agendamento_nao_sincronizado:
        'O horário ficou reservado aqui, mas o Google Agenda não aceitou o evento. Tente marcar de novo para completar.',
    },
  },
  [Locale.enUS]: {},
});

export const BookingCopy = defineMessages({
  [Locale.ptBR]: {
    titleNew: AgendaCopy.newBooking,
    titleMove: 'Remarcar atendimento',
    patient: 'Paciente',
    search: 'Buscar por nome ou telefone',
    noMatch: 'Ninguém encontrado. Cadastre como novo paciente.',
    newPatient: 'Novo paciente',
    existingPatient: 'Escolher paciente existente',
    name: 'Nome',
    phone: 'Telefone com DDD',
    phonePlaceholder: '(11) 91234-5678',
    phoneHint: 'É por ele que o assistente reconhece o paciente no WhatsApp.',
    service: 'Serviço',
    servicePlaceholder: 'Escolha o serviço',
    noServices: 'Você ainda não cadastrou nenhum serviço. Cadastre um para poder agendar.',
    addService: 'Cadastrar serviço',
    minutes: (value: number) => `${String(value)} min`,
    pickService: 'Escolha o serviço para ver os horários.',
    day: DAY_LABEL,
    dayFree: (day: string, count: number) => {
      if (count === 0) return `${day}: sem horários livres`;
      return count === 1 ? `${day}: 1 horário livre` : `${day}: ${String(count)} horários livres`;
    },
    freeShort: (count: number) => (count === 1 ? '1 livre' : `${String(count)} livres`),
    noDaysAhead: 'Sem horários livres nos próximos 14 dias. Confira seus horários de atendimento.',
    slots: 'Horário',
    periods: { morning: 'Manhã', afternoon: 'Tarde', evening: 'Noite' },
    noSlots: 'Sem horários livres neste dia.',
    goToDay: (day: string) => `Ver ${day}`,
    summary: (day: string, time: string) => `${day}, às ${time}`,
    pickSlot: 'Escolha um horário.',
    loadingSlots: 'Buscando horários…',
    slotsFailed: 'Não conseguimos buscar os horários.',
    submit: 'Marcar',
    submitMove: 'Remarcar',
    submitting: 'Salvando…',
    close: 'Fechar',
  },
  [Locale.enUS]: {},
});

export const AvailabilityCopy = defineMessages({
  [Locale.ptBR]: {
    loadFailed: 'Não conseguimos carregar. Confira a conexão e tente de novo.',
    rulesHeading: 'Horários de atendimento',
    rulesIntro:
      'Os horários em que você atende por semana. O assistente só oferece o que está aqui.',
    weekdays: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'],
    closed: 'Não atende',
    weekdaysShort: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    nowLabel: (summary: string) => `Como está agora: ${summary}.`,
    afterSave: (summary: string) => `Depois de salvar: ${summary}. Ainda não foi salvo.`,
    dayByDayTitle: 'Dia a dia',
    stateOpen: 'Atende',
    stateOnRequest: 'Sob consulta',
    stateClosed: 'Fechado',
    onRequestHint:
      'Nesse dia o assistente não oferece horário: diz que você combina e passa a conversa para você.',
    pause: 'Pausa para almoço',
    simplify: 'Simplificar',
    manyWindows: (windows: string[]) =>
      `Este dia tem ${String(windows.length)} horários: ${windows.join(', ')}. Para editar aqui, toque em Simplificar (vira um só, do primeiro início ao último fim) ou feche o dia.`,
    mondayToWorkdays: 'Usar o horário de segunda em todos os dias úteis',
    from: 'Das',
    to: 'Às',
    toShort: 'às',
    invalidWindows:
      'Confira os horários: o fim precisa vir depois do início e a pausa precisa ficar dentro do dia.',
    summaryHeading: 'Resumo da agenda de amanhã',
    summaryIntro:
      'Todo dia você recebe uma notificação com quantos atendimentos tem no dia seguinte.',
    summaryTime: 'Horário da notificação',
    dailyHeading: 'Resumo do dia de manhã',
    dailyIntro:
      'Toda manhã você recebe um aviso com os atendimentos de hoje, conversas esperando você e atendimentos de ontem para marcar. Só números, sem nomes.',
    offHeading: 'Bloqueios e férias',
    offIntro:
      'Feriados, compromissos e viagens. O assistente não oferece horários nesses períodos.',
    offEmpty: 'Nenhum bloqueio nem férias à vista.',
    addOff: 'Adicionar bloqueio ou férias',
    kind: 'Tipo',
    kindBlock: 'Bloqueio',
    kindVacation: 'Férias',
    fromDay: 'Primeiro dia',
    toDay: 'Último dia',
    fromTime: 'A partir de (opcional)',
    toTime: 'Até (opcional)',
    timesHint: 'Deixe em branco para bloquear os dias inteiros.',
    vacationHint:
      'Em férias o assistente avisa os pacientes da data em que você volta. A data vem daqui, ele não inventa.',
    reason: 'Motivo (só você vê)',
    reasonPlaceholder: 'Feriado, congresso…',
    removed: 'Período removido. Os horários voltam a ser oferecidos.',
    conflicts: (count: number) =>
      count === 1
        ? 'Atenção: 1 atendimento já marcado cai neste período. Ele não foi cancelado.'
        : `Atenção: ${String(count)} atendimentos já marcados caem neste período. Eles não foram cancelados.`,
    range: (from: string, to: string) => (from === to ? from : `${from} a ${to}`),
  },
  [Locale.enUS]: {},
});
