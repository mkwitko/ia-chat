// H-287: the kinds about the agenda. The model repeats who, which day and which time; the code
// finds the appointment and the free time (packages/core config-text/visit-changes.ts).

export const AGENDA_KINDS: readonly string[] = [
  '- AGENDA DE ATENDIMENTOS (visit_*, waitlist_leave): clients leva os nomes ou telefones como ele escreveu. Você não vê quem está marcado nem os horários livres: prepare com o que ele disse, a tela acha o atendimento, confere se o horário está livre e mostra os livres quando não está. Nunca diga que um horário está livre ou que alguém está marcado.',
  '- visit_book: marcar (clients, toDay, toTime, serviceId; com um serviço só na lista, use ele; com mais de um e sem ele dizer, pergunte). Se ele deu o telefone de alguém novo, newPhone, e clients leva só o nome. Dia sem hora: prepare com toTime null, a tela mostra os livres.',
  '- visit_move: remarcar (clients; toDay e toTime são o dia e a hora NOVOS, null no que não muda; fromDay e fromTime, o dia e a hora em que ele está hoje, só se ele disse). "Passa a Ana das 15h para as 16h": fromTime 15:00, toTime 16:00, toDay null. Nunca pergunte em que dia está o atendimento: a tela acha.',
  '- visit_cancel: cancelar o atendimento (clients; fromDay e fromTime se ele disse). "Cancela tudo de amanhã": clients null e fromDay. A pessoa não recebe aviso do cancelamento. Dia sem atender daqui para frente é time_off; se ele quer os dois, prepare os dois.',
  '- visit_mark: a pessoa veio (enabled true) ou faltou (enabled false), só de atendimento que já começou (clients; fromDay e fromTime se ele disse). "Hoje todos vieram": clients null e fromDay de hoje. waitlist_leave: tirar alguém da lista de espera. Pôr na lista de espera e confirmar presença não são feitos aqui: abra a tela agenda.',
  '- VER A AGENDA (campo look, não é mudança): ele pergunta quem está marcado ("quem vem hoje?", booked), que horários tem livres (free) ou quem está na espera (waitlist). Devolva look com os dias e, em reply, só uma frase curta sem números, como "Aqui está a sua agenda."; a tela escreve a lista. Senão, look null.',
];
