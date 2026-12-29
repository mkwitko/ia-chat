import type { ChatOptions } from './templates-api';
import { chosen } from './setting-fields';
import { FieldKind, type Field, type Template, type Values } from './template-types';

// H-291: the questions clients ask and what the assistant answers.

const MAX_QUESTION = 300;
const MAX_ANSWER = 2_000;
const NO_FAQ = 'Você ainda não tem pergunta cadastrada. Use "Ensinar uma resposta".';
const NONE_WAITING = 'Nenhuma pergunta de cliente ficou sem resposta.';

const WHICH = 'Qual pergunta?';
const ANSWER: Field = { id: 'answer', label: 'Resposta', kind: FieldKind.long, max: MAX_ANSWER };
const FAQ: Field = {
  id: 'faq',
  label: WHICH,
  kind: FieldKind.select,
  choices: ({ faqs }) => faqs.map(({ id, question }) => ({ value: id, label: question })),
};
const faqOf = ({ faqs }: ChatOptions, { faq }: Values) => faqs.find((one) => one.id === faq);
const noFaq = ({ faqs }: ChatOptions) => (faqs.length > 0 ? undefined : NO_FAQ);

const teach: Template = {
  id: 'faq-add',
  label: 'Ensinar uma resposta',
  fields: [
    {
      id: 'question',
      label: 'Quando perguntarem',
      hint: 'Ex.: Tem estacionamento?',
      kind: FieldKind.text,
      max: MAX_QUESTION,
    },
    ANSWER,
  ],
  build: ({ question = '', answer = '' }) => [
    { kind: 'faq_add', question: question.trim(), answer: answer.trim() },
  ],
};

const settle: Template = {
  id: 'faq-unanswered',
  label: 'Responder o que ele não soube',
  empty: ({ unanswered }) => (unanswered.length > 0 ? undefined : NONE_WAITING),
  fields: [
    {
      id: 'pending',
      label: WHICH,
      kind: FieldKind.select,
      choices: ({ unanswered }) =>
        unanswered.map(({ id, question }) => ({ value: id, label: question })),
    },
    { ...ANSWER, when: chosen('pending') },
  ],
  build: ({ pending, answer = '' }, { unanswered }) => {
    const found = unanswered.find((one) => one.id === pending);
    if (!found) return [];
    const { question, ids } = found;
    return [{ kind: 'faq_add', question, answer: answer.trim(), pendingIds: ids }];
  },
};

const change: Template = {
  id: 'faq-edit',
  label: 'Mudar uma resposta',
  empty: noFaq,
  fields: [
    FAQ,
    {
      ...ANSWER,
      when: chosen('faq'),
      start: (options, values) => faqOf(options, values)?.answer ?? '',
    },
  ],
  build: ({ faq, answer = '' }) => [{ kind: 'faq_edit', knowledgeId: faq, answer: answer.trim() }],
};

const remove: Template = {
  id: 'faq-remove',
  label: 'Tirar uma pergunta',
  empty: noFaq,
  fields: [FAQ],
  build: ({ faq }) => [{ kind: 'remove', what: 'faq', target: faq }],
};

export const FAQ_TEMPLATES: readonly Template[] = [teach, settle, change, remove];
