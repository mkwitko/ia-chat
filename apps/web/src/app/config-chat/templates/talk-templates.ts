import type { ChatOptions, TalkOption } from './templates-api';
import { listOf } from './template-model';
import { FieldKind, type Field, type Template } from './template-types';

// H-291: Conversas. A reply is a real WhatsApp message: the card shows its exact text.

const MAX_REPLY = 4_096;
const MAX_TALKS = 30;
const NO_TALK = 'Você ainda não tem conversas.';
const WAITING = ' · esperando você';

const choicesOf = (fits: (talk: TalkOption) => boolean) => (options: ChatOptions) =>
  options.talks
    .filter(fits)
    .map(({ id, title, waiting }) => ({ value: id, label: `${title}${waiting ? WAITING : ''}` }));
const everyone = () => true;
const theirs = ({ withYou, personal }: TalkOption) => !withYou && !personal;
const yours = ({ withYou, personal }: TalkOption) => withYou && !personal;
const notPersonal = ({ personal }: TalkOption) => !personal;
const emptyOf = (fits: (talk: TalkOption) => boolean, text: string) => (options: ChatOptions) =>
  options.talks.some(fits) ? undefined : text;

const several = (fits: (talk: TalkOption) => boolean): Field => ({
  id: 'talks',
  label: 'De quem?',
  kind: FieldKind.checks,
  max: MAX_TALKS,
  choices: choicesOf(fits),
});

const reply: Template = {
  id: 'talk-reply',
  label: 'Mandar uma mensagem',
  empty: emptyOf(everyone, NO_TALK),
  fields: [
    { id: 'talk', label: 'Para quem?', kind: FieldKind.select, choices: choicesOf(everyone) },
    {
      id: 'text',
      label: 'Mensagem',
      kind: FieldKind.long,
      hint: 'A conversa passa para você. O WhatsApp só entrega se a pessoa escreveu nas últimas 24 horas.',
      max: MAX_REPLY,
    },
  ],
  build: ({ talk, text = '' }) => [{ kind: 'talk_reply', conversationId: talk, text: text.trim() }],
};

const take: Template = {
  id: 'talk-take',
  label: 'Eu mesmo quero responder alguém',
  empty: emptyOf(theirs, 'Nenhuma conversa está com o assistente agora.'),
  fields: [several(theirs)],
  build: ({ talks }) =>
    listOf(talks).map((conversationId) => ({
      kind: 'talk_take',
      conversationId,
      personal: false,
    })),
};

const giveBack: Template = {
  id: 'talk-return',
  label: 'Devolver conversas ao assistente',
  empty: emptyOf(yours, 'Nenhuma conversa está com você agora.'),
  fields: [several(yours)],
  build: ({ talks }) =>
    listOf(talks).map((conversationId) => ({ kind: 'talk_return', conversationId })),
};

const personal: Template = {
  id: 'talk-personal',
  label: 'Marcar contato pessoal',
  empty: emptyOf(notPersonal, NO_TALK),
  fields: [{ ...several(notPersonal), hint: 'O assistente não responde contato pessoal.' }],
  build: ({ talks }) =>
    listOf(talks).map((conversationId) => ({
      kind: 'talk_take',
      conversationId,
      personal: true,
    })),
};

export const TALK_TEMPLATES: readonly Template[] = [reply, take, giveBack, personal];
