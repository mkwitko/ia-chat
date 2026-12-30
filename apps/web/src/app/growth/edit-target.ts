/** Which detail the hub opens in place (`?editar=`). */
export const EDIT_PARAM = 'editar';
/** H-212: with `editar=texto`, which message's text is edited (`?tipo=reminder`). */
export const KIND_PARAM = 'tipo';
export const EditTarget = {
  followUp: 'retomar',
  review: 'avaliacao',
  reminders: 'lembretes',
  returnAlert: 'voltar',
  text: 'texto',
  /** H-293: one message with everything about it (`?tipo=reminder`). */
  message: 'mensagem',
} as const;
export type EditTarget = (typeof EditTarget)[keyof typeof EditTarget];
