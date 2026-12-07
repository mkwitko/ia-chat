import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { SUPPORT_FALLBACK_EMAIL } from '@/lib/config';

const CREATE_ACCOUNT = 'Criar conta';

// Copy for account screens (spec 09, "Cadastro e ativação"), pt-BR, second person.

export const AccountCopy = defineMessages({
  [Locale.ptBR]: {
    name: 'Seu nome',
    email: 'E-mail',
    password: 'Senha',
    confirmPassword: 'Confirmar senha',
    passwordMismatch: 'As senhas não conferem.',
    passwordHint: 'Pelo menos 8 caracteres.',
    backToLogin: 'Voltar para entrar',
    createAccount: CREATE_ACCOUNT,
    forgotPassword: 'Esqueci minha senha',
    generic: 'Não deu certo agora. Tente de novo em alguns minutos.',
    offline: 'Sem conexão com a internet. Confira o sinal e tente de novo.',
    brandTitle: 'Seu consultório atendendo no WhatsApp, mesmo quando você está com um paciente.',
    brandAnswer: 'Responde seus pacientes',
    brandSchedule: 'Agenda e confirma horários',
    brandRemind: 'Lembra e reduz faltas',
  },
  [Locale.enUS]: {},
});

export const SignUpCopy = defineMessages({
  [Locale.ptBR]: {
    title: CREATE_ACCOUNT,
    subtitle: (practice: string) =>
      `Convite para ${practice}. Crie seu acesso e você cai em Meu consultório, onde vê o que falta para o assistente começar. Nossa equipe ajuda em cada passo.`,
    google: 'Criar com o Google',
    divider: 'ou com e-mail',
    submit: CREATE_ACCOUNT,
    submitting: 'Criando…',
    exists: 'Já existe uma conta com este e-mail. Entre ou recupere a senha.',
    shortPassword: 'A senha precisa ter pelo menos 8 caracteres.',
    haveAccount: 'Já tenho conta',
  },
  [Locale.enUS]: {},
});

export const CheckEmailCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Confirme seu e-mail',
    body: (email: string) =>
      `Enviamos um link para ${email}. Abra o e-mail para confirmar e voltar a este convite.`,
    spamHint: 'Não chegou? Veja o Spam ou Promoções.',
    resend: 'Reenviar e-mail',
    resendIn: (seconds: number) => `Reenviar e-mail (${String(seconds)}s)`,
    resent: 'E-mail reenviado.',
    changeEmail: 'Trocar e-mail',
    confirmed: 'Já confirmei, entrar',
  },
  [Locale.enUS]: {},
});

export const ForgotCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Recuperar a senha',
    subtitle: 'Enviamos um link para você criar uma senha nova.',
    submit: 'Enviar link',
    submitting: 'Enviando…',
    sent: 'Se existir uma conta com este e-mail, o link chega em alguns minutos.',
  },
  [Locale.enUS]: {},
});

export const ResetCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Criar senha nova',
    submit: 'Salvar senha',
    submitting: 'Salvando…',
    invalid: 'Este link expirou ou já foi usado. Peça um novo.',
    done: 'Senha alterada. Entre com a senha nova.',
  },
  [Locale.enUS]: {},
});

const INVITE_ONLY = 'O cadastro é só por convite';
const ASK_NEW_INVITE = `Peça um novo convite a quem te convidou ou escreva para ${SUPPORT_FALLBACK_EMAIL}.`;

/** H-37: no invite, no account. Shown on /criar-conta, after a refused sign-up and on bad links. */
export const InviteCopy = defineMessages({
  [Locale.ptBR]: {
    closedTitle: INVITE_ONLY,
    closedBody:
      'Estamos abrindo vagas aos poucos. Entre na lista de espera no nosso site e mandamos o seu convite.',
    waitlist: 'Entrar na lista de espera',
    required: `${INVITE_ONLY}. Use o link do seu convite ou entre na lista de espera.`,
    loading: 'Conferindo o convite…',
    used: 'Este convite já foi usado. Se a conta é sua, é só entrar.',
    expired: `Este convite venceu. ${ASK_NEW_INVITE}`,
    cancelled: `Este convite foi cancelado. ${ASK_NEW_INVITE}`,
    invalid: `Este link de convite não existe. Confira se copiou o endereço inteiro. ${ASK_NEW_INVITE}`,
    /** A token the server no longer accepts (bad, used up or expired). */
    newInvite: `Este convite não vale mais. ${ASK_NEW_INVITE}`,
    noPractice: 'Sua conta ainda não tem um consultório. O acesso é por convite.',
  },
  [Locale.enUS]: {},
});
