// Prompt lines of the turn state that say what this conversation already did (prompt.ts).

export const HANDED_BACK =
  'A conversa estava com o profissional e ele a devolveu para você. O que você disse antes sobre o profissional responder não vale mais: não repita isso; atenda a mensagem com as ferramentas, como numa conversa nova. Transfira só se esta mensagem trouxer, pelas regras, um motivo para isso.';

export const EMAIL_ASKED =
  'Você já perguntou o e-mail nesta conversa: não pergunte de novo, nem ao confirmar outro agendamento.';

export const NAME_ASKED =
  'Você já pediu o nome completo nesta conversa: não peça de novo; use o nome que a pessoa deu (ou o do contato) e, quando ela escolher um horário, chame agendar com ele.';
