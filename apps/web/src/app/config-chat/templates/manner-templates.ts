import { FAQ_TEMPLATES } from './faq-templates';
import { RULE_TEMPLATES } from './rule-templates';
import {
  changedSettings,
  setting,
  settingChecks,
  settingField,
  settingsTemplate,
  settingText,
} from './setting-fields';
import { FieldKind, type Field, type Template, type TypedChange } from './template-types';

// H-291: Jeito de atender.

const MAX_NAME = 80;
const MAX_ASSISTANT_NAME = 40;
const MAX_GREETING = 120;
const MAX_WORD = 60;
const MAX_EXAMPLE = 500;
const UNSIGNED = 'unsigned';
const NO_SIGNATURE = 'none';
const NEVER = 'never';
const UNSET = '';
const RESUME = 'resumeAfter';
const tone = (field: string, value: string): TypedChange => ({ kind: 'tone', field, value });

const autonomy = settingsTemplate({
  id: 'autonomy',
  label: 'Escolher se ele responde sozinho',
  fields: [settingField('autonomy', 'O assistente')],
});
const identity = settingsTemplate({
  id: 'identity',
  label: 'Mudar como ele se apresenta',
  fields: [
    settingField('identityMode', 'Ele fala'),
    settingText('assistantName', 'Nome do assistente', {
      optional: false,
      max: MAX_ASSISTANT_NAME,
    }),
    settingText('professionalName', 'Seu nome, como ele fala', {
      optional: false,
      max: MAX_NAME,
    }),
  ],
});

const toneField = (id: string, label: string): Field => ({
  id,
  label,
  kind: FieldKind.select,
  start: (options) => options.tone[id] ?? '',
  choices: ({ choices }) => choices[id] ?? [],
});
const STYLE = [
  toneField('formality', 'Jeito de falar'),
  toneField('length', 'Tamanho das respostas'),
  toneField('emoji', 'Emojis'),
  toneField('bookingInvite', 'Quando oferecer horários'),
  toneField('outsideHours', 'Fora do horário'),
];
const style: Template = {
  id: 'tone-style',
  label: 'Mudar o jeito de falar',
  fields: STYLE,
  build: (values, options) =>
    STYLE.filter(({ id }) => values[id] !== options.tone[id]).map(({ id }) =>
      tone(id, values[id] ?? ''),
    ),
};

const greetings: Template = {
  id: 'tone-greetings',
  label: 'Mudar cumprimento, despedida ou assinatura',
  fields: [
    {
      id: 'part',
      label: 'O que mudar?',
      kind: FieldKind.select,
      choices: ({ tone: now }) => [
        { value: 'greeting', label: 'Cumprimento' },
        { value: 'farewell', label: 'Despedida' },
        { value: 'signature', label: 'Assinatura no fim da mensagem' },
        ...(now.signature ? [{ value: UNSIGNED, label: 'Parar de assinar' }] : []),
      ],
    },
    {
      id: 'text',
      label: 'Texto',
      kind: FieldKind.text,
      max: MAX_GREETING,
      when: (_, { part }) => Boolean(part) && part !== UNSIGNED,
      start: ({ tone: now }, { part = '' }) => now[part] ?? '',
    },
  ],
  build: ({ part = '', text = '' }) => [
    part === UNSIGNED ? tone('signature', NO_SIGNATURE) : tone(part, text.trim()),
  ],
};

const word: Template = {
  id: 'never-word',
  label: 'Proibir uma palavra',
  fields: [
    { id: 'word', label: 'Que palavra ele nunca usa?', kind: FieldKind.text, max: MAX_WORD },
  ],
  problem: ({ word: said = '' }, { neverWords }) =>
    neverWords.includes(said.trim()) ? 'Essa palavra já está proibida.' : undefined,
  build: ({ word: said = '' }) => [tone('neverWord', said.trim())],
};
const example: Template = {
  id: 'tone-example',
  label: 'Mostrar como eu escrevo',
  fields: [
    {
      id: 'example',
      label: 'Uma mensagem sua',
      hint: 'Cole uma mensagem que você mandaria, sem nome nem dado de cliente.',
      kind: FieldKind.long,
      max: MAX_EXAMPLE,
    },
  ],
  build: ({ example: said = '' }) => [tone('example', said.trim())],
};

/** H-312. */
const MAX_OUTSIDE = 300;
const outside = settingsTemplate({
  id: 'outside-matters',
  label: 'O que fazer com assunto pessoal e vendedor',
  fields: [
    settingField('personalMatters', 'Pedido pessoal (favor, dinheiro, convite)'),
    settingField('salesOffers', 'Vendedor ou outra empresa'),
    settingText('outsideText', 'O que dizer, do seu jeito (opcional)', {
      kind: FieldKind.long,
      max: MAX_OUTSIDE,
    }),
  ],
});

const asked = settingsTemplate({
  id: 'preregistration',
  label: 'O que perguntar a quem é novo',
  fields: [settingChecks('preregistration', 'Ele pergunta')],
});

const TIMES = [
  { value: '30', label: 'Depois de 30 minutos' },
  { value: '60', label: 'Depois de 1 hora' },
  { value: '120', label: 'Depois de 2 horas' },
  { value: '720', label: 'Depois de 12 horas' },
  { value: '1440', label: 'Depois de 24 horas' },
];
const RESUME_FIELD: Field = {
  id: RESUME,
  label: 'Ele volta a responder',
  kind: FieldKind.select,
  start: ({ settings }) => settings[RESUME] ?? '',
  choices: ({ settings }) => {
    const now = settings[RESUME] ?? '';
    const listed = !now || TIMES.some((one) => one.value === now);
    return [
      { value: NEVER, label: 'Só quando eu devolver a conversa' },
      ...(listed ? [] : [{ value: now, label: `Depois de ${now} minutos` }]),
      ...TIMES,
    ];
  },
};
const resume: Template = {
  id: 'resume-after',
  label: 'Quando ele volta depois que eu assumo',
  fields: [
    {
      ...RESUME_FIELD,
      start: ({ settings }) => (settings[RESUME] === UNSET ? NEVER : (settings[RESUME] ?? NEVER)),
    },
  ],
  build: (values, options) =>
    values[RESUME] === NEVER
      ? changedSettings([RESUME_FIELD], { [RESUME]: '' }, options)
      : [setting(RESUME, values[RESUME] ?? '')],
};

export const MANNER_TEMPLATES: readonly Template[] = [
  ...RULE_TEMPLATES,
  ...FAQ_TEMPLATES,
  style,
  greetings,
  word,
  example,
  autonomy,
  identity,
  resume,
  outside,
  asked,
];
