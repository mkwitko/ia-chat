// H-303: the notices to the professional that they may turn off, in groups. What leaves somebody
// without an answer (urgency, handoff, client at the door, draft) or stops the account is not here:
// it always goes out.

export const NoticeGroup = {
  doorAgain: 'door_again',
  handoffAgain: 'handoff_again',
  arrived: 'arrived',
  agenda: 'agenda',
  unhappy: 'unhappy',
  personal: 'personal',
  notSent: 'not_sent',
} as const;
export type NoticeGroup = (typeof NoticeGroup)[keyof typeof NoticeGroup];
export const NOTICE_GROUPS = Object.values(NoticeGroup);

/** For the settings chat; the panel has its own copy with the details. */
export const NOTICE_GROUP_LABEL: Readonly<Record<NoticeGroup, string>> = {
  [NoticeGroup.doorAgain]: 'cliente na porta: avisar de novo em 3 minutos',
  [NoticeGroup.handoffAgain]: 'conversa sem resposta: lembrar em 15 minutos e em 2 horas',
  [NoticeGroup.arrived]: 'cliente chegou',
  [NoticeGroup.agenda]: 'mudanças na agenda feitas pela conversa',
  [NoticeGroup.unhappy]: 'cliente insatisfeito',
  [NoticeGroup.personal]: 'parece contato pessoal',
  [NoticeGroup.notSent]: 'mensagem automática que não pôde sair',
};
