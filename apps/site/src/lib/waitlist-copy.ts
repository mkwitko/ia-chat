// Invite form (scripts/waitlist.ts): the e-mail check and every message the form can show.

/** Something before the @, and a domain with a dot and an ending: "nome@exemplo.com.br". */
const COMPLETE_EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/;

export function isCompleteEmail(value: string): boolean {
  return COMPLETE_EMAIL.test(value.trim());
}

export const WAITLIST_MESSAGES = {
  sending: 'Enviando...',
  emailMissing: 'Escreva o seu e-mail para receber o convite.',
  emailInvalid: 'Esse e-mail parece incompleto. Confira o @ e o final, como nome@exemplo.com.br.',
  /** The security check did not load (or never got a token): e-mail is the way in. */
  check:
    'Não conseguimos carregar a verificação de segurança. Espere um instante e envie de novo, ou peça o convite por e-mail.',
  invalid: 'Não conseguimos validar o envio. Confira o e-mail e envie de novo.',
  tooMany: 'Muitas tentativas seguidas. Espere um minuto e envie de novo.',
  failed: 'Sem conexão com o nosso servidor agora. Confira a internet e envie de novo.',
} as const;
